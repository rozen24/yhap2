import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module';
import { HomeModule } from '../home/home.module';
import { OverviewController } from './overview.controller';
import { OverviewService } from './overview.service';

@Module({ imports: [AnalyticsModule, HomeModule], controllers: [OverviewController], providers: [OverviewService] })
export class OverviewModule {}
