import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Equals, IsBoolean } from 'class-validator';
import { CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { LearningService } from './learning.service';

class OathDto {
  @IsBoolean() @Equals(true, { message: 'You must accept the oath to continue' }) accept!: boolean;
}

@ApiTags('learning')
@Controller('learning')
export class LearningController {
  constructor(private readonly learning: LearningService) {}

  @Post('courses/:slug/enroll') @HttpCode(200)
  async enroll(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    const e = await this.learning.enroll(u.id, slug);
    return { id: e.id, status: e.status };
  }

  @Get('courses/:slug')
  overview(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    return this.learning.overview(u.id, slug);
  }

  @Post('lessons/:id/open') @HttpCode(200)
  open(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.learning.open(u.id, id);
  }

  @Post('lessons/:id/complete') @HttpCode(200)
  complete(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.learning.complete(u.id, id);
  }

  @Post('courses/:slug/oath') @HttpCode(200)
  oath(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() _dto: OathDto) {
    return this.learning.takeOath(u.id, slug);
  }
}
