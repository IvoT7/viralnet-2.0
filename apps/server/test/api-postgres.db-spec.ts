import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { getPathogen, replayGame, scoreGame } from '@viralnet/engine';
import fc from 'fast-check';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureHttp } from './../src/http-setup.js';

/** The whole API with a real PostgreSQL behind it, like on Render. The other API tests keep their data in memory. */
describe('API with PostgreSQL', () => {
  let app: NestExpressApplication;
  let token: string;
  const email = `api-${Date.now()}@viralnet.test`;
  const config = {
    population: 20_000,
    initialInfected: 5,
    days: 40,
    disease: { r0: 2, incubationDays: 4, infectiousDays: 6, ifr: 0.01 },
    interventions: [],
  };
  const api = () => request(app.getHttpServer());
  const asUser = (req: request.Test) => req.set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // Hundreds of requests from one address; the limits are tested in http.e2e-spec.ts.
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureHttp(app);
    await app.init();
    const res = await api().post('/api/auth/register').send({ email, password: 'password123', displayName: 'Ана' }).expect(201);
    token = res.body.token as string;
  });
  afterAll(async () => {
    await asUser(api().delete('/api/auth/me').send({ password: 'password123' }));
    await app.close();
  });

  it('runs on the database', async () => {
    const res = await api().get('/api/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', storage: 'postgres' });
  });

  it('keeps a scenario, its server run, a game and the achievements of one player', async () => {
    const saved = await asUser(api().post('/api/scenarios')).send({ name: 'Сценарио 🦠', pathogen: 'covid19', config }).expect(201);
    const run = await api().post(`/api/scenarios/${saved.body.shareCode}/run?runs=5`).expect(201);
    const runs = await api().get(`/api/scenarios/${saved.body.id}/runs`).expect(200);
    expect(runs.body).toHaveLength(1);
    expect(runs.body[0].results).toEqual(run.body.summary);
    const mine = await asUser(api().get('/api/scenarios/mine')).expect(200);
    expect(mine.body.map((s: { name: string }) => s.name)).toEqual(['Сценарио 🦠']);

    const setup = { pathogenId: 'influenza', originCityId: 'ohrid', difficulty: 'easy' as const, seed: 11 };
    const moves = [{ day: 0, policyId: 'masks' as const }];
    const played = replayGame({ ...setup, disease: getPathogen('influenza') }, moves);
    const submitted = await asUser(api().post('/api/leaderboard')).send({ ...setup, moves }).expect(201);
    expect(submitted.body.entry.score).toBe(played.ok && scoreGame(played.game).score);
    const achievements = await asUser(api().get('/api/achievements/mine')).expect(200);
    expect(achievements.body.find((a: { id: string }) => a.id === 'first_game').earned).toBe(true);
  });

  it('text from strangers never breaks the database', async () => {
    // A zero character is valid JSON, but PostgreSQL can't store it.
    const nasty = fc.oneof(
      fc.string({ unit: 'grapheme', maxLength: 60 }),
      fc.constantFrom('\u0000', 'a\u0000b', "'; DROP TABLE users; --", '%00', '\\u0000', '🦠'.repeat(20)),
    );
    await fc.assert(
      fc.asyncProperty(nasty, async (text) => {
        const saved = await api().post('/api/scenarios').send({ name: text, config });
        expect([201, 400], `name ${JSON.stringify(text)}`).toContain(saved.status);
        if (saved.status === 201) {
          expect(saved.body.name).toBe(text.trim());
          await api().delete(`/api/scenarios/${saved.body.id}`).expect(204);
        }
        const renamed = await asUser(api().patch('/api/auth/me')).send({ displayName: text });
        expect([200, 400], `displayName ${JSON.stringify(text)}`).toContain(renamed.status);
        const id = encodeURIComponent(text);
        if (id) {
          for (const path of ['scenarios', 'leaderboard', 'pathogens']) {
            const found = await api().get(`/api/${path}/${id}`);
            expect([200, 400, 404], `${path} ${JSON.stringify(text)}`).toContain(found.status);
          }
        }
      }),
      { numRuns: 60 },
    );
  });
});
