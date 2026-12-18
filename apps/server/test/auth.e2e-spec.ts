import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

const scenario = {
  name: 'Mine',
  pathogen: 'covid19',
  config: {
    population: 30000,
    initialInfected: 3,
    days: 60,
    disease: { r0: 2, incubationDays: 4, infectiousDays: 6, ifr: 0.01 },
    interventions: [],
  },
};

describe('Auth + ownership (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env['ADMIN_EMAILS'] = 'admin@viralnet.test';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    delete process.env['ADMIN_EMAILS'];
    await app.close();
  });

  const register = (email: string, displayName = 'Tester') =>
    request(app.getHttpServer()).post('/api/auth/register').send({ email, password: 'password123', displayName });

  it('registers, logs in and returns the profile with the token', async () => {
    const reg = await register('ana@viralnet.test', 'Ана').expect(201);
    expect(reg.body.token).toBeTruthy();
    expect(reg.body.user).not.toHaveProperty('passwordHash');

    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'ana@viralnet.test', password: 'password123' })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(200)
      .expect((res) => expect(res.body.displayName).toBe('Ана'));

    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer()).get('/api/auth/me').set('Authorization', 'Bearer nonsense').expect(401);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'ana@viralnet.test', password: 'wrong-password' })
      .expect(401);
  });

  it('saves scenarios for the logged-in user and protects them', async () => {
    const boris = (await register('boris@viralnet.test').expect(201)).body.token as string;
    const vesna = (await register('vesna@viralnet.test').expect(201)).body.token as string;

    const created = await request(app.getHttpServer())
      .post('/api/scenarios')
      .set('Authorization', `Bearer ${boris}`)
      .send(scenario)
      .expect(201);
    expect(created.body.ownerId).toBeTruthy();

    await request(app.getHttpServer())
      .get('/api/scenarios/mine')
      .set('Authorization', `Bearer ${boris}`)
      .expect(200)
      .expect((res) => expect(res.body.map((s: { id: string }) => s.id)).toEqual([created.body.id]));
    await request(app.getHttpServer())
      .get('/api/scenarios/mine')
      .set('Authorization', `Bearer ${vesna}`)
      .expect(200)
      .expect((res) => expect(res.body).toEqual([]));

    // Anyone with the link can open it, only the owner can delete it.
    await request(app.getHttpServer()).get(`/api/scenarios/${created.body.shareCode}`).expect(200);
    await request(app.getHttpServer()).delete(`/api/scenarios/${created.body.id}`).expect(403);
    await request(app.getHttpServer())
      .delete(`/api/scenarios/${created.body.id}`)
      .set('Authorization', `Bearer ${vesna}`)
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/api/scenarios/${created.body.id}`)
      .set('Authorization', `Bearer ${boris}`)
      .expect(204);
  });

  it('keeps the user list and the full scenario list for admins', async () => {
    const user = (await register('user@viralnet.test').expect(201)).body.token as string;
    const admin = await register('admin@viralnet.test').expect(201);
    expect(admin.body.user.role).toBe('admin');

    await request(app.getHttpServer()).get('/api/users').expect(401);
    await request(app.getHttpServer()).get('/api/users').set('Authorization', `Bearer ${user}`).expect(403);
    await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${admin.body.token}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.length).toBeGreaterThanOrEqual(2);
        expect(JSON.stringify(res.body)).not.toContain('passwordHash');
      });
    await request(app.getHttpServer()).get('/api/scenarios').set('Authorization', `Bearer ${user}`).expect(403);
    await request(app.getHttpServer())
      .get('/api/scenarios')
      .set('Authorization', `Bearer ${admin.body.token}`)
      .expect(200);
  });

  it('rejects a duplicate email and a weak password', async () => {
    await register('dup@viralnet.test').expect(201);
    await register('dup@viralnet.test').expect(409);
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'weak@viralnet.test', password: '123', displayName: 'Weak' })
      .expect(400);
  });
});
