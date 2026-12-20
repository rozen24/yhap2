import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { IdVerificationStatus, Prisma } from '../generated/prisma/client';
import { AuthUser, userScopeWhere } from '../common/auth-user';
import { apiError } from '../common/errors';
import { getEnv } from '../config/env';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

export const ID_DOC_TYPES = ['NATIONAL_ID', 'BIRTH_REGISTRATION', 'STUDENT_ID', 'PASSPORT', 'OTHER'] as const;
export const MAX_ID_BYTES = 5 * 1024 * 1024;
const DAY = 86_400_000;
const SETTINGS_KEY = 'identity';

/** Pictures only, and the first bytes must really be a picture of that kind. */
const TYPES: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  'image/png': { ext: 'png', magic: (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) },
  'image/jpeg': { ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 },
  'image/webp': { ext: 'webp', magic: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
};

export interface IdentitySettings {
  /** The final assessment opens only for learners whose identity has been approved. */
  requiredForFinal: boolean;
  /** Days an approved picture is kept before it is deleted. 0 = delete as soon as it is approved. */
  retentionDays: number;
}
const DEFAULTS: IdentitySettings = { requiredForFinal: false, retentionDays: 30 };

const ageOn = (dob: Date | null, on: Date) => {
  if (!dob) return null;
  let a = on.getUTCFullYear() - dob.getUTCFullYear();
  if (on.getUTCMonth() < dob.getUTCMonth() || (on.getUTCMonth() === dob.getUTCMonth() && on.getUTCDate() < dob.getUTCDate())) a -= 1;
  return a;
};

/**
 * Identity documents. They are personal data of young people, so: the picture sits in a private folder that no web
 * address points at, only reviewers in the right region can open it (every opening is logged), a rejected picture is
 * deleted straight away, an approved one after the retention period, and only the last four characters of the
 * document number are ever stored.
 */
@Injectable()
export class IdentityService {
  private readonly log = new Logger('Identity');
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** The private folder. Nothing serves it directly. */
  dir() {
    return join(resolve(getEnv().uploadDir), 'identity');
  }
  private async removeFile(key: string | null) {
    if (key) await unlink(join(this.dir(), key)).catch(() => undefined);
  }

  // ── settings ──
  async settings(): Promise<IdentitySettings> {
    const row = await this.prisma.siteSetting.findUnique({ where: { key: SETTINGS_KEY } });
    const v = row?.value && typeof row.value === 'object' && !Array.isArray(row.value) ? (row.value as Partial<IdentitySettings>) : {};
    return { requiredForFinal: v.requiredForFinal === true, retentionDays: Number.isInteger(v.retentionDays) ? (v.retentionDays as number) : DEFAULTS.retentionDays };
  }
  async saveSettings(u: AuthUser, raw: unknown) {
    const b = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const cur = await this.settings();
    const next: IdentitySettings = { ...cur };
    if (b.requiredForFinal !== undefined) {
      if (typeof b.requiredForFinal !== 'boolean') throw apiError(400, 'INVALID_FIELD', 'requiredForFinal must be true or false');
      next.requiredForFinal = b.requiredForFinal;
    }
    if (b.retentionDays !== undefined) {
      const n = Number(b.retentionDays);
      if (!Number.isInteger(n) || n < 0 || n > 365) throw apiError(400, 'INVALID_FIELD', 'retentionDays must be a whole number from 0 to 365');
      next.retentionDays = n;
    }
    await this.prisma.siteSetting.upsert({ where: { key: SETTINGS_KEY }, create: { key: SETTINGS_KEY, value: next as unknown as Prisma.InputJsonValue, updatedById: u.id }, update: { value: next as unknown as Prisma.InputJsonValue, updatedById: u.id } });
    await this.audit.log({ actorId: u.id, action: 'identity.settings', entityType: 'SiteSetting', entityId: SETTINGS_KEY, before: cur, after: next });
    return next;
  }

  // ── the learner's side ──
  async myStatus(userId: string) {
    const [rows, settings] = await Promise.all([
      this.prisma.identityVerification.findMany({ where: { userId }, orderBy: { submittedAt: 'desc' }, take: 10 }),
      this.settings(),
    ]);
    const approved = rows.find((r) => r.status === 'APPROVED');
    const latest = approved ?? rows[0];
    return {
      status: (latest?.status ?? 'NONE') as IdVerificationStatus | 'NONE',
      docType: latest?.docType ?? null,
      submittedAt: latest?.submittedAt ?? null,
      reviewedAt: latest?.reviewedAt ?? null,
      rejectReason: latest?.status === 'REJECTED' ? latest.rejectReason : null,
      canSubmit: !approved,
      requiredForFinal: settings.requiredForFinal,
      retentionDays: settings.retentionDays,
    };
  }

  async submit(user: AuthUser, file: Express.Multer.File | undefined, body: { docType?: string; docLast4?: string }) {
    if (!file) throw apiError(400, 'NO_FILE', 'Choose a picture of your document');
    const type = TYPES[file.mimetype];
    if (!type || !type.magic(file.buffer)) throw apiError(400, 'INVALID_FILE', 'Send a clear JPG, PNG or WebP picture');
    const docType = (ID_DOC_TYPES as readonly string[]).includes(body.docType ?? '') ? (body.docType as (typeof ID_DOC_TYPES)[number]) : null;
    if (!docType) throw apiError(400, 'INVALID_DOC_TYPE', 'Choose the kind of document');
    const last4 = (body.docLast4 ?? '').trim();
    if (last4 && !/^[A-Za-z0-9]{1,4}$/.test(last4)) throw apiError(400, 'INVALID_FIELD', 'Type only the last four characters of the document number');

    const mine = await this.prisma.identityVerification.findMany({ where: { userId: user.id }, orderBy: { submittedAt: 'desc' } });
    if (mine.some((m) => m.status === 'APPROVED')) throw apiError(409, 'ALREADY_VERIFIED', 'Your identity is already verified');
    if (mine.length >= 10) throw apiError(400, 'TOO_MANY', 'Too many submissions. Please contact the programme team');

    const key = `${randomUUID()}.${type.ext}`;
    await mkdir(this.dir(), { recursive: true, mode: 0o700 });
    await writeFile(join(this.dir(), key), file.buffer, { mode: 0o600 });
    const created = await this.prisma.identityVerification.create({ data: { userId: user.id, docType, docLast4: last4 || null, fileKey: key, mimeType: file.mimetype, sizeBytes: file.size } });
    // sending a better picture replaces the one still waiting
    for (const old of mine.filter((m) => m.status === 'PENDING')) {
      await this.removeFile(old.fileKey);
      await this.prisma.identityVerification.delete({ where: { id: old.id } });
    }
    await this.audit.log({ actorId: user.id, action: 'identity.submit', entityType: 'IdentityVerification', entityId: created.id, after: { docType } });
    return this.myStatus(user.id);
  }

  /** The learner takes a waiting picture back; it is deleted. */
  async withdraw(user: AuthUser) {
    const pending = await this.prisma.identityVerification.findMany({ where: { userId: user.id, status: 'PENDING' } });
    for (const p of pending) {
      await this.removeFile(p.fileKey);
      await this.prisma.identityVerification.delete({ where: { id: p.id } });
      await this.audit.log({ actorId: user.id, action: 'identity.withdraw', entityType: 'IdentityVerification', entityId: p.id });
    }
    return this.myStatus(user.id);
  }

  // ── the reviewers' side ──
  private scope(u: AuthUser): Prisma.UserWhereInput {
    const s = userScopeWhere(u, 'identity.review');
    if (s === null) throw apiError(403, 'FORBIDDEN', 'You do not have permission to review identity documents');
    return s;
  }

  async queue(u: AuthUser, q: { status?: string; skip?: string; take?: string }) {
    const scope = this.scope(u);
    const status = (['PENDING', 'APPROVED', 'REJECTED'] as const).find((s) => s === q.status) ?? 'PENDING';
    const take = Math.min(Math.max(Number(q.take) || 25, 1), 50);
    const skip = Math.max(Number(q.skip) || 0, 0);
    const where: Prisma.IdentityVerificationWhereInput = { status, user: scope };
    const [rows, total, groups] = await Promise.all([
      this.prisma.identityVerification.findMany({
        where, skip, take, orderBy: status === 'PENDING' ? { submittedAt: 'asc' } : { reviewedAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, dateOfBirth: true, sex: true, institution: true, division: { select: { nameBn: true, nameEn: true } }, district: { select: { nameBn: true, nameEn: true } } } },
          reviewedBy: { select: { fullName: true } },
        },
      }),
      this.prisma.identityVerification.count({ where }),
      this.prisma.identityVerification.groupBy({ by: ['status'], where: { user: scope }, _count: { _all: true } }),
    ]);
    const counts = { PENDING: 0, APPROVED: 0, REJECTED: 0 };
    for (const g of groups) counts[g.status] = g._count._all;
    return {
      total, counts,
      items: rows.map((r) => ({
        id: r.id, status: r.status, docType: r.docType, docLast4: r.docLast4, submittedAt: r.submittedAt, reviewedAt: r.reviewedAt, rejectReason: r.rejectReason,
        reviewedBy: r.reviewedBy?.fullName ?? null, hasFile: !!r.fileKey,
        learner: { id: r.user.id, fullName: r.user.fullName, dateOfBirth: r.user.dateOfBirth, ageWhenSubmitted: ageOn(r.user.dateOfBirth, r.submittedAt), sex: r.user.sex, institution: r.user.institution, division: r.user.division, district: r.user.district },
      })),
    };
  }

  /** Opens the picture. Only a reviewer whose region covers the learner, and every opening is written to the audit log. */
  async file(u: AuthUser, id: string) {
    const row = await this.prisma.identityVerification.findFirst({ where: { id, user: this.scope(u) } });
    if (!row) throw apiError(404, 'NOT_FOUND', 'Submission not found');
    if (!row.fileKey) throw apiError(410, 'FILE_DELETED', 'The picture has been deleted. Pictures are removed after the review period');
    const path = join(this.dir(), row.fileKey);
    if (!(await stat(path).catch(() => null))) throw apiError(410, 'FILE_DELETED', 'The picture has been deleted. Pictures are removed after the review period');
    await this.audit.log({ actorId: u.id, action: 'identity.view', entityType: 'IdentityVerification', entityId: id, after: { learnerId: row.userId } });
    return { stream: createReadStream(path), mimeType: row.mimeType };
  }

  private async pendingFor(u: AuthUser, id: string) {
    const row = await this.prisma.identityVerification.findFirst({ where: { id, user: this.scope(u) } });
    if (!row) throw apiError(404, 'NOT_FOUND', 'Submission not found');
    if (row.userId === u.id) throw apiError(403, 'OWN_SUBMISSION', 'Someone else has to review your own document');
    if (row.status !== 'PENDING') throw apiError(409, 'ALREADY_REVIEWED', 'This submission has already been reviewed');
    return row;
  }

  async approve(u: AuthUser, id: string) {
    const row = await this.pendingFor(u, id);
    const { retentionDays } = await this.settings();
    const now = new Date();
    const dropNow = retentionDays === 0;
    await this.prisma.identityVerification.update({ where: { id }, data: { status: 'APPROVED', reviewedAt: now, reviewedById: u.id, rejectReason: null, ...(dropNow ? { fileKey: null, purgedAt: now } : {}) } });
    if (dropNow) await this.removeFile(row.fileKey);
    await this.audit.log({ actorId: u.id, action: 'identity.approve', entityType: 'IdentityVerification', entityId: id, after: { learnerId: row.userId } });
    return { ok: true };
  }

  async reject(u: AuthUser, id: string, reasonRaw: unknown) {
    const reason = typeof reasonRaw === 'string' ? reasonRaw.trim() : '';
    if (reason.length < 3 || reason.length > 200) throw apiError(400, 'REASON_REQUIRED', 'Tell the learner what to fix (3 to 200 characters)');
    const row = await this.pendingFor(u, id);
    const now = new Date();
    // a rejected picture is of no further use: delete it right away
    await this.prisma.identityVerification.update({ where: { id }, data: { status: 'REJECTED', reviewedAt: now, reviewedById: u.id, rejectReason: reason, fileKey: null, purgedAt: now } });
    await this.removeFile(row.fileKey);
    await this.audit.log({ actorId: u.id, action: 'identity.reject', entityType: 'IdentityVerification', entityId: id, after: { learnerId: row.userId, reason } });
    return { ok: true };
  }

  // ── the rule for the final assessment ──
  async gate(userId: string) {
    const [settings, approved] = await Promise.all([this.settings(), this.prisma.identityVerification.count({ where: { userId, status: 'APPROVED' } })]);
    return { required: settings.requiredForFinal, approved: approved > 0 };
  }
  async assertForFinal(userId: string) {
    const g = await this.gate(userId);
    if (g.required && !g.approved) throw apiError(403, 'IDENTITY_REQUIRED', 'Verify your identity before the final assessment');
  }

  // ── deleting old pictures ──
  /** Pictures of approved identities are deleted once the retention period is over. The decision itself stays. */
  @Cron('30 3 * * *')
  async purgeExpired(now = new Date()): Promise<number> {
    const { retentionDays } = await this.settings();
    const cutoff = new Date(now.getTime() - retentionDays * DAY);
    const rows = await this.prisma.identityVerification.findMany({ where: { fileKey: { not: null }, status: { in: ['APPROVED', 'REJECTED'] }, reviewedAt: { lt: cutoff } } });
    for (const r of rows) {
      await this.removeFile(r.fileKey);
      await this.prisma.identityVerification.update({ where: { id: r.id }, data: { fileKey: null, purgedAt: now } });
    }
    if (rows.length) {
      await this.audit.log({ actorId: null, action: 'identity.purge', entityType: 'IdentityVerification', after: { pictures: rows.length } });
      this.log.log(`deleted ${rows.length} identity picture(s) after the review period`);
    }
    return rows.length;
  }
}
