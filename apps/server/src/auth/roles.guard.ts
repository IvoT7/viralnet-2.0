import { type CanActivate, type ExecutionContext, ForbiddenException, Inject, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Role, USER_STORE, type UserStore } from '../users/user.store.js';
import type { RequestWithUser } from './auth-user.js';

const ROLES_KEY = 'viralnet:roles';

/** `@Roles('admin')` on a controller or method. Use after JwtAuthGuard. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Checks the role the account has **now**, in the user store, not the one written in the JWT.
 * Tokens last 7 days, so an admin whose role is taken away would otherwise keep it that long.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(USER_STORE) private readonly users: UserStore,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles?.length) return true;
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    const current = req.user ? await this.users.findById(req.user.id) : null;
    if (current && req.user && roles.includes(current.role)) {
      req.user.role = current.role;
      return true;
    }
    throw new ForbiddenException('You do not have permission for this');
  }
}
