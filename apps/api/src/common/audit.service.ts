import { Injectable, Logger } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Where the current request came from. Set once per request in main.ts; read when a log row is written. */
export interface RequestInfo {
  ip?: string;
  userAgent?: string;
}
export const requestInfo = new AsyncLocalStorage<RequestInfo>();

export interface AuditEntry {
  /** Who did it. Null for events with no signed-in user (e.g. a refused sign-in). */
  actor: { id: string; name: string; email: string } | null;
  entity: string;
  entityId: string;
  action: string;
  /** One readable sentence. This is what people see in the Activity log. */
  summary: string;
  projectId?: string | null;
  diff?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  constructor(private readonly prisma: PrismaService) {}

  private data(e: AuditEntry): Prisma.AuditLogUncheckedCreateInput {
    const req = requestInfo.getStore();
    return {
      actorId: e.actor?.id ?? null,
      actorName: e.actor?.name ?? null,
      actorEmail: e.actor?.email ?? null,
      entity: e.entity,
      entityId: e.entityId,
      action: e.action,
      summary: e.summary.slice(0, 500),
      projectId: e.projectId ?? null,
      diff: e.diff as Prisma.InputJsonValue | undefined,
      ip: req?.ip ?? null,
      userAgent: req?.userAgent ?? null,
    };
  }

  /**
   * Records one event.
   * Without `tx` it is best effort: a logging failure never fails the user's request.
   * With `tx` it joins the caller's transaction, so the change and its log row succeed or fail together.
   */
  async log(entry: AuditEntry, tx?: Prisma.TransactionClient): Promise<void> {
    if (tx) {
      await tx.auditLog.create({ data: this.data(entry) });
      return;
    }
    try {
      await this.prisma.auditLog.create({ data: this.data(entry) });
    } catch (err) {
      this.logger.warn(`Activity log write failed: ${(err as Error).message}`);
    }
  }
}
