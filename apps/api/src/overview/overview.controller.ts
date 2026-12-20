import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { OverviewService } from './overview.service';

@ApiTags('overview')
@Controller()
export class OverviewController {
  constructor(private readonly overview: OverviewService) {}

  /** The landing page of the admin panel. Any staff member may open it; each block is filtered by their permissions. */
  @Get('admin/overview')
  get(@CurrentUser() u: AuthUser) {
    return this.overview.overview(u);
  }
}
