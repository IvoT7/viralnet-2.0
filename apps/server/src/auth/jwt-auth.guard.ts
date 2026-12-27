import { type CanActivate, type ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { USER_STORE, type UserStore } from '../users/user.store.js';
import { bearerToken, type RequestWithUser } from './auth-user.js';
import { accountOf } from './session.js';

/** Like JwtAuthGuard below, but guests may pass too: `request.user` is set only for a valid token. */
@Injectable()
export class OptionalJwtGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    @Inject(USER_STORE) private readonly users: UserStore,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    const token = bearerToken(req);
    if (!token) return true;
    const user = await accountOf(token, this.jwt, this.users);
    if (!user) throw new UnauthorizedException('Your session has expired. Log in again.');
    req.user = { id: user.id, email: user.email, role: user.role };
    return true;
  }
}

/** Route needs a valid `Authorization: Bearer <token>`; sets `request.user`. */
@Injectable()
export class JwtAuthGuard extends OptionalJwtGuard {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!bearerToken(context.switchToHttp().getRequest<RequestWithUser>())) throw new UnauthorizedException('Log in first');
    return super.canActivate(context);
  }
}
