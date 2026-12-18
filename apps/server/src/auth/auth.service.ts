import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { toPublicUser, USER_STORE, type PublicUser, type Role, type StoredUser, type UserStore } from '../users/user.store.js';
import type { JwtPayload } from './auth-user.js';

export interface AuthResult {
  token: string;
  user: PublicUser;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_ROUNDS = 10;

/** Register / login with email + password (bcrypt), answered with a JWT (FR-01). */
@Injectable()
export class AuthService {
  constructor(
    @Inject(USER_STORE) private readonly users: UserStore,
    private readonly jwt: JwtService,
  ) {}

  async register(body: unknown): Promise<AuthResult> {
    const { email, password, displayName } = parseRegister(body);
    if (await this.users.findByEmail(email)) throw new ConflictException('An account with this email already exists');
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    let user: StoredUser;
    try {
      user = await this.users.insert({ email, displayName, passwordHash, role: roleFor(email) });
    } catch {
      // Two sign-ups with the same email at the same moment: the unique index wins.
      throw new ConflictException('An account with this email already exists');
    }
    return this.result(user);
  }

  async login(body: unknown): Promise<AuthResult> {
    const b = asObject(body);
    const email = typeof b['email'] === 'string' ? b['email'].trim().toLowerCase() : '';
    const password = typeof b['password'] === 'string' ? b['password'] : '';
    const user = email ? await this.users.findByEmail(email) : null;
    // Same message (and still a bcrypt compare) whether the email exists or not.
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException('Wrong email or password');
    return this.result(user);
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundException('This account no longer exists');
    return toPublicUser(user);
  }

  private async result(user: StoredUser): Promise<AuthResult> {
    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role };
    return { token: await this.jwt.signAsync(payload), user: toPublicUser(user) };
  }
}

// Compared against when the email is unknown, so that takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('viralnet-no-such-user', BCRYPT_ROUNDS);

/** Emails listed in ADMIN_EMAILS (comma-separated) get the admin role when they register. */
function roleFor(email: string, env: NodeJS.ProcessEnv = process.env): Role {
  const admins = (env['ADMIN_EMAILS'] ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email) ? 'admin' : 'user';
}

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object') throw new BadRequestException('Body must be a JSON object');
  return body as Record<string, unknown>;
}

export function parseRegister(body: unknown): { email: string; password: string; displayName: string } {
  const b = asObject(body);
  const email = typeof b['email'] === 'string' ? b['email'].trim().toLowerCase() : '';
  if (!EMAIL.test(email) || email.length > 254) throw new BadRequestException('Enter a valid email address');
  const password = typeof b['password'] === 'string' ? b['password'] : '';
  if (password.length < 8) throw new BadRequestException('The password must have at least 8 characters');
  // bcrypt only uses the first 72 bytes.
  if (Buffer.byteLength(password) > 72) throw new BadRequestException('The password is too long (max 72 bytes)');
  const displayName = typeof b['displayName'] === 'string' ? b['displayName'].trim() : '';
  if (displayName.length < 2 || displayName.length > 40) {
    throw new BadRequestException('The display name must be 2-40 characters');
  }
  return { email, password, displayName };
}
