import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

/** Account settings: name, password, and deleting the account. */
describe('Account settings (e2e, FR-01)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });
  afterAll(() => app.close());

  const register = async (email: string) =>
    (await request(app.getHttpServer()).post('/api/auth/register').send({ email, password: 'password123', displayName: 'Ана' }).expect(201)).body
      .token as string;
  const login = (email: string, password: string) => request(app.getHttpServer()).post('/api/auth/login').send({ email, password });
  const call = (method: 'get' | 'patch' | 'post' | 'delete', path: string, token: string) =>
    request(app.getHttpServer())[method](`/api${path}`).set('Authorization', `Bearer ${token}`);

  it('changes the name', async () => {
    const token = await register('name@account.test');
    await call('patch', '/auth/me', token).send({ displayName: 'A' }).expect(400);
    const renamed = await call('patch', '/auth/me', token).send({ displayName: ' Марија ' }).expect(200);
    expect(renamed.body).toMatchObject({ displayName: 'Марија', email: 'name@account.test' });
    expect(renamed.body).not.toHaveProperty('passwordHash');
    expect(renamed.body).not.toHaveProperty('tokenVersion');
    expect((await call('get', '/auth/me', token).expect(200)).body.displayName).toBe('Марија');
    await request(app.getHttpServer()).patch('/api/auth/me').send({ displayName: 'Марија' }).expect(401);
  });

  it('a new password logs out the other devices but not this one', async () => {
    const phone = await register('password@account.test');
    const laptop = (await login('password@account.test', 'password123').expect(200)).body.token as string;

    await call('post', '/auth/password', laptop).send({ current: 'not-it-at-all', password: 'new-password-1' }).expect(403);
    await call('post', '/auth/password', laptop).send({ current: 'password123', password: 'short' }).expect(400);
    await call('get', '/auth/me', phone).expect(200);

    const changed = await call('post', '/auth/password', laptop).send({ current: 'password123', password: 'new-password-1' }).expect(200);
    await call('get', '/auth/me', changed.body.token).expect(200);
    await call('get', '/auth/me', laptop).expect(401);
    await call('get', '/scenarios/mine', phone).expect(401);
    // Pages that guests may use too don't take the old token for a guest.
    await call('post', '/scenarios', phone).send({}).expect(401);
    await login('password@account.test', 'password123').expect(401);
    await login('password@account.test', 'new-password-1').expect(200);
  });

  it('deletes the account with the right password, and its token stops working', async () => {
    const token = await register('gone@account.test');
    await call('delete', '/auth/me', token).send({ password: 'wrong-password' }).expect(403);
    await call('delete', '/auth/me', token).expect(400);
    await call('delete', '/auth/me', token).send({ password: 'password123' }).expect(204);
    await call('get', '/auth/me', token).expect(401);
    await login('gone@account.test', 'password123').expect(401);
    // The email is free again.
    await register('gone@account.test');
  });
});
