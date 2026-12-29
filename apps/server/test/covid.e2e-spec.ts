import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('Real COVID-19 data (e2e, FR-14, FR-15)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env['ADMIN_EMAILS'] = 'data-admin@viralnet.test';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    // init() runs onApplicationBootstrap, which imports the bundled CSV into the (in-memory) store.
    await app.init();
  });

  afterAll(async () => {
    delete process.env['ADMIN_EMAILS'];
    await app.close();
  });

  it('GET /api/covid/MKD returns weekly cases and deaths, cacheable', async () => {
    const res = await request(app.getHttpServer()).get('/api/covid/MKD').expect(200);
    expect(res.headers['cache-control']).toContain('max-age=3600');
    expect(res.body.name.mk).toBe('Македонија');
    expect(res.body.weeks.length).toBeGreaterThan(200);
    expect(res.body.weeks[0]).toEqual({ week: '2020-03-01', cases: 1, deaths: 0 });
    await request(app.getHttpServer()).get('/api/covid/XYZ').expect(404);
  });

  it('GET /api/covid/MKD/estimate turns a growing wave into β and R0', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/covid/MKD/estimate?from=2020-09-27&to=2020-11-08')
      .expect(200);
    expect(res.body.beta).toBeGreaterThan(0.2);
    expect(res.body.r0).toBeCloseTo(res.body.beta * 7, 9);
    await request(app.getHttpServer()).get('/api/covid/MKD/estimate?from=2020-09-27').expect(400);

    const later = await request(app.getHttpServer())
      .get('/api/covid/MKD/estimate?from=2020-09-27&to=2020-11-08&immune=0.2')
      .expect(200);
    expect(later.body.rt).toBeCloseTo(res.body.r0, 9);
    expect(later.body.r0).toBeCloseTo(res.body.r0 / 0.8, 9);
  });

  it('POST /api/covid/MKD/import is for admins only', async () => {
    await request(app.getHttpServer()).post('/api/covid/MKD/import').expect(401);
    const user = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'data-user@viralnet.test', password: 'password123', displayName: 'User' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/covid/MKD/import')
      .set('Authorization', `Bearer ${user.body.token}`)
      .expect(403);
    const admin = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'data-admin@viralnet.test', password: 'password123', displayName: 'Admin' })
      .expect(201);
    const res = await request(app.getHttpServer())
      .post('/api/covid/MKD/import')
      .set('Authorization', `Bearer ${admin.body.token}`)
      .expect(200);
    expect(res.body).toEqual({ country: 'MKD', days: 1674, weeks: 232 });
  });
});
