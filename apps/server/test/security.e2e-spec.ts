import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Test } from '@nestjs/testing';
import fc from 'fast-check';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureHttp } from './../src/http-setup.js';

/**
 * Who may call each route of the API. A new route must be added here, or the first test fails:
 * nobody can publish an address without deciding who it is for.
 */
const ACCESS: Record<string, 'everyone' | 'user' | 'admin'> = {
  'GET /api/health': 'everyone',
  'GET /api/pathogens': 'everyone',
  'GET /api/pathogens/:id': 'everyone',
  'GET /api/covid': 'everyone',
  'GET /api/covid/:country': 'everyone',
  'GET /api/covid/:country/estimate': 'everyone',
  'POST /api/covid/:country/import': 'admin',
  'POST /api/auth/register': 'everyone',
  'POST /api/auth/login': 'everyone',
  'GET /api/auth/me': 'user',
  'PATCH /api/auth/me': 'user',
  'DELETE /api/auth/me': 'user',
  'POST /api/auth/password': 'user',
  'GET /api/users': 'admin',
  'PATCH /api/users/:id/role': 'admin',
  'GET /api/scenarios': 'admin',
  'GET /api/scenarios/mine': 'user',
  'GET /api/scenarios/:id': 'everyone',
  'GET /api/scenarios/:id/runs': 'everyone',
  'POST /api/scenarios': 'everyone',
  'POST /api/scenarios/:id/run': 'everyone',
  'DELETE /api/scenarios/:id': 'everyone',
  'GET /api/leaderboard': 'everyone',
  'GET /api/leaderboard/daily': 'everyone',
  'GET /api/leaderboard/mine': 'user',
  'GET /api/leaderboard/:id': 'everyone',
  'POST /api/leaderboard': 'user',
  'GET /api/achievements/mine': 'user',
  'GET /api/multiplayer/mine': 'user',
  'GET /api/admin/activity': 'admin',
  'GET /api/admin/pathogens': 'admin',
  'POST /api/admin/pathogens': 'admin',
  'PATCH /api/admin/pathogens/:id': 'admin',
  'DELETE /api/admin/pathogens/:id': 'admin',
  'GET /api/admin/regions': 'admin',
  'POST /api/admin/regions': 'admin',
  'PATCH /api/admin/regions/:id': 'admin',
  'DELETE /api/admin/regions/:id': 'admin',
};

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
}

describe('Security of the API (e2e, NFR-05)', () => {
  let app: NestExpressApplication;
  let account: { token: string; user: { id: string; email: string } };

  beforeAll(async () => {
    // Hundreds of requests from one address; the limits are tested in http.e2e-spec.ts.
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureHttp(app);
    await app.init();
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'security@viralnet.test', password: 'password123', displayName: 'Security' })
      .expect(201);
    account = res.body;
  });
  afterAll(() => app.close());

  const call = (route: string, token?: string) => {
    const [method, path] = route.split(' ');
    const url = path.replace(':country', 'MKD').replace(':id', '1');
    const req = request(app.getHttpServer())[method.toLowerCase() as 'get'](url);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const only = (...who: string[]) => Object.keys(ACCESS).filter((route) => who.includes(ACCESS[route]));

  it('every route has a decision about who may use it', () => {
    const { router } = app.getHttpAdapter().getInstance() as { router: { stack: Layer[] } };
    const routes = router.stack.flatMap(({ route }) =>
      route ? Object.keys(route.methods).map((method) => `${method.toUpperCase()} ${route.path}`) : [],
    );
    expect([...new Set(routes)].sort()).toEqual(Object.keys(ACCESS).sort());
  });

  // Changing the password and deleting the account share the limit of 10 requests a minute, which counts per route.
  it.each(only('user', 'admin'))('%s needs a login', async (route) => {
    await call(route).expect(401);
    await call(route, 'not-a-token').expect(401);
  });

  it.each(only('admin'))('%s is closed for an ordinary user', async (route) => {
    await call(route, account.token).expect(403);
  });

  it('refuses tokens that were changed, expired, unsigned or signed by somebody else', async () => {
    const jwt = app.get(JwtService, { strict: false });
    const payload = { sub: account.user.id, email: account.user.email, role: 'admin' };
    const me = (token: string) => call('GET /api/auth/me', token);

    await me(jwt.sign(payload)).expect(200);
    await me(jwt.sign(payload, { expiresIn: -10 })).expect(401);
    await me(new JwtService({ secret: 'somebody-elses-secret' }).sign(payload)).expect(401);

    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    await me(`${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.`).expect(401);
    const [header, , signature] = account.token.split('.');
    await me(`${header}.${encode({ ...payload, sub: 'somebody-else' })}.${signature}`).expect(401);
  });

  it('a token that says "admin" does not make an admin: the account decides', async () => {
    const token = app.get(JwtService, { strict: false }).sign({ sub: account.user.id, email: account.user.email, role: 'admin' });
    await call('GET /api/users', token).expect(403);
  });

  it('never sends a password hash, and a wrong email looks like a wrong password', async () => {
    const login = (email: string, password: string) =>
      request(app.getHttpServer()).post('/api/auth/login').send({ email, password });
    const right = await login('security@viralnet.test', 'password123').expect(200);
    expect(JSON.stringify(right.body)).not.toMatch(/hash|\$2[aby]\$/i);
    const wrongPassword = await login('security@viralnet.test', 'password124').expect(401);
    const wrongEmail = await login('nobody@viralnet.test', 'password123').expect(401);
    expect(wrongEmail.body).toEqual(wrongPassword.body);
  });

  it('answers any JSON with a clear refusal, never with a crash', async () => {
    const strange = fc.oneof(
      fc.jsonValue(),
      fc.record({ name: fc.jsonValue(), pathogen: fc.jsonValue(), config: fc.jsonValue() }),
      fc.record({
        name: fc.string(),
        config: fc.record({
          population: fc.jsonValue(),
          initialInfected: fc.jsonValue(),
          days: fc.jsonValue(),
          disease: fc.jsonValue(),
          interventions: fc.jsonValue(),
        }),
      }),
    );
    await fc.assert(
      fc.asyncProperty(strange, async (body) => {
        const res = await request(app.getHttpServer())
          .post('/api/scenarios')
          .set('Content-Type', 'application/json')
          .send(JSON.stringify(body));
        expect(res.status, JSON.stringify(body)).toBe(400);
        expect(res.body).toHaveProperty('message');
      }),
      { numRuns: 200 },
    );
  });

  it('refuses numbers that are really objects and texts with a zero character', async () => {
    const config = { population: 1000, initialInfected: { toString: 0 }, days: 10, disease: {}, interventions: [] };
    await request(app.getHttpServer()).post('/api/scenarios').send({ name: 'x', config }).expect(400);
    await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'a\u0000', password: 'password123' }).expect(400);
    await request(app.getHttpServer()).get('/api/scenarios/%00').expect(400);
  });

  it('refuses text that is not JSON and bodies that are far too big', async () => {
    const post = () => request(app.getHttpServer()).post('/api/scenarios').set('Content-Type', 'application/json');
    await post().send('{"name":').expect(400);
    await post().send(JSON.stringify({ name: 'x'.repeat(2_000_000) })).expect(413);
  });
});
