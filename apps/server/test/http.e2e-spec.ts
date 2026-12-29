import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureHttp } from './../src/http-setup.js';

/** The hosting settings from main.ts: CORS_ORIGINS and TRUST_PROXY. */
describe('HTTP setup for hosting (e2e, NFR-05, NFR-07)', () => {
  let app: NestExpressApplication;

  async function start(env: NodeJS.ProcessEnv): Promise<void> {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureHttp(app, env);
    await app.init();
  }

  afterEach(async () => {
    await app.close();
  });

  it('lets the live site, its previews and localhost call the API, and nobody else', async () => {
    await start({
      CORS_ORIGINS:
        'https://viralnet-mk.netlify.app, https://*--viralnet-mk.netlify.app/',
    });
    const allowed = [
      'https://viralnet-mk.netlify.app',
      'https://deploy-preview-4--viralnet-mk.netlify.app',
      'http://localhost:4200',
    ];
    for (const origin of allowed) {
      const res = await request(app.getHttpServer())
        .get('/api/health')
        .set('Origin', origin)
        .expect(200);
      expect(res.headers['access-control-allow-origin']).toBe(origin);
    }
    for (const origin of [
      'https://evil.example',
      'https://viralnet-mk.netlify.app.evil.example',
    ]) {
      const res = await request(app.getHttpServer())
        .get('/api/health')
        .set('Origin', origin);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    }
  });

  it('rate-limits each visitor separately behind a proxy (TRUST_PROXY=1)', async () => {
    await start({ TRUST_PROXY: '1' });
    const login = (ip: string) =>
      request(app.getHttpServer())
        .post('/api/auth/login')
        .set('X-Forwarded-For', ip)
        .send({ email: 'nobody@example.mk', password: 'wrong-password' });

    for (let i = 0; i < 10; i++) await login('203.0.113.1').expect(401);
    await login('203.0.113.1').expect(429);
    // Another visitor behind the same proxy is not blocked.
    await login('203.0.113.2').expect(401);
  });

  it('a guest can not keep the server busy with simulations', async () => {
    await start({ TRUST_PROXY: '1' });
    const post = (path: string, ip: string) => request(app.getHttpServer()).post(path).set('X-Forwarded-For', ip);
    const scenario = {
      name: 'Small',
      config: { population: 100, initialInfected: 1, days: 5, disease: { r0: 2, incubationDays: 5, infectiousDays: 7, ifr: 0.01 } },
    };
    const { body } = await post('/api/scenarios', '203.0.113.1').send(scenario).expect(201);
    for (let i = 0; i < 30; i++) await post(`/api/scenarios/${body.id}/run?runs=1`, '203.0.113.1').expect(201);
    await post(`/api/scenarios/${body.id}/run?runs=1`, '203.0.113.1').expect(429);
    await post(`/api/scenarios/${body.id}/run?runs=1`, '203.0.113.2').expect(201);

    for (let i = 0; i < 29; i++) await post('/api/scenarios', '203.0.113.1').send(scenario).expect(201);
    await post('/api/scenarios', '203.0.113.1').send(scenario).expect(429);
  });

  describe('with CLIENT_IP_HEADER (Render: Cloudflare sets cf-connecting-ip)', () => {
    beforeEach(() => {
      process.env['CLIENT_IP_HEADER'] = 'cf-connecting-ip';
    });
    afterEach(() => {
      delete process.env['CLIENT_IP_HEADER'];
    });

    it('rate-limits by that header, so a faked X-Forwarded-For does not help', async () => {
      await start({ TRUST_PROXY: '3' });
      const login = (visitor: string, fakeIp: string) =>
        request(app.getHttpServer())
          .post('/api/auth/login')
          .set('CF-Connecting-IP', visitor)
          .set('X-Forwarded-For', fakeIp)
          .send({ email: 'nobody@example.mk', password: 'wrong-password' });

      for (let i = 0; i < 10; i++)
        await login('203.0.113.1', `198.51.100.${i}`).expect(401);
      await login('203.0.113.1', '198.51.100.99').expect(429);
      await login('203.0.113.2', '198.51.100.1').expect(401);

      const health = await request(app.getHttpServer())
        .get('/api/health')
        .set('CF-Connecting-IP', '203.0.113.3');
      expect(health.body.clientIpFrom).toBe('header');
    });
  });
});
