import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseIntPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, Permissions, Public } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { HomeService } from './home.service';

/** The public home page, and the admin tools that edit it. Everything under admin/home needs site.manage. */
@ApiTags('home')
@Controller()
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Public() @Get('public/home')
  @Header('Cache-Control', 'public, max-age=10')
  publicHome() {
    return this.home.publicHome();
  }

  @Get('admin/home') @Permissions('site.manage')
  adminHome() {
    return this.home.adminHome();
  }

  /** The working copy as visitors would see it once published. Never cached. */
  @Get('admin/home/preview') @Header('Cache-Control', 'no-store') @Permissions('site.manage')
  preview() {
    return this.home.preview();
  }

  @Get('admin/home/status') @Permissions('site.manage')
  status() {
    return this.home.status();
  }

  @Post('admin/home/publish') @HttpCode(200) @Permissions('site.manage')
  publish(@CurrentUser() u: AuthUser) {
    return this.home.publish(u);
  }

  @Post('admin/home/discard') @HttpCode(200) @Permissions('site.manage')
  discard(@CurrentUser() u: AuthUser) {
    return this.home.discard(u);
  }

  @Put('admin/home/site') @Permissions('site.manage')
  saveSite(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    return this.home.saveSite(u, body);
  }

  @Post('admin/home/menu') @Permissions('site.manage')
  createMenu(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    return this.home.createMenu(u, body);
  }
  @Post('admin/home/menu/reorder') @HttpCode(200) @Permissions('site.manage')
  reorderMenu(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    return this.home.reorderMenu(u, body);
  }
  @Patch('admin/home/menu/:id') @Permissions('site.manage')
  updateMenu(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.home.updateMenu(u, id, body);
  }
  @Delete('admin/home/menu/:id') @Permissions('site.manage')
  deleteMenu(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.home.deleteMenu(u, id);
  }

  @Post('admin/home/sections') @Permissions('site.manage')
  createSection(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    return this.home.createSection(u, body);
  }
  @Post('admin/home/sections/reorder') @HttpCode(200) @Permissions('site.manage')
  reorderSections(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    return this.home.reorderSections(u, body);
  }
  @Patch('admin/home/sections/:id') @Permissions('site.manage')
  updateSection(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.home.updateSection(u, id, body);
  }
  @Delete('admin/home/sections/:id') @Permissions('site.manage')
  deleteSection(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.home.deleteSection(u, id);
  }

  @Post('admin/home/sections/:id/items') @Permissions('site.manage')
  createItem(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.home.createItem(u, id, body);
  }
  @Post('admin/home/sections/:id/items/reorder') @HttpCode(200) @Permissions('site.manage')
  reorderItems(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.home.reorderItems(u, id, body);
  }
  @Patch('admin/home/items/:id') @Permissions('site.manage')
  updateItem(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.home.updateItem(u, id, body);
  }
  @Delete('admin/home/items/:id') @Permissions('site.manage')
  deleteItem(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.home.deleteItem(u, id);
  }

  @Post('admin/home/reset') @HttpCode(200) @Permissions('site.manage')
  reset(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    return this.home.reset(u, body);
  }
}
