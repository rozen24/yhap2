import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { currentRequest } from '../common/request-context';

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string | number | null;
  before?: unknown;
  after?: unknown;
}

const toJson = (v: unknown) => (v === undefined || v === null ? undefined : JSON.parse(JSON.stringify(v)));

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  constructor(private readonly prisma: PrismaService) {}

  /** Never throws: a failed audit write must not break the action being audited. */
  async log(entry: AuditEntry): Promise<void> {
    const ctx = currentRequest();
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: entry.actorId ?? null,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId == null ? null : String(entry.entityId),
          before: toJson(entry.before),
          after: toJson(entry.after),
          ip: ctx?.ip,
          userAgent: ctx?.userAgent?.slice(0, 300),
        },
      });
    } catch (e) {
      this.logger.warn(`audit write failed for ${entry.action}: ${(e as Error).message}`);
    }
  }
}
