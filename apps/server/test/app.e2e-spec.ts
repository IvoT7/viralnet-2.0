import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('ViralNet API (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  it('GET /api/health', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect((res) => expect(res.body.status).toBe('ok'));
  });

  it('GET /api/pathogens returns the shared presets', () => {
    return request(app.getHttpServer())
      .get('/api/pathogens')
      .expect(200)
      .expect((res) => expect(res.body.length).toBeGreaterThanOrEqual(6));
  });

  it('POST /api/scenarios then runs it', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/scenarios')
      .send({
        name: 'e2e',
        config: {
          population: 50000,
          initialInfected: 5,
          days: 120,
          disease: { r0: 2, incubationDays: 4, infectiousDays: 6, ifr: 0.01 },
          interventions: [],
        },
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/scenarios/${created.body.id}/run?runs=5`)
      .expect(201)
      .expect((res) => expect(res.body.runs).toBe(5));
  });

  afterEach(async () => {
    await app.close();
  });
});
