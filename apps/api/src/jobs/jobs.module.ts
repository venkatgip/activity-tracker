import { Module } from '@nestjs/common';
import { HealthModule } from '../health/health.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { JobsService } from './jobs.service.js';

@Module({ imports: [HealthModule, NotificationsModule], providers: [JobsService] })
export class JobsModule {}
