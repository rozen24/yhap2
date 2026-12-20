import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, Permissions } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { AssessmentsService } from './assessments.service';
import { CreateAssessmentDto, ReplaceQuestionsDto, SubmitDto, UpdateAssessmentDto } from './dto/assessment.dto';

@ApiTags('assessments')
@Controller('assessments')
export class AssessmentsController {
  constructor(private readonly svc: AssessmentsService) {}

  @Get('course/:slug')
  list(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    return this.svc.listForCourse(u.id, slug);
  }

  @Post(':id/start') @HttpCode(200)
  start(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.svc.start(u.id, id);
  }

  @Post('attempts/:attemptId/submit') @HttpCode(200)
  submit(@CurrentUser() u: AuthUser, @Param('attemptId') attemptId: string, @Body() dto: SubmitDto) {
    return this.svc.submit(u.id, attemptId, dto);
  }

  @Get('attempts/:attemptId')
  result(@CurrentUser() u: AuthUser, @Param('attemptId') attemptId: string) {
    return this.svc.result(u.id, attemptId);
  }
}

@ApiTags('admin')
@Controller('admin/assessments')
export class AssessmentsAdminController {
  constructor(private readonly svc: AssessmentsService) {}

  @Get() @Permissions('assessment.manage')
  list(@Query('courseId') courseId?: string) {
    return this.svc.adminList(courseId ? Number(courseId) : undefined);
  }

  @Get(':id') @Permissions('assessment.manage')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.svc.adminGet(id);
  }

  @Post() @Permissions('assessment.manage')
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateAssessmentDto) {
    return this.svc.create(u, dto);
  }

  @Patch(':id') @Permissions('assessment.manage')
  update(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAssessmentDto) {
    return this.svc.update(u, id, dto);
  }

  @Put(':id/questions') @Permissions('assessment.manage')
  questions(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: ReplaceQuestionsDto) {
    return this.svc.replaceQuestions(u, id, dto.questions);
  }

  @Delete(':id') @Permissions('assessment.manage')
  remove(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.svc.remove(u, id);
  }
}
