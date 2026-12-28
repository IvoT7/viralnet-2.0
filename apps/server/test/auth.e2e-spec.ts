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

  // Login and register are rate limited (10 a minute), so the admin tests share these two accounts.
  let adminCache: Promise<string> | undefined;
  let plainCache: Promise<{ token: string; id: string }> | undefined;
  const adminToken = () =>
    (adminCache ??= request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@viralnet.test', password: 'password123' })
      .expect(200)
      .then((res) => res.body.token as string));
  const plainUser = () =>
    (plainCache ??= register('plain@viralnet.test', 'Plain')
      .expect(201)
      .then((res) => ({ token: res.body.token as string, id: res.body.user.id as string })));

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

  it('lets an admin change roles, and a changed role counts at once (FR-17)', async () => {
    const adminTokenValue = await adminToken();
    const me = await request(app.getHttpServer()).get('/api/auth/me').set('Authorization', `Bearer ${adminTokenValue}`).expect(200);
    const admin = { token: adminTokenValue, user: { id: me.body.id as string } };
    const plain = await plainUser();
    const user = { token: plain.token, user: { id: plain.id } };
    const setRole = (token: string, id: string, role: unknown) =>
      request(app.getHttpServer()).patch(`/api/users/${id}/role`).set('Authorization', `Bearer ${token}`).send({ role });

    await setRole(user.token, user.user.id, 'admin').expect(403);
    await setRole(admin.token, user.user.id, 'king').expect(400);
    await setRole(admin.token, admin.user.id, 'user').expect(400);
    await setRole(admin.token, '00000000-0000-0000-0000-000000000000', 'admin').expect(404);

    const promoted = await setRole(admin.token, user.user.id, 'admin').expect(200);
    expect(promoted.body.role).toBe('admin');
    expect(JSON.stringify(promoted.body)).not.toContain('passwordHash');
    // The token still says "user", but the server checks the current role.
    await request(app.getHttpServer()).get('/api/users').set('Authorization', `Bearer ${user.token}`).expect(200);

    await setRole(admin.token, user.user.id, 'user').expect(200);
    await request(app.getHttpServer()).get('/api/users').set('Authorization', `Bearer ${user.token}`).expect(403);
  });

  it('shows the activity overview to admins only (FR-18)', async () => {
    const admin = await adminToken();
    const user = (await plainUser()).token;
    await request(app.getHttpServer()).get('/api/admin/activity').expect(401);
    await request(app.getHttpServer()).get('/api/admin/activity').set('Authorization', `Bearer ${user}`).expect(403);
    const res = await request(app.getHttpServer())
      .get('/api/admin/activity')
      .set('Authorization', `Bearer ${admin}`)
      .expect(200);
    expect(res.body.users.total).toBeGreaterThanOrEqual(2);
    expect(res.body.users.admins).toBeGreaterThanOrEqual(1);
    expect(typeof res.body.scenarios.total).toBe('number');
    expect(res.body).toHaveProperty('games.lastWeek');
    expect(res.body).toHaveProperty('achievements.total');
    expect(res.body.days).toHaveLength(30);
    expect(res.body.days[29].users).toBeGreaterThanOrEqual(2);
  });

  it('lets admins add, change and delete diseases, but not the presets (FR-16)', async () => {
    const admin = await adminToken();
    const user = (await plainUser()).token;
    const api = (token: string) => ({
      get: () => request(app.getHttpServer()).get('/api/admin/pathogens').set('Authorization', `Bearer ${token}`),
      post: (body: object) => request(app.getHttpServer()).post('/api/admin/pathogens').set('Authorization', `Bearer ${token}`).send(body),
      patch: (id: number, body: object) =>
        request(app.getHttpServer()).patch(`/api/admin/pathogens/${id}`).set('Authorization', `Bearer ${token}`).send(body),
      delete: (id: number | string) => request(app.getHttpServer()).delete(`/api/admin/pathogens/${id}`).set('Authorization', `Bearer ${token}`),
    });

    await api(user).get().expect(403);
    const list = await api(admin).get().expect(200);
    const covid = list.body.find((p: { slug: string }) => p.slug === 'covid19');
    expect(covid.preset).toBe(true);

    const disease = { name: 'Test plague', beta: 0.4, incubationDays: 5, infectiousDays: 10, mortalityRate: 0.03 };
    await api(user).post(disease).expect(403);
    const added = await api(admin).post(disease).expect(201);
    await api(admin).post(disease).expect(409);

    // Everybody can play with it: it is in the public list, with R₀ = β × infectious days.
    const url = `/api/pathogens/${added.body.slug}`;
    const playable = await request(app.getHttpServer()).get(url).expect(200);
    expect(playable.body).toMatchObject({ name: { mk: 'Test plague', en: 'Test plague' }, r0: 4, infectiousDays: 10, ifr: 0.03 });
    await api(admin).post({ ...disease, name: 'Bad', beta: -1 }).expect(400);
    await api(admin).patch(added.body.id, { ...disease, mortalityRate: 0.2 }).expect(200);
    await api(admin).patch(covid.id, disease).expect(400);
    await api(admin).delete(covid.id).expect(400);
    await api(admin).delete('abc').expect(400);
    await api(admin).delete(added.body.id).expect(204);
    await api(admin).delete(added.body.id).expect(404);
    await request(app.getHttpServer()).get(url).expect(404);
  });

  it('lets admins add, change and delete regions, but not the engine cities (FR-16)', async () => {
    const admin = await adminToken();
    const user = (await plainUser()).token;
    const call = (method: 'get' | 'post' | 'patch' | 'delete', path: string, token: string) =>
      request(app.getHttpServer())[method](`/api/admin/regions${path}`).set('Authorization', `Bearer ${token}`);

    await call('get', '', user).expect(403);
    const list = await call('get', '', admin).expect(200);
    const skopje = list.body.find((r: { slug: string | null }) => r.slug === 'skopje');
    expect(skopje.name).toBe('Skopje');

    const town = { name: 'Krushevo', population: 5300, hospitalBeds: 6 };
    const added = await call('post', '', admin).send(town).expect(201);
    expect(added.body.slug).toBeNull();
    await call('post', '', admin).send(town).expect(409);
    await call('post', '', admin).send({ ...town, name: 'Tiny', population: 3 }).expect(400);
    await call('patch', `/${added.body.id}`, admin).send({ ...town, hospitalBeds: 9 }).expect(200);
    await call('patch', `/${skopje.id}`, admin).send(town).expect(400);
    await call('delete', `/${skopje.id}`, admin).expect(400);
    await call('delete', `/${added.body.id}`, admin).expect(204);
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
