import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import * as QRCode from 'qrcode';
import { Prisma } from '../generated/prisma/client';
import { CertificateType, OathMethod } from '../generated/prisma/enums';
import { getEnv } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnrollmentService, Tx } from '../enrollment/enrollment.service';
import { AuthUser, can } from '../common/auth-user';
import { apiError } from '../common/errors';
import { addMonths, pageParams } from '../common/util';
import { certificateFontCss } from './fonts';
import { PdfService } from './pdf.service';
import { CertificateView, DEFAULT_ISSUER, IssuerSettings, renderCertificateHtml } from './certificate.template';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';

export interface Snapshot {
  holderName: string;
  courseTitleBn: string;
  courseTitleEn: string;
  scorePercent?: number | null;
}

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollments: EnrollmentService,
    private readonly audit: AuditService,
    private readonly pdf: PdfService,
  ) {}

  private newCode() {
    const bytes = randomBytes(12);
    return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
  }

  private async nextSerial(tx: Tx, year: number) {
    const key = `cert:${year}`;
    const c = await tx.counter.upsert({ where: { key }, create: { key, value: 1 }, update: { value: { increment: 1 } } });
    return `YHAP-${year}-${String(c.value).padStart(6, '0')}`;
  }

  /** Issues a certificate once per enrollment and type; calling it again returns the existing one. */
  async issue(tx: Tx, enrollmentId: string, type: CertificateType, extra: { scorePercent?: number | null } = {}) {
    const existing = await tx.certificate.findUnique({ where: { enrollmentId_type: { enrollmentId, type } } });
    if (existing) return existing;
    const e = await tx.enrollment.findUniqueOrThrow({
      where: { id: enrollmentId },
      include: { user: { select: { fullName: true } }, course: true },
    });
    const now = new Date();
    const snapshot: Snapshot = {
      holderName: e.user.fullName, courseTitleBn: e.course.titleBn, courseTitleEn: e.course.titleEn, scorePercent: extra.scorePercent ?? null,
    };
    return tx.certificate.create({
      data: {
        serial: await this.nextSerial(tx, now.getUTCFullYear()),
        verificationCode: this.newCode(),
        type, userId: e.userId, enrollmentId, issuedAt: now,
        expiresAt: type === 'FINAL' ? addMonths(now, e.course.validityMonths) : null,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
      },
    });
  }

  /** Oath taken (online by the learner, or recorded in person by staff): issues the final certificate. */
  async completeOath(enrollmentId: string, method: OathMethod, actorId?: string) {
    const cert = await this.prisma.$transaction(async (tx) => {
      const e = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
      if (!e) throw apiError(404, 'NOT_FOUND', 'Enrollment not found');
      if (e.status === 'CERTIFIED') throw apiError(409, 'ALREADY_CERTIFIED', 'The oath has already been taken');
      if (e.status !== 'PASSED') throw apiError(409, 'NOT_ELIGIBLE', 'The final assessment must be passed before the oath');
      const cert = await this.issue(tx, e.id, 'FINAL');
      const now = new Date();
      await this.enrollments.transition(tx, e, 'CERTIFIED', { oathTakenAt: now, oathMethod: method, certifiedAt: now, expiresAt: cert.expiresAt });
      return cert;
    });
    await this.audit.log({ actorId: actorId ?? null, action: `certificate.oath_${method.toLowerCase()}`, entityType: 'Enrollment', entityId: enrollmentId, after: { serial: cert.serial } });
    return cert;
  }

  private effectiveStatus(c: { status: string; expiresAt: Date | null }) {
    return c.status === 'VALID' && c.expiresAt && c.expiresAt < new Date() ? 'EXPIRED' : c.status;
  }

  async verify(code: string) {
    const c = await this.prisma.certificate.findUnique({ where: { verificationCode: code.trim().toUpperCase() } });
    if (!c) throw apiError(404, 'CERT_NOT_FOUND', 'No certificate matches this code');
    const snap = c.snapshot as unknown as Snapshot;
    const status = this.effectiveStatus(c);
    return {
      valid: status === 'VALID', status, type: c.type, serial: c.serial, holderName: snap.holderName,
      courseTitleBn: snap.courseTitleBn, courseTitleEn: snap.courseTitleEn, issuedAt: c.issuedAt, expiresAt: c.expiresAt,
      revokedAt: c.revokedAt,
    };
  }

  async mine(userId: string) {
    const rows = await this.prisma.certificate.findMany({ where: { userId }, orderBy: { issuedAt: 'desc' } });
    return rows.map((c) => ({
      id: c.id, serial: c.serial, type: c.type, status: this.effectiveStatus(c), issuedAt: c.issuedAt, expiresAt: c.expiresAt,
      verificationCode: c.verificationCode, ...(c.snapshot as unknown as Snapshot),
    }));
  }

  async adminList(q: { page?: string; limit?: string; status?: string; type?: string; search?: string }) {
    const { page, limit, skip, take } = pageParams(q);
    const s = q.search?.trim();
    const where: Prisma.CertificateWhereInput = {
      ...(q.status && ['VALID', 'REVOKED', 'EXPIRED'].includes(q.status) ? { status: q.status as 'VALID' } : {}),
      ...(q.type && ['COMPLETION', 'FINAL'].includes(q.type) ? { type: q.type as 'FINAL' } : {}),
      ...(s ? { OR: [{ serial: { contains: s, mode: 'insensitive' } }, { user: { fullName: { contains: s, mode: 'insensitive' } } }] } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.certificate.count({ where }),
      this.prisma.certificate.findMany({ where, skip, take, orderBy: { issuedAt: 'desc' }, include: { user: { select: { id: true, fullName: true } } } }),
    ]);
    return {
      total, page, limit,
      items: rows.map((c) => ({
        id: c.id, serial: c.serial, type: c.type, status: this.effectiveStatus(c), issuedAt: c.issuedAt, expiresAt: c.expiresAt,
        revokedAt: c.revokedAt, revokedReason: c.revokedReason, user: c.user,
      })),
    };
  }

  async revoke(actor: AuthUser, id: string, reason: string) {
    const c = await this.prisma.certificate.findUnique({ where: { id } });
    if (!c) throw apiError(404, 'NOT_FOUND', 'Certificate not found');
    if (c.status === 'REVOKED') throw apiError(409, 'ALREADY_REVOKED', 'This certificate is already revoked');
    const u = await this.prisma.certificate.update({ where: { id }, data: { status: 'REVOKED', revokedAt: new Date(), revokedReason: reason, revokedById: actor.id } });
    await this.audit.log({ actorId: actor.id, action: 'certificate.revoke', entityType: 'Certificate', entityId: id, after: { serial: c.serial, reason } });
    return u;
  }

  // ───────── rendering ─────────

  private async issuerSettings(): Promise<IssuerSettings> {
    const row = await this.prisma.siteSetting.findUnique({ where: { key: 'certificate' } });
    return { ...DEFAULT_ISSUER, ...((row?.value as Partial<IssuerSettings> | undefined) ?? {}) };
  }

  private async load(actor: AuthUser, id: string) {
    const c = await this.prisma.certificate.findUnique({ where: { id } });
    if (!c || (c.userId !== actor.id && !can(actor, 'certificate.read'))) throw apiError(404, 'NOT_FOUND', 'Certificate not found');
    return c;
  }

  async html(actor: AuthUser, id: string) {
    const c = await this.load(actor, id);
    const snap = c.snapshot as unknown as Snapshot;
    const base = (getEnv().publicWebUrl ?? getEnv().webOrigins[0]).replace(/\/$/, '');
    const verifyUrl = `${base}/verify/${c.verificationCode}`;
    const view: CertificateView = {
      serial: c.serial, type: c.type, holderName: snap.holderName, courseTitleBn: snap.courseTitleBn, courseTitleEn: snap.courseTitleEn,
      issuedAt: c.issuedAt, expiresAt: c.expiresAt, scorePercent: snap.scorePercent, verifyUrl,
      qrSvg: await QRCode.toString(verifyUrl, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }),
      issuer: await this.issuerSettings(),
    };
    return { html: renderCertificateHtml(view, certificateFontCss()), certificate: c };
  }

  async pdfFor(actor: AuthUser, id: string) {
    const { html, certificate } = await this.html(actor, id);
    const dir = join(resolve(getEnv().uploadDir), 'certificates');
    const file = join(dir, `${certificate.id}.pdf`);
    try {
      return { buffer: await readFile(file), certificate };
    } catch {
      /* not cached yet */
    }
    const buffer = await this.pdf.htmlToPdf(html);
    await mkdir(dir, { recursive: true });
    await writeFile(file, buffer);
    return { buffer, certificate };
  }

  /** Marks certificates (and the enrollments behind them) as expired once their two years are over. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async expireOverdue() {
    const now = new Date();
    await this.prisma.certificate.updateMany({ where: { status: 'VALID', expiresAt: { lt: now } }, data: { status: 'EXPIRED' } });
    const stale = await this.prisma.enrollment.findMany({ where: { status: 'CERTIFIED', expiresAt: { lt: now } } });
    for (const e of stale) await this.prisma.$transaction((tx) => this.enrollments.transition(tx, e, 'EXPIRED'));
  }
}
