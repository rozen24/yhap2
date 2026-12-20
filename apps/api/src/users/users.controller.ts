import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, Permissions } from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import { AssignRoleDto, CreateStaffDto, UpdateStatusDto } from './dto/users.dto';
import { ListUsersQuery, UsersService } from './users.service';

@ApiTags('admin')
@Controller('admin')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('users') @Permissions('user.read')
  list(@CurrentUser() actor: AuthUser, @Query() q: ListUsersQuery) {
    return this.users.list(actor, q);
  }

  @Get('users/export.csv') @Permissions('user.export', 'user.read')
  export(@CurrentUser() actor: AuthUser, @Query() q: ListUsersQuery, @Res() res: Response) {
    return this.users.exportCsv(actor, q, res);
  }

  @Get('users/:id') @Permissions('user.read')
  detail(@CurrentUser() actor: AuthUser, @Param('id') id: string) {
    return this.users.detail(actor, id);
  }

  @Patch('users/:id/status') @Permissions('user.manage')
  setStatus(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: UpdateStatusDto) {
    return this.users.setStatus(actor, id, dto.status, dto.reason);
  }

  @Post('users') @Permissions('user.manage')
  createStaff(@CurrentUser() actor: AuthUser, @Body() dto: CreateStaffDto) {
    return this.users.createStaff(actor, dto);
  }

  @Get('roles') @Permissions('role.assign')
  roles() {
    return this.users.listRoles();
  }

  @Post('users/:id/roles') @HttpCode(201) @Permissions('role.assign')
  assign(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: AssignRoleDto) {
    return this.users.assignRole(actor, id, dto);
  }

  @Delete('users/:id/roles/:userRoleId') @Permissions('role.assign')
  remove(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Param('userRoleId', ParseIntPipe) userRoleId: number) {
    return this.users.removeRole(actor, id, userRoleId);
  }
}
