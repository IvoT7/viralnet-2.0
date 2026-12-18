import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InMemoryUserStore } from '../users/user.store.js';
import type { JwtPayload } from './auth-user.js';
import { AuthService } from './auth.service.js';
import { jwtSecret } from './jwt-secret.js';

describe('AuthService', () => {
  let auth: AuthService;
  let jwt: JwtService;
  let users: InMemoryUserStore;
  const ana = { email: 'Ana@Example.mk ', password: 'correct horse', displayName: 'Ана' };

  beforeEach(() => {
    users = new InMemoryUserStore();
    jwt = new JwtService({ secret: 'test-secret-long-enough', signOptions: { expiresIn: '1h' } });
    auth = new AuthService(users, jwt);
    delete process.env['ADMIN_EMAILS'];
  });

  it('registers with a bcrypt hash (never the plain password) and returns a valid JWT', async () => {
    const { token, user } = await auth.register(ana);
    expect(user.email).toBe('ana@example.mk');
    expect(user.role).toBe('user');
    expect(user).not.toHaveProperty('passwordHash');
    const stored = await users.findByEmail('ana@example.mk');
    expect(stored?.passwordHash).toMatch(/^\$2[aby]\$10\$/);
    expect(stored?.passwordHash).not.toContain('correct horse');
    const payload = await jwt.verifyAsync<JwtPayload>(token);
    expect(payload.sub).toBe(user.id);
  });

  it('logs in with the right password only, with one message for every failure', async () => {
    await auth.register(ana);
    expect((await auth.login({ email: 'ANA@example.mk', password: 'correct horse' })).user.displayName).toBe('Ана');
    await expect(auth.login({ email: 'ana@example.mk', password: 'wrong password' })).rejects.toThrow(
      new UnauthorizedException('Wrong email or password'),
    );
    await expect(auth.login({ email: 'nobody@example.mk', password: 'correct horse' })).rejects.toThrow(
      new UnauthorizedException('Wrong email or password'),
    );
  });

  it('validates input and refuses a duplicate email', async () => {
    await expect(auth.register({ ...ana, email: 'not-an-email' })).rejects.toThrow(BadRequestException);
    await expect(auth.register({ ...ana, password: 'short' })).rejects.toThrow(BadRequestException);
    await expect(auth.register({ ...ana, displayName: 'A' })).rejects.toThrow(BadRequestException);
    await auth.register(ana);
    await expect(auth.register({ ...ana, displayName: 'Other' })).rejects.toThrow(ConflictException);
  });

  it('makes emails listed in ADMIN_EMAILS admins', async () => {
    process.env['ADMIN_EMAILS'] = 'boss@viralnet.mk, ana@example.mk';
    expect((await auth.register(ana)).user.role).toBe('admin');
    expect((await auth.register({ ...ana, email: 'other@example.mk' })).user.role).toBe('user');
  });

  it('requires a real JWT secret in production', () => {
    expect(() => jwtSecret({ NODE_ENV: 'production' })).toThrow();
    expect(jwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'a-very-long-secret-value' })).toBe('a-very-long-secret-value');
    expect(jwtSecret({ NODE_ENV: 'test' })).toBeTruthy();
  });
});
