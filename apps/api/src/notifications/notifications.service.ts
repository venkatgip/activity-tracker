import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { NotificationsResponse, NotificationType } from '@tracker/shared';
import { sendNotification, setVapidDetails } from 'web-push';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface NewNotification {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  /** Same key for the same user is stored once, e.g. "STALE:<activityId>:2026-12-12". */
  dedupeKey?: string;
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private pushEnabled = false;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit() {
    if (this.env.VAPID_PUBLIC_KEY && this.env.VAPID_PRIVATE_KEY) {
      setVapidDetails(this.env.VAPID_SUBJECT, this.env.VAPID_PUBLIC_KEY, this.env.VAPID_PRIVATE_KEY);
      this.pushEnabled = true;
    } else {
      this.logger.log('Web Push is off (VAPID keys not set). In-app notifications still work.');
    }
  }

  get publicKey(): string | null {
    return this.pushEnabled ? (this.env.VAPID_PUBLIC_KEY ?? null) : null;
  }

  /** Stores notifications (skipping duplicates) and pushes the new ones. Never throws. */
  async notify(items: NewNotification[]): Promise<void> {
    try {
      const unique = new Map<string, NewNotification>();
      for (const n of items) unique.set(`${n.userId}|${n.dedupeKey ?? Math.random()}`, n);
      let fresh = [...unique.values()];

      const keyed = fresh.filter((n) => n.dedupeKey);
      if (keyed.length) {
        const existing = await this.prisma.notification.findMany({
          where: { OR: keyed.map((n) => ({ userId: n.userId, dedupeKey: n.dedupeKey })) },
          select: { userId: true, dedupeKey: true },
        });
        const seen = new Set(existing.map((e) => `${e.userId}|${e.dedupeKey}`));
        fresh = fresh.filter((n) => !n.dedupeKey || !seen.has(`${n.userId}|${n.dedupeKey}`));
      }
      if (fresh.length === 0) return;

      await this.prisma.notification.createMany({
        data: fresh.map((n) => ({
          userId: n.userId,
          type: n.type,
          title: n.title,
          body: n.body,
          link: n.link,
          dedupeKey: n.dedupeKey,
        })),
        skipDuplicates: true,
      });
      void this.push(fresh);
    } catch (err) {
      this.logger.error(`Could not create notifications: ${(err as Error).message}`);
    }
  }

  private async push(items: NewNotification[]): Promise<void> {
    if (!this.pushEnabled) return;
    const subs = await this.prisma.pushSubscription.findMany({
      where: { userId: { in: [...new Set(items.map((i) => i.userId))] } },
    });
    for (const sub of subs) {
      for (const n of items.filter((i) => i.userId === sub.userId)) {
        try {
          await sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify({ title: n.title, body: n.body ?? '', url: n.link ?? '/' }),
          );
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await this.prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
            break;
          }
          this.logger.warn(`Push failed (${status ?? 'unknown'})`);
        }
      }
    }
  }

  async list(userId: string): Promise<NotificationsResponse> {
    const [rows, unread] = await Promise.all([
      this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return {
      unread,
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        body: r.body,
        link: r.link,
        readAt: r.readAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }

  async markRead(userId: string, input: { ids?: string[]; all?: boolean }) {
    const where = input.all
      ? { userId, readAt: null }
      : { userId, readAt: null, id: { in: input.ids ?? [] } };
    const r = await this.prisma.notification.updateMany({ where, data: { readAt: new Date() } });
    return { updated: r.count };
  }

  async subscribe(userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent?: string) {
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      update: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent },
      create: { userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent },
    });
    return { ok: true };
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
    return { ok: true };
  }
}
