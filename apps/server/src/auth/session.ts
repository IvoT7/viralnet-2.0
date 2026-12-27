import type { JwtService } from '@nestjs/jwt';
import type { StoredUser, UserStore } from '../users/user.store.js';
import type { JwtPayload } from './auth-user.js';

/**
 * The account behind a token, as it is now. Null when the token is broken or expired, the account
 * was deleted, or its password has changed since the token was made (the version is different).
 * A database that doesn't answer is an error, not null: nobody should be logged out by that.
 */
export async function accountOf(token: string, jwt: JwtService, users: UserStore): Promise<StoredUser | null> {
  let payload: JwtPayload;
  try {
    payload = await jwt.verifyAsync<JwtPayload>(token);
  } catch {
    return null;
  }
  const user = await users.findById(payload.sub);
  // Tokens from before versions existed have none and count as 0, like the accounts from then.
  return user && (payload.v ?? 0) === user.tokenVersion ? user : null;
}
