import { Body, Controller, Get, HttpCode, Patch, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { getEnv } from '../config/env';
import { CurrentUser, Public } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { ACCESS_COOKIE, REFRESH_COOKIE, assertSameOrigin } from '../common/guards/auth.guards';
import { apiError } from '../common/errors';
import { AuthService } from './auth.service';
import { Session } from './tokens.service';
import {
  ChangePasswordDto, ForgotPasswordDto, LoginDto, RegisterDto, ResendOtpDto, ResetPasswordDto, UpdateProfileDto, VerifyPhoneDto,
} from './dto/auth.dto';

const strict = { default: { limit: 10, ttl: 60_000 } };

const isMobileClient = (req: Request) => req.headers['x-client-type'] === 'mobile';

function setSessionCookies(res: Response, session: Session) {
  const env = getEnv();
  const base = { httpOnly: true, sameSite: 'lax' as const, secure: env.isProd };
  res.cookie(ACCESS_COOKIE, session.accessToken, { ...base, path: '/', maxAge: env.accessTtlSeconds * 1000 });
  if (session.refreshToken) {
    res.cookie(REFRESH_COOKIE, session.refreshToken, { ...base, path: '/api/v1/auth', maxAge: env.refreshTtlDays * 86_400_000 });
  }
}

function clearSessionCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { path: '/' });
  res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
}

/** Web clients get httpOnly cookies; mobile clients (header x-client-type: mobile) get the tokens in the body. */
function respond(req: Request, res: Response, user: unknown, session: Session) {
  if (isMobileClient(req)) return { user, ...session };
  setSessionCookies(res, session);
  return { user };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public() @Throttle(strict) @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Public() @Throttle(strict) @Post('verify-phone') @HttpCode(200)
  async verifyPhone(@Body() dto: VerifyPhoneDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { user, session } = await this.auth.verifyPhone(dto);
    return respond(req, res, user, session);
  }

  @Public() @Throttle(strict) @Post('resend-otp') @HttpCode(200)
  resendOtp(@Body() dto: ResendOtpDto) {
    return this.auth.resendOtp(dto);
  }

  @Public() @Throttle(strict) @Post('login') @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { user, session } = await this.auth.login(dto);
    return respond(req, res, user, session);
  }

  @Public() @Throttle({ default: { limit: 30, ttl: 60_000 } }) @Post('refresh') @HttpCode(200)
  async refresh(@Body() body: { refreshToken?: string }, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const cookieToken = (req as Request & { cookies?: Record<string, string> }).cookies?.[REFRESH_COOKIE];
    const token = cookieToken ?? body?.refreshToken;
    if (!token) throw apiError(401, 'INVALID_REFRESH', 'Please sign in again');
    if (cookieToken) assertSameOrigin(req);
    try {
      const { user, session } = await this.auth.refresh(token);
      return respond(req, res, user, session);
    } catch (e) {
      clearSessionCookies(res);
      throw e;
    }
  }

  @Public() @Post('logout') @HttpCode(200)
  async logout(@Body() body: { refreshToken?: string }, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const cookieToken = (req as Request & { cookies?: Record<string, string> }).cookies?.[REFRESH_COOKIE];
    if (cookieToken) assertSameOrigin(req);
    await this.auth.logout(cookieToken ?? body?.refreshToken);
    clearSessionCookies(res);
    return { status: 'SIGNED_OUT' };
  }

  @Public() @Throttle(strict) @Post('forgot-password') @HttpCode(200)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  @Public() @Throttle(strict) @Post('reset-password') @HttpCode(200)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }

  @Patch('me')
  async updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    await this.auth.updateMe(user.id, dto);
    return this.auth.me(user);
  }

  @Post('change-password') @HttpCode(200)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.auth.changePassword(user.id, dto);
    return respond(req, res, await this.auth.profile(user.id), session);
  }
}
