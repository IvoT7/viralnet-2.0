import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { toPublicUser, USER_STORE, type PublicUser, type UserStore } from './user.store.js';

/** Admin only (FR-17 starts here): the list of accounts, without password hashes. */
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class UsersController {
  constructor(@Inject(USER_STORE) private readonly users: UserStore) {}

  @Get()
  async list(): Promise<PublicUser[]> {
    return (await this.users.list()).map(toPublicUser);
  }
}
