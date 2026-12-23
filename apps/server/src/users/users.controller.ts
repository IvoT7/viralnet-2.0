import { BadRequestException, Body, Controller, Get, Inject, NotFoundException, Param, Patch, UseGuards } from '@nestjs/common';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { toPublicUser, USER_STORE, type PublicUser, type Role, type UserStore } from './user.store.js';

const ROLES: readonly Role[] = ['user', 'admin'];

/** Admin only (FR-17): the list of accounts, without password hashes, and role changes. */
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class UsersController {
  constructor(@Inject(USER_STORE) private readonly users: UserStore) {}

  @Get()
  async list(): Promise<PublicUser[]> {
    return (await this.users.list()).map(toPublicUser);
  }

  /** PATCH /api/users/:id/role { role: 'user' | 'admin' }. Admins cannot change their own role, so there is always one left. */
  @Patch(':id/role')
  async setRole(@Param('id') id: string, @Body() body: unknown, @CurrentUser() me: AuthUser): Promise<PublicUser> {
    const role = (body as { role?: unknown } | null)?.role;
    if (!ROLES.includes(role as Role)) throw new BadRequestException('role must be "user" or "admin"');
    if (id === me.id) throw new BadRequestException('You cannot change your own role');
    const user = await this.users.setRole(id, role as Role);
    if (!user) throw new NotFoundException('There is no such user');
    return toPublicUser(user);
  }
}
