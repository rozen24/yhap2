import { Body, Controller, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, MaxLength, MinLength } from 'class-validator';
import type { Response } from 'express';
import { CurrentUser, Permissions, Public } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { CertificatesService } from './certificates.service';

class RevokeDto {
  @IsString() @MinLength(3) @MaxLength(300) reason!: string;
}

@ApiTags('certificates')
@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certs: CertificatesService) {}

  /** Public check used by the QR code on every certificate. */
  @Public() @Throttle({ default: { limit: 30, ttl: 60_000 } }) @Get('verify/:code')
  verify(@Param('code') code: string) {
    return this.certs.verify(code);
  }

  @Get('me')
  mine(@CurrentUser() user: AuthUser) {
    return this.certs.mine(user.id);
  }

  @Get(':id/view')
  async view(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const { html } = await this.certs.html(user, id);
    res.setHeader('Cache-Control', 'private, no-store');
    res.type('html').send(html);
  }

  @Get(':id/pdf')
  async pdf(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const { buffer, certificate } = await this.certs.pdfFor(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${certificate.serial}.pdf"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buffer);
  }
}

@ApiTags('admin')
@Controller('admin')
export class CertificatesAdminController {
  constructor(private readonly certs: CertificatesService) {}

  @Get('certificates') @Permissions('certificate.read')
  list(@Query() q: { page?: string; limit?: string; status?: string; type?: string; search?: string }) {
    return this.certs.adminList(q);
  }

  @Post('certificates/:id/revoke') @HttpCode(200) @Permissions('certificate.revoke')
  revoke(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: RevokeDto) {
    return this.certs.revoke(user, id, dto.reason);
  }

  /** Staff record an oath taken in person; this issues the final certificate. */
  @Post('enrollments/:id/oath') @HttpCode(200) @Permissions('certificate.issue')
  oath(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.certs.completeOath(id, 'IN_PERSON', user.id);
  }
}
