import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, StreamableFile, UploadedFile, UseInterceptors, Header } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CurrentUser, Permissions, Public } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { CatalogService, parseLang } from './catalog.service';
import { ContentAdminService } from './content-admin.service';
import { MAX_UPLOAD_BYTES, MediaService } from './media.service';
import { CreateCourseDto, CreateLessonDto, CreateModuleDto, RejectDto, ReorderDto, UpdateCourseDto, UpdateLessonDto, UpdateModuleDto } from './dto/content.dto';

@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly media: MediaService,
  ) {}

  @Public() @Get('courses')
  courses() {
    return this.catalog.listCourses();
  }

  @Public() @Get('courses/:slug/outline')
  outline(@Param('slug') slug: string, @CurrentUser() user?: AuthUser) {
    return this.catalog.outline(slug, user?.id);
  }

  @Get('lessons/:id')
  lesson(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number, @Query('lang') lang?: string, @Query('preview') preview?: string) {
    return this.catalog.lesson(user, id, parseLang(lang), preview === '1' || preview === 'true');
  }

  @Public() @Get('media/:id')
  @Header('Cache-Control', 'public, max-age=86400')
  @Header('X-Content-Type-Options', 'nosniff')
  async file(@Param('id') id: string) {
    const { stream, mimeType } = await this.media.open(id);
    return new StreamableFile(stream, { type: mimeType });
  }
}

@ApiTags('admin')
@Controller('admin')
export class ContentAdminController {
  constructor(
    private readonly content: ContentAdminService,
    private readonly media: MediaService,
  ) {}

  @Get('courses') @Permissions('content.read_draft')
  courses() {
    return this.content.listCourses();
  }

  @Get('courses/:id/tree') @Permissions('content.read_draft')
  tree(@Param('id', ParseIntPipe) id: number) {
    return this.content.tree(id);
  }

  @Post('courses') @Permissions('content.manage')
  createCourse(@CurrentUser() u: AuthUser, @Body() dto: CreateCourseDto) {
    return this.content.createCourse(u, dto);
  }

  @Patch('courses/:id') @Permissions('content.manage')
  updateCourse(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCourseDto) {
    return this.content.updateCourse(u, id, dto);
  }

  @Post('courses/:id/modules/reorder') @Permissions('content.manage')
  reorderModules(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: ReorderDto) {
    return this.content.reorderModules(u, id, dto.ids);
  }

  @Post('modules') @Permissions('content.manage')
  createModule(@CurrentUser() u: AuthUser, @Body() dto: CreateModuleDto) {
    return this.content.createModule(u, dto);
  }

  @Patch('modules/:id') @Permissions('content.manage')
  updateModule(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateModuleDto) {
    return this.content.updateModule(u, id, dto);
  }

  @Delete('modules/:id') @Permissions('content.manage')
  deleteModule(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.content.deleteModule(u, id);
  }

  @Post('modules/:id/lessons/reorder') @Permissions('content.manage')
  reorderLessons(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: ReorderDto) {
    return this.content.reorderLessons(u, id, dto.ids);
  }

  @Get('lessons/:id') @Permissions('content.read_draft')
  getLesson(@Param('id', ParseIntPipe) id: number) {
    return this.content.getLesson(id);
  }

  @Post('lessons') @Permissions('content.manage')
  createLesson(@CurrentUser() u: AuthUser, @Body() dto: CreateLessonDto) {
    return this.content.createLesson(u, dto);
  }

  @Patch('lessons/:id') @Permissions('content.manage')
  updateLesson(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateLessonDto) {
    return this.content.updateLesson(u, id, dto);
  }

  @Delete('lessons/:id') @Permissions('content.manage')
  deleteLesson(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.content.deleteLesson(u, id);
  }

  @Post('lessons/:id/submit') @Permissions('lesson.submit')
  submit(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.content.submit(u, id);
  }

  @Post('lessons/:id/reject') @Permissions('lesson.publish')
  reject(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: RejectDto) {
    return this.content.reject(u, id, dto.note);
  }

  @Post('lessons/:id/publish') @Permissions('lesson.publish')
  publish(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.content.publish(u, id);
  }

  @Post('lessons/:id/unpublish') @Permissions('lesson.publish')
  unpublish(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.content.unpublish(u, id);
  }

  @Get('lessons/:id/revisions') @Permissions('content.read_draft')
  revisions(@Param('id', ParseIntPipe) id: number) {
    return this.content.revisions(id);
  }

  @Post('lessons/:id/revisions/:version/restore') @Permissions('content.manage')
  restore(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Param('version', ParseIntPipe) version: number) {
    return this.content.restoreRevision(u, id, version);
  }

  @Post('media') @Permissions('media.upload')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  upload(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File | undefined, @Body() body: { altBn?: string; altEn?: string }) {
    return this.media.save(file, u.id, body?.altBn, body?.altEn);
  }

  @Get('media/library') @Permissions('media.upload')
  library(@Query('search') search?: string, @Query('skip') skip?: string) {
    return this.media.library((search ?? '').slice(0, 100), Number(skip) || 0);
  }

  @Delete('media/:id') @Permissions('lesson.publish')
  removeMedia(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.media.remove(u.id, id);
  }

  @Get('media') @Permissions('media.upload')
  listMedia(@Query('skip') skip?: string) {
    return this.media.list(Number(skip) || 0);
  }
}
