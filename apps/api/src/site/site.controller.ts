import { Body, Controller, Get, Header, Param, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Allow } from 'class-validator';
import { CurrentUser, Permissions, Public } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { apiError } from '../common/errors';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

/** Homepage content blocks the admin can edit. 'certificate' holds the issuer/signatory text used on certificates. */
export const SITE_KEYS = ['hero', 'programme', 'steps', 'helplines', 'partners', 'footer', 'oath', 'certificate'] as const;
const PUBLIC_KEYS = SITE_KEYS.filter((k) => k !== 'certificate');

class SiteValueDto {
  @Allow() value!: unknown;
}

@ApiTags('site')
@Controller()
export class SiteController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Public() @Get('site/:key')
  @Header('Cache-Control', 'public, max-age=60')
  async read(@Param('key') key: string) {
    if (!(PUBLIC_KEYS as readonly string[]).includes(key)) throw apiError(404, 'NOT_FOUND', 'Unknown content block');
    const row = await this.prisma.siteSetting.findUnique({ where: { key } });
    return { key, value: row?.value ?? null, updatedAt: row?.updatedAt ?? null };
  }

  @Get('admin/site') @Permissions('site.manage')
  async list() {
    const rows = await this.prisma.siteSetting.findMany();
    const byKey = new Map(rows.map((r) => [r.key, r]));
    return SITE_KEYS.map((key) => ({ key, value: byKey.get(key)?.value ?? null, updatedAt: byKey.get(key)?.updatedAt ?? null }));
  }

  @Put('admin/site/:key') @Permissions('site.manage')
  async write(@CurrentUser() u: AuthUser, @Param('key') key: string, @Body() dto: SiteValueDto) {
    if (!(SITE_KEYS as readonly string[]).includes(key)) throw apiError(404, 'NOT_FOUND', 'Unknown content block');
    if (dto.value === null || typeof dto.value !== 'object') throw apiError(400, 'INVALID_VALUE', 'The content must be a JSON object or list');
    if (JSON.stringify(dto.value).length > 200_000) throw apiError(400, 'TOO_LARGE', 'The content is too large');
    const before = await this.prisma.siteSetting.findUnique({ where: { key } });
    const row = await this.prisma.siteSetting.upsert({
      where: { key }, create: { key, value: dto.value as object, updatedById: u.id }, update: { value: dto.value as object, updatedById: u.id },
    });
    await this.audit.log({ actorId: u.id, action: 'site.update', entityType: 'SiteSetting', entityId: key, before: before?.value, after: row.value });
    return { key, value: row.value, updatedAt: row.updatedAt };
  }
}
