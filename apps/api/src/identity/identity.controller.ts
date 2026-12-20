import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Put, Query, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, Permissions } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { IdentityService, MAX_ID_BYTES } from './identity.service';

@ApiTags('identity')
@Controller()
export class IdentityController {
  constructor(private readonly identity: IdentityService) {}

  // ── learners ──
  @Get('identity/me')
  me(@CurrentUser() u: AuthUser) {
    return this.identity.myStatus(u.id);
  }

  @Post('identity')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_ID_BYTES, files: 1 } }))
  submit(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File | undefined, @Body() body: { docType?: string; docLast4?: string }) {
    return this.identity.submit(u, file, body ?? {});
  }

  @Delete('identity/pending')
  withdraw(@CurrentUser() u: AuthUser) {
    return this.identity.withdraw(u);
  }

  // ── reviewers ──
  @Get('admin/identity') @Permissions('identity.review')
  queue(@CurrentUser() u: AuthUser, @Query() q: { status?: string; skip?: string; take?: string }) {
    return this.identity.queue(u, q);
  }

  @Get('admin/identity/settings') @Permissions('identity.review')
  settings() {
    return this.identity.settings();
  }

  @Put('admin/identity/settings') @Permissions('site.manage')
  saveSettings(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    return this.identity.saveSettings(u, body);
  }

  @Get('admin/identity/:id/file') @Permissions('identity.review')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async file(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    const f = await this.identity.file(u, id);
    return new StreamableFile(f.stream, { type: f.mimeType, disposition: 'inline' });
  }

  @Post('admin/identity/:id/approve') @HttpCode(200) @Permissions('identity.review')
  approve(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.identity.approve(u, id);
  }

  @Post('admin/identity/:id/reject') @HttpCode(200) @Permissions('identity.review')
  reject(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() body: { reason?: unknown }) {
    return this.identity.reject(u, id, body?.reason);
  }
}
