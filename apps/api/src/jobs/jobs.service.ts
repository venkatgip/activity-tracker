import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { HEALTH_DEFAULTS } from '@tracker/shared';
import { PgBoss } from 'pg-boss';
import { ENV, type Env } from '../config/env.js';
import { isOverdue, isStale } from '../health/health.rules.js';
import { HealthService, toFacts } from '../health/health.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

const JOBS = {
  healthNightly: { queue: 'health-nightly', cron: '30 1 * * *' },
  staleCheck: { queue: 'stale-check', cron: '0 9 * * 1-5' },
  dueCheck: { queue: 'due-check', cron: '0 * * * *' },
  dailyDigest: { queue: 'daily-digest', cron: '15 9 * * 1-5' },
} as const;

const jobInclude = {
  project: { select: { name: true, ownerId: true } },
  assignee: { select: { name: true } },
} as const;

/** Scheduled work, run by pg-boss (the queue lives in PostgreSQL, so there is no Redis to run). */
@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private boss?: PgBoss;

  constructor(
    private readonly prisma: PrismaService,
    private readonly health: HealthService,
    private readonly notifications: NotificationsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async onModuleInit() {
    if (!this.env.JOBS_ENABLED) {
      this.logger.log('Background jobs are disabled (JOBS_ENABLED=false)');
      return;
    }
    try {
      const boss = new PgBoss(this.env.DATABASE_URL);
      boss.on('error', (err: Error) => this.logger.error(`pg-boss: ${err.message}`));
      await boss.start();

      const handlers: Record<string, () => Promise<void>> = {
        [JOBS.healthNightly.queue]: () => this.runHealthNightly(),
        [JOBS.staleCheck.queue]: () => this.runStaleCheck(),
        [JOBS.dueCheck.queue]: () => this.runDueCheck(),
        [JOBS.dailyDigest.queue]: () => this.runDailyDigest(),
      };
      for (const { queue, cron } of Object.values(JOBS)) {
        await boss.createQueue(queue);
        await boss.schedule(queue, cron, null, { tz: this.env.APP_TIMEZONE });
        await boss.work(queue, async () => {
          try {
            await handlers[queue]();
          } catch (err) {
            this.logger.error(`Job ${queue} failed: ${(err as Error).message}`);
            throw err;
          }
        });
      }
      this.boss = boss;
      this.logger.log(`Scheduled ${Object.keys(handlers).length} background jobs (${this.env.APP_TIMEZONE})`);
    } catch (err) {
      // The API still serves requests without jobs; report loudly instead of crashing.
      this.logger.error(`Could not start background jobs: ${(err as Error).message}`);
    }
  }

  async onModuleDestroy() {
    await this.boss?.stop({ graceful: true, timeout: 5000 }).catch(() => undefined);
  }

  /** Recalculates every project's cached health and progress. */
  async runHealthNightly() {
    const n = await this.health.recalculateAll();
    this.logger.log(`Health recalculated for ${n} projects`);
  }

  /** Alerts the assignee (and the project owner for blockers) about work with no recent update. */
  async runStaleCheck(now = new Date()) {
    const rows = await this.prisma.activity.findMany({
      where: {
        status: { in: ['IN_PROGRESS', 'BLOCKED'] },
        lastUpdateAt: { lt: new Date(now.getTime() - HEALTH_DEFAULTS.staleWorkingDays * DAY_MS) },
        project: { archivedAt: null },
      },
      include: jobInclude,
    });
    const items = [];
    for (const a of rows) {
      if (!isStale(toFacts(a), now)) continue;
      const link = `/projects/${a.projectId}`;
      items.push({
        userId: a.assigneeId,
        type: 'STALE' as const,
        title: `Update needed: ${a.title}`,
        body: `No update for ${HEALTH_DEFAULTS.staleWorkingDays}+ working days (${a.project.name})`,
        link,
        dedupeKey: `STALE:${a.id}:${ymd(now)}`,
      });
      if (a.status === 'BLOCKED' && a.project.ownerId !== a.assigneeId) {
        items.push({
          userId: a.project.ownerId,
          type: 'STALE' as const,
          title: `Stale blocker: ${a.title}`,
          body: a.blockedReason ?? `${a.assignee.name} has not updated this blocked activity`,
          link,
          dedupeKey: `STALE_OWNER:${a.id}:${ymd(now)}`,
        });
      }
    }
    await this.notifications.notify(items);
    this.logger.log(`Stale check: ${items.length} notifications`);
  }

  /** One reminder per day for work that is due within 24 hours or already overdue. */
  async runDueCheck(now = new Date()) {
    const rows = await this.prisma.activity.findMany({
      where: {
        status: { notIn: ['DONE', 'CANCELLED'] },
        dueDate: { not: null, lt: new Date(now.getTime() + HEALTH_DEFAULTS.dueSoonHours * 3600_000) },
        project: { archivedAt: null },
      },
      include: jobInclude,
    });
    const items = rows.map((a) => {
      const overdue = isOverdue(toFacts(a), now);
      return {
        userId: a.assigneeId,
        type: overdue ? ('OVERDUE' as const) : ('DUE_SOON' as const),
        title: `${overdue ? 'Overdue' : 'Due soon'}: ${a.title}`,
        body: a.project.name,
        link: `/projects/${a.projectId}`,
        dedupeKey: `${overdue ? 'OVERDUE' : 'DUE_SOON'}:${a.id}:${ymd(now)}`,
      };
    });
    await this.notifications.notify(items);
    this.logger.log(`Due check: ${items.length} notifications`);
  }

  /** A short in-app summary for each person with open work. */
  async runDailyDigest(now = new Date()) {
    const rows = await this.prisma.activity.findMany({
      where: { status: { notIn: ['DONE', 'CANCELLED'] }, project: { archivedAt: null }, assignee: { isActive: true } },
      select: { assigneeId: true, status: true, dueDate: true, estimatedHours: true, lastUpdateAt: true },
    });
    const byUser = new Map<string, typeof rows>();
    for (const r of rows) byUser.set(r.assigneeId, [...(byUser.get(r.assigneeId) ?? []), r]);

    const items = [...byUser.entries()].map(([userId, list]) => {
      const overdue = list.filter((a) => isOverdue(toFacts(a), now)).length;
      const blocked = list.filter((a) => a.status === 'BLOCKED').length;
      const parts = [`${list.length} open`, overdue ? `${overdue} overdue` : null, blocked ? `${blocked} blocked` : null];
      return {
        userId,
        type: 'DAILY_DIGEST' as const,
        title: 'Your day',
        body: parts.filter(Boolean).join(', '),
        link: '/my-work',
        dedupeKey: `DIGEST:${ymd(now)}`,
      };
    });
    await this.notifications.notify(items);
    this.logger.log(`Daily digest: ${items.length} people`);
  }
}
