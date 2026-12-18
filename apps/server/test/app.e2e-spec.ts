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
      .expect((res) => {
        expect(res.body.status).toBe('ok');
        // No DATABASE_URL in tests, so scenarios stay in memory.
        expect(res.body.storage).toBe('memory');
      });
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
    await request(app.getHttpServer())
      .get(`/api/scenarios/${created.body.id}/runs`)
      .expect(200)
      .expect((res) => expect(res.body).toHaveLength(1));
  });

  it('rejects an unknown disease preset', () => {
    return request(app.getHttpServer())
      .post('/api/scenarios')
      .send({ name: 'bad', pathogen: 'zombie', config: {} })
      .expect(400);
  });

  it('finds a scenario by share code, then deletes it', async () => {
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/api/scenarios')
      .send({
        name: 'share me',
        config: {
          population: 20000,
          initialInfected: 3,
          days: 90,
          disease: { r0: 1.8, incubationDays: 3, infectiousDays: 5, ifr: 0.002 },
          interventions: [{ type: 'masks', startDay: 5, endDay: 60 }],
        },
      })
      .expect(201);
    await request(server)
      .get(`/api/scenarios/${created.body.shareCode}`)
      .expect(200)
      .expect((res) => expect(res.body.id).toBe(created.body.id));
    await request(server).delete(`/api/scenarios/${created.body.id}`).expect(204);
    await request(server).get(`/api/scenarios/${created.body.id}`).expect(404);
  });

  afterEach(async () => {
    await app.close();
  });
});
