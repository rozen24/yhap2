import { Controller, Get, Header, HttpCode, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, Permissions, Public } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { AnalyticsService, StatsQuery, parseFilters } from './analytics.service';

@ApiTags('stats')
@Controller()
export class AnalyticsController {
  constructor(private readonly stats: AnalyticsService) {}

  /** Cached aggregate numbers for the homepage dashboard. */
  @Public() @Get('public/stats')
  @Header('Cache-Control', 'public, max-age=300')
  publicStats() {
    return this.stats.publicStats();
  }

  @Get('admin/stats/dashboard') @Permissions('report.view')
  dashboard(@CurrentUser() u: AuthUser, @Query() q: StatsQuery) {
    return this.stats.dashboard(u, parseFilters(q));
  }

  @Get('admin/stats/crosstab') @Permissions('report.view')
  crosstab(@CurrentUser() u: AuthUser, @Query() q: StatsQuery) {
    return this.stats.crosstab(u, parseFilters(q));
  }

  @Get('admin/stats/crosstab.csv') @Permissions('report.view', 'report.export')
  crosstabCsv(@CurrentUser() u: AuthUser, @Query() q: StatsQuery, @Res() res: Response) {
    return this.stats.crosstabCsv(u, parseFilters(q), res);
  }

  @Post('admin/stats/refresh') @HttpCode(200) @Permissions('stats.refresh')
  async refresh() {
    const r = await this.stats.refreshPublic();
    return { computedAt: r.computedAt };
  }
}
