import { Module } from '@nestjs/common';
import { HealthModule } from '../health/health.module.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({ imports: [HealthModule], controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
