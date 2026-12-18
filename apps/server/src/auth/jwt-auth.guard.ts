import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { bearerToken, type JwtPayload, type RequestWithUser } from './auth-user.js';

/** Route needs a valid `Authorization: Bearer <token>`; sets `request.user`. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    const token = bearerToken(req);
    if (!token) throw new UnauthorizedException('Log in first');
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token);
      req.user = { id: payload.sub, email: payload.email, role: payload.role };
      return true;
    } catch {
      throw new UnauthorizedException('Your session has expired. Log in again.');
    }
  }
}

/** Like JwtAuthGuard, but guests may pass too: `request.user` is set only for a valid token. */
@Injectable()
export class OptionalJwtGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    const token = bearerToken(req);
    if (token) {
      try {
        const payload = await this.jwt.verifyAsync<JwtPayload>(token);
        req.user = { id: payload.sub, email: payload.email, role: payload.role };
      } catch {
        throw new UnauthorizedException('Your session has expired. Log in again.');
      }
    }
    return true;
  }
}
