import { Injectable, Logger } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { OtpPurpose } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { getEnv } from '../config/env';
import { apiError } from '../common/errors';
import { currentRequest } from '../common/request-context';
import { hmac, safeEqual } from '../common/util';
import { SmsProvider } from './sms/sms.provider';

export const OTP_TTL_SECONDS = 300;
const COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const DAILY_LIMIT = 8;

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsProvider,
  ) {}

  async issue(target: string, purpose: OtpPurpose): Promise<{ expiresInSeconds: number; devCode?: string }> {
    const now = new Date();
    const last = await this.prisma.otpToken.findFirst({ where: { target, purpose }, orderBy: { createdAt: 'desc' } });
    if (last) {
      const wait = COOLDOWN_SECONDS - Math.floor((now.getTime() - last.createdAt.getTime()) / 1000);
      if (wait > 0) {
        throw apiError(429, 'OTP_COOLDOWN', `Please wait ${wait} seconds before asking for another code`, {
          retryAfterSeconds: wait,
        });
      }
    }
    const sentToday = await this.prisma.otpToken.count({
      where: { target, createdAt: { gte: new Date(now.getTime() - 24 * 3600 * 1000) } },
    });
    if (sentToday >= DAILY_LIMIT) {
      throw apiError(429, 'OTP_LIMIT', 'Too many codes were requested today. Please try again tomorrow.');
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.otpToken.create({
      data: {
        target,
        purpose,
        codeHash: hmac(`${target}:${purpose}:${code}`),
        expiresAt: new Date(now.getTime() + OTP_TTL_SECONDS * 1000),
        ip: currentRequest()?.ip,
      },
    });
    try {
      await this.sms.send(target, `YHAP verification code: ${code}. It is valid for 5 minutes. Do not share it with anyone.`);
    } catch (e) {
      this.logger.error(`SMS to ${target} failed: ${(e as Error).message}`);
      throw apiError(502, 'SMS_FAILED', 'We could not send the code. Please try again in a moment.');
    }
    return { expiresInSeconds: OTP_TTL_SECONDS, devCode: getEnv().devExposeOtp ? code : undefined };
  }

  async verify(target: string, purpose: OtpPurpose, code: string): Promise<void> {
    const token = await this.prisma.otpToken.findFirst({
      where: { target, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!token) throw apiError(400, 'OTP_INVALID', 'The code is not correct');
    if (token.expiresAt < new Date()) throw apiError(400, 'OTP_EXPIRED', 'The code has expired. Ask for a new one.');
    if (token.attempts >= MAX_ATTEMPTS) {
      throw apiError(429, 'OTP_LOCKED', 'Too many wrong codes. Ask for a new one.');
    }
    if (!safeEqual(token.codeHash, hmac(`${target}:${purpose}:${code}`))) {
      await this.prisma.otpToken.update({ where: { id: token.id }, data: { attempts: { increment: 1 } } });
      throw apiError(400, 'OTP_INVALID', 'The code is not correct');
    }
    await this.prisma.otpToken.update({ where: { id: token.id }, data: { consumedAt: new Date() } });
  }
}
