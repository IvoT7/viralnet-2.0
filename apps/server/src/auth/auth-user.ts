import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Role } from '../users/user.store.js';

/** Who is calling, taken from a valid JWT by JwtAuthGuard / OptionalJwtGuard. */
export interface AuthUser {
  id: string;
  email: string;
  role: Role;
}

/** What is inside our JWTs. */
export interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
  /** The account's `tokenVersion` when the token was made. */
  v?: number;
}

export type RequestWithUser = { headers: Record<string, string | string[] | undefined>; user?: AuthUser };

/** `@CurrentUser() user: AuthUser` in a controller method (undefined when not logged in). */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<RequestWithUser>().user,
);

export function bearerToken(req: RequestWithUser): string | null {
  const header = req.headers['authorization'];
  const value = Array.isArray(header) ? header[0] : header;
  const match = value?.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : null;
}
