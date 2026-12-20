import { Injectable } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { getEnv } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { apiError } from '../common/errors';

const TYPES: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  'image/png': { ext: 'png', magic: (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) },
  'image/jpeg': { ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 },
  'image/gif': { ext: 'gif', magic: (b) => b.subarray(0, 3).toString('ascii') === 'GIF' },
  'image/webp': { ext: 'webp', magic: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
};
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private dir() {
    return resolve(getEnv().uploadDir);
  }

  async save(file: Express.Multer.File | undefined, actorId: string, altBn?: string, altEn?: string) {
    if (!file) throw apiError(400, 'NO_FILE', 'Choose an image to upload');
    const type = TYPES[file.mimetype];
    if (!type || !type.magic(file.buffer)) throw apiError(400, 'INVALID_FILE', 'Only PNG, JPG, GIF or WebP images are allowed');
    const storageKey = `${randomUUID()}.${type.ext}`;
    await mkdir(this.dir(), { recursive: true });
    await writeFile(join(this.dir(), storageKey), file.buffer);
    const media = await this.prisma.media.create({
      data: { storageKey, originalName: file.originalname.slice(0, 200), mimeType: file.mimetype, sizeBytes: file.size, altBn, altEn, uploadedById: actorId },
    });
    await this.audit.log({ actorId, action: 'media.upload', entityType: 'Media', entityId: media.id });
    return { id: media.id, url: `/api/v1/media/${media.id}`, mimeType: media.mimeType, sizeBytes: media.sizeBytes };
  }

  list(skip = 0, take = 50) {
    return this.prisma.media.findMany({ orderBy: { createdAt: 'desc' }, skip, take });
  }

  /** The image library: newest first, with the address to use in pages. */
  async library(search = '', skip = 0, take = 48) {
    const where = search ? { originalName: { contains: search, mode: 'insensitive' as const } } : {};
    const [rows, total] = await Promise.all([
      this.prisma.media.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: Math.min(take, 100) }),
      this.prisma.media.count({ where }),
    ]);
    return { total, items: rows.map((m) => ({ id: m.id, url: `/api/v1/media/${m.id}`, originalName: m.originalName, mimeType: m.mimeType, sizeBytes: m.sizeBytes, altBn: m.altBn, altEn: m.altEn, createdAt: m.createdAt })) };
  }

  async remove(actorId: string, id: string) {
    const m = await this.prisma.media.findUnique({ where: { id } });
    if (!m) throw apiError(404, 'NOT_FOUND', 'File not found');
    await this.prisma.media.delete({ where: { id } });
    await unlink(join(this.dir(), m.storageKey)).catch(() => undefined);
    await this.audit.log({ actorId, action: 'media.delete', entityType: 'Media', entityId: id, before: { name: m.originalName } });
    return { ok: true };
  }

  async open(id: string) {
    const m = await this.prisma.media.findUnique({ where: { id } });
    if (!m) throw apiError(404, 'NOT_FOUND', 'File not found');
    const path = join(this.dir(), m.storageKey);
    await stat(path).catch(() => {
      throw apiError(404, 'NOT_FOUND', 'File not found');
    });
    return { stream: createReadStream(path), mimeType: m.mimeType };
  }
}
