import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '../users/user.store.js';
import type { RequestWithUser } from './auth-user.js';

const ROLES_KEY = 'viralnet:roles';

/** `@Roles('admin')` on a controller or method. Use after JwtAuthGuard. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Checks the role the account has **now**: JwtAuthGuard reads it from the user store, not from the
 * JWT. Tokens last 7 days, so an admin whose role is taken away would otherwise keep it that long.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles?.length) return true;
    const { user } = context.switchToHttp().getRequest<RequestWithUser>();
    if (user && roles.includes(user.role)) return true;
    throw new ForbiddenException('You do not have permission for this');
  }
}
