import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { GeoService } from '../geo/geo.service';
import { RbacService } from '../rbac/rbac.service';
import { AuditService } from '../audit/audit.service';
import { OtpService, OTP_TTL_SECONDS } from './otp.service';
import { Session, TokensService } from './tokens.service';
import {
  ChangePasswordDto, ForgotPasswordDto, LoginDto, RegisterDto, ResendOtpDto, ResetPasswordDto, UpdateProfileDto, VerifyPhoneDto,
} from './dto/auth.dto';
import { apiError } from '../common/errors';
import { ageGroupOf, ageInYears } from '../common/age';
import { maskPhone, normalizeBdPhone } from '../common/phone';
import { AuthUser } from '../common/auth-user';
import { currentRequest } from '../common/request-context';

const ARGON = { type: argon2.argon2id } as const;
// Used to spend the same time on unknown accounts as on real ones.
let dummyHash: Promise<string> | undefined;

const LOCK_AFTER = 8;
const LOCK_MS = 15 * 60_000;

const profileSelect = {
  id: true, fullName: true, phone: true, email: true, sex: true, dateOfBirth: true, institution: true,
  guardianPhone: true, language: true, status: true, divisionId: true, districtId: true, upazilaId: true,
  division: { select: { id: true, nameBn: true, nameEn: true } },
  district: { select: { id: true, nameBn: true, nameEn: true } },
  upazila: { select: { id: true, nameBn: true, nameEn: true } },
} as const;

@Injectable()
export class AuthService {
  private failures = new Map<string, { count: number; until: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: OtpService,
    private readonly tokens: TokensService,
    private readonly geo: GeoService,
    private readonly rbac: RbacService,
    private readonly audit: AuditService,
  ) {}

  // ───────── registration ─────────

  async register(dto: RegisterDto) {
    const phone = normalizeBdPhone(dto.phone);
    if (!phone) throw apiError(400, 'INVALID_PHONE', 'Enter a valid Bangladeshi mobile number, for example 01712345678');
    const guardianPhone = dto.guardianPhone ? normalizeBdPhone(dto.guardianPhone) : null;
    if (dto.guardianPhone && !guardianPhone) throw apiError(400, 'INVALID_PHONE', 'The guardian phone number is not valid');
    const dob = this.parseDob(dto.dateOfBirth);
    await this.geo.validateLocation(dto.divisionId, dto.districtId, dto.upazilaId);
    const email = dto.email ? dto.email.toLowerCase() : null;
    const passwordHash = await argon2.hash(dto.password, ARGON);

    const byPhone = await this.prisma.user.findUnique({ where: { phone } });
    if (byPhone && byPhone.status !== 'PENDING') {
      throw apiError(409, 'PHONE_TAKEN', 'This phone number is already registered. Try signing in.');
    }
    if (email) {
      const byEmail = await this.prisma.user.findUnique({ where: { email } });
      if (byEmail && byEmail.id !== byPhone?.id) throw apiError(409, 'EMAIL_TAKEN', 'This email is already in use');
    }

    const data = {
      fullName: dto.fullName, email, passwordHash, sex: dto.sex, dateOfBirth: dob,
      divisionId: dto.divisionId, districtId: dto.districtId, upazilaId: dto.upazilaId ?? null,
      institution: dto.institution ?? null, guardianPhone, language: dto.language ?? 'bn', consentAcceptedAt: new Date(),
    };
    if (byPhone) {
      // An earlier registration was never verified: let the owner of the number start over.
      await this.prisma.user.update({ where: { id: byPhone.id }, data });
    } else {
      const learner = await this.prisma.role.findUniqueOrThrow({ where: { key: 'LEARNER' } });
      await this.prisma.user.create({ data: { ...data, phone, status: 'PENDING', roles: { create: { roleId: learner.id } } } });
    }
    const sent = await this.otp.issue(phone, 'REGISTER');
    return { status: 'OTP_SENT' as const, phone: maskPhone(phone), expiresInSeconds: sent.expiresInSeconds, devOtp: sent.devCode };
  }

  async verifyPhone(dto: VerifyPhoneDto): Promise<{ user: unknown; session: Session }> {
    const phone = this.phoneOrThrow(dto.phone);
    await this.otp.verify(phone, 'REGISTER', dto.code);
    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) throw apiError(404, 'NOT_FOUND', 'No registration found for this number');
    if (user.status === 'SUSPENDED') throw apiError(403, 'ACCOUNT_SUSPENDED', 'This account is suspended');
    if (user.status === 'PENDING') {
      await this.prisma.user.update({ where: { id: user.id }, data: { status: 'ACTIVE', phoneVerifiedAt: new Date(), lastLoginAt: new Date() } });
      await this.audit.log({ actorId: user.id, action: 'auth.register_verified', entityType: 'User', entityId: user.id });
    }
    return { user: await this.profile(user.id), session: await this.tokens.issueSession(user.id) };
  }

  async resendOtp(dto: ResendOtpDto) {
    const phone = this.phoneOrThrow(dto.phone);
    const user = await this.prisma.user.findUnique({ where: { phone }, select: { status: true } });
    // Same answer whether or not the number is registered.
    if (user?.status === 'PENDING') {
      const sent = await this.otp.issue(phone, 'REGISTER');
      return { status: 'OTP_SENT' as const, expiresInSeconds: sent.expiresInSeconds, devOtp: sent.devCode };
    }
    return { status: 'OTP_SENT' as const, expiresInSeconds: OTP_TTL_SECONDS };
  }

  // ───────── sign in ─────────

  async login(dto: LoginDto): Promise<{ user: unknown; session: Session }> {
    const id = dto.identifier.trim();
    const key = id.toLowerCase();
    const lock = this.failures.get(key);
    if (lock && lock.until > Date.now() && lock.count >= LOCK_AFTER) {
      throw apiError(429, 'TOO_MANY_ATTEMPTS', 'Too many failed sign-in attempts. Try again in a few minutes.');
    }

    const phone = id.includes('@') ? null : normalizeBdPhone(id);
    const user = id.includes('@')
      ? await this.prisma.user.findUnique({ where: { email: key } })
      : phone ? await this.prisma.user.findUnique({ where: { phone } }) : null;

    const hash = user?.passwordHash ?? (await (dummyHash ??= argon2.hash('not-a-real-password', ARGON)));
    const ok = await argon2.verify(hash, dto.password).catch(() => false);
    if (!user || !ok) {
      const cur = this.failures.get(key);
      const count = cur && cur.until > Date.now() ? cur.count + 1 : 1;
      this.failures.set(key, { count, until: Date.now() + LOCK_MS });
      if (this.failures.size > 10_000) this.failures.clear();
      throw apiError(401, 'INVALID_CREDENTIALS', 'The phone/email or password is not correct');
    }
    this.failures.delete(key);

    if (user.status === 'PENDING') {
      throw apiError(403, 'PHONE_NOT_VERIFIED', 'Verify your phone number first', { phone: maskPhone(user.phone), rawPhone: user.phone });
    }
    if (user.status === 'SUSPENDED') throw apiError(403, 'ACCOUNT_SUSPENDED', 'This account is suspended. Contact the programme team.');

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return { user: await this.profile(user.id), session: await this.tokens.issueSession(user.id) };
  }

  async refresh(refreshToken: string) {
    const { userId, session } = await this.tokens.rotate(refreshToken);
    return { user: await this.profile(userId), session };
  }

  async logout(refreshToken?: string) {
    if (refreshToken) await this.tokens.revoke(refreshToken);
  }

  // ───────── password reset ─────────

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.findByIdentifier(dto.identifier);
    let devOtp: string | undefined;
    if (user && user.status === 'ACTIVE') {
      try {
        devOtp = (await this.otp.issue(user.phone, 'RESET_PASSWORD')).devCode;
      } catch (e) {
        // Cooldown/limit errors are safe to show; they do not reveal whether the account exists beyond what the cooldown implies.
        if ((e as { getStatus?: () => number }).getStatus?.() !== 429) throw e;
        throw e;
      }
    }
    return { status: 'OTP_SENT' as const, expiresInSeconds: OTP_TTL_SECONDS, devOtp };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.findByIdentifier(dto.identifier);
    if (!user || user.status !== 'ACTIVE') throw apiError(400, 'OTP_INVALID', 'The code is not correct');
    await this.otp.verify(user.phone, 'RESET_PASSWORD', dto.code);
    await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await argon2.hash(dto.newPassword, ARGON) } });
    await this.tokens.revokeAll(user.id);
    await this.audit.log({ actorId: user.id, action: 'auth.password_reset', entityType: 'User', entityId: user.id });
    return { status: 'PASSWORD_CHANGED' as const };
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<Session> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await argon2.verify(user.passwordHash, dto.currentPassword).catch(() => false))) {
      throw apiError(400, 'INVALID_CREDENTIALS', 'The current password is not correct');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await argon2.hash(dto.newPassword, ARGON) } });
    await this.tokens.revokeAll(userId);
    await this.audit.log({ actorId: userId, action: 'auth.password_changed', entityType: 'User', entityId: userId });
    return this.tokens.issueSession(userId);
  }

  // ───────── profile ─────────

  async me(auth: AuthUser) {
    const profile = await this.profile(auth.id);
    return {
      ...profile,
      roles: auth.grants.map((g) => ({ key: g.roleKey, scopeType: g.scopeType, scopeGeoId: g.scopeGeoId })),
      permissions: [...new Set(auth.grants.flatMap((g) => g.permissions))].sort(),
      isSuperAdmin: auth.grants.some((g) => g.roleKey === 'SUPER_ADMIN'),
    };
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const divisionId = dto.divisionId ?? current.divisionId;
    const districtId = dto.districtId ?? current.districtId;
    // Changing the division without a new district would leave a mismatch; require the pair together.
    if ((dto.divisionId && !dto.districtId) || (dto.districtId && !dto.divisionId)) {
      throw apiError(400, 'INVALID_LOCATION', 'Choose both a division and a district');
    }
    const upazilaId = dto.divisionId ? (dto.upazilaId ?? null) : (dto.upazilaId ?? current.upazilaId);
    await this.geo.validateLocation(divisionId, districtId, upazilaId);
    let email: string | null | undefined;
    if (dto.email !== undefined) {
      email = dto.email.toLowerCase();
      const taken = await this.prisma.user.findUnique({ where: { email } });
      if (taken && taken.id !== userId) throw apiError(409, 'EMAIL_TAKEN', 'This email is already in use');
    }
    const guardianPhone = dto.guardianPhone ? normalizeBdPhone(dto.guardianPhone) : undefined;
    if (dto.guardianPhone && !guardianPhone) throw apiError(400, 'INVALID_PHONE', 'The guardian phone number is not valid');

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: dto.fullName, email, sex: dto.sex, language: dto.language, institution: dto.institution, guardianPhone,
        dateOfBirth: dto.dateOfBirth ? this.parseDob(dto.dateOfBirth) : undefined,
        divisionId, districtId, upazilaId,
      },
    });
    return this.profile(userId);
  }

  async profile(userId: string) {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: profileSelect });
    return {
      id: u.id, fullName: u.fullName, phone: u.phone, email: u.email, sex: u.sex,
      dateOfBirth: u.dateOfBirth ? u.dateOfBirth.toISOString().slice(0, 10) : null,
      age: u.dateOfBirth ? ageInYears(u.dateOfBirth) : null,
      ageGroup: ageGroupOf(u.dateOfBirth),
      institution: u.institution, guardianPhone: u.guardianPhone, language: u.language, status: u.status,
      division: u.division, district: u.district, upazila: u.upazila,
    };
  }

  // ───────── helpers ─────────

  private phoneOrThrow(raw: string) {
    const phone = normalizeBdPhone(raw);
    if (!phone) throw apiError(400, 'INVALID_PHONE', 'Enter a valid Bangladeshi mobile number, for example 01712345678');
    return phone;
  }

  private parseDob(value: string): Date {
    const dob = new Date(`${value.slice(0, 10)}T00:00:00Z`);
    const age = ageInYears(dob);
    if (Number.isNaN(dob.getTime()) || age < 5 || age > 100) {
      throw apiError(400, 'INVALID_DOB', 'Check the date of birth');
    }
    return dob;
  }

  private findByIdentifier(identifier: string) {
    const id = identifier.trim();
    if (id.includes('@')) return this.prisma.user.findUnique({ where: { email: id.toLowerCase() } });
    const phone = normalizeBdPhone(id);
    return phone ? this.prisma.user.findUnique({ where: { phone } }) : Promise.resolve(null);
  }
}
