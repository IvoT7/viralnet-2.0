import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { dailyChallenge, dailyDate } from '@viralnet/engine';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

const game = {
  pathogenId: 'influenza',
  originCityId: 'skopje',
  difficulty: 'easy',
  seed: 99,
  moves: [
    { day: 0, policyId: 'masks' },
    { day: 10, policyId: 'testing' },
  ],
};

describe('Leaderboard (e2e, FR-10)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const register = async (email: string, displayName: string) =>
    (
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({ email, password: 'password123', displayName })
        .expect(201)
    ).body.token as string;

  it('needs a login to submit, but anyone can read the list', async () => {
    await request(app.getHttpServer()).post('/api/leaderboard').send(game).expect(401);
    await request(app.getHttpServer())
      .get('/api/leaderboard?difficulty=easy')
      .expect(200)
      .expect((res) => expect(res.body).toEqual([]));
  });

  it('scores a submitted game on the server and lists the best game per player', async () => {
    const ana = await register('ana@leaderboard.test', 'Ана');
    const boris = await register('boris@leaderboard.test', 'Борис');

    const submitted = await request(app.getHttpServer())
      .post('/api/leaderboard')
      .set('Authorization', `Bearer ${ana}`)
      .send({ ...game, score: 1000 })
      .expect(201);
    expect(submitted.body).toMatchObject({ rank: 1, best: true });
    expect(submitted.body.entry.displayName).toBe('Ана');
    expect(submitted.body.entry.score).toBeLessThan(1000);

    await request(app.getHttpServer())
      .post('/api/leaderboard')
      .set('Authorization', `Bearer ${boris}`)
      .send({ ...game, moves: [] })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/leaderboard')
      .set('Authorization', `Bearer ${ana}`)
      .send(game)
      .expect(201);

    const mine = await request(app.getHttpServer()).get('/api/leaderboard/mine').set('Authorization', `Bearer ${ana}`).expect(200);
    expect(mine.body).toHaveLength(2);
    expect(mine.body.every((e: { displayName: string }) => e.displayName === 'Ана')).toBe(true);
    await request(app.getHttpServer()).get('/api/leaderboard/mine').expect(401);

    const list = await request(app.getHttpServer()).get('/api/leaderboard?difficulty=easy').expect(200);
    expect(list.body).toHaveLength(2);
    expect(list.body.map((e: { displayName: string }) => e.displayName).sort()).toEqual(['Ана', 'Борис']);
    expect(list.body[0].score).toBeGreaterThanOrEqual(list.body[1].score);
    expect(list.body[0]).not.toHaveProperty('moves');
  });

  it('awards achievements from the games, and says which ones are new', async () => {
    const dana = await register('dana@leaderboard.test', 'Дана');
    const before = await request(app.getHttpServer()).get('/api/achievements/mine').set('Authorization', `Bearer ${dana}`).expect(200);
    expect(before.body.every((a: { earned: boolean }) => !a.earned)).toBe(true);

    await request(app.getHttpServer()).post('/api/leaderboard').set('Authorization', `Bearer ${dana}`).send(game).expect(201);
    const after = await request(app.getHttpServer()).get('/api/achievements/mine').set('Authorization', `Bearer ${dana}`).expect(200);
    expect(after.body.find((a: { id: string }) => a.id === 'first_game')).toMatchObject({ earned: true, isNew: true });

    const again = await request(app.getHttpServer()).get('/api/achievements/mine').set('Authorization', `Bearer ${dana}`).expect(200);
    expect(again.body.find((a: { id: string }) => a.id === 'first_game')).toMatchObject({ earned: true, isNew: false });
    await request(app.getHttpServer()).get('/api/achievements/mine').expect(401);
  });

  it('has a list for the daily challenge that anyone can read', async () => {
    const { date, ...today } = dailyChallenge(dailyDate(new Date()));
    const elena = await register('elena@leaderboard.test', 'Елена');
    const submitted = await request(app.getHttpServer())
      .post('/api/leaderboard')
      .set('Authorization', `Bearer ${elena}`)
      .send({ ...today, moves: [] })
      .expect(201);
    expect(submitted.body.daily).toEqual({ date, rank: 1 });
    const list = await request(app.getHttpServer()).get(`/api/leaderboard/daily?date=${date}`).expect(200);
    expect(list.body.map((e: { displayName: string }) => e.displayName)).toEqual(['Елена']);
    await request(app.getHttpServer()).get('/api/leaderboard/daily?date=tomorrow').expect(400);
  });

  it('lets anyone watch a game, but keeps the games of today\'s challenge closed', async () => {
    const filip = await register('filip@leaderboard.test', 'Филип');
    const send = async (body: object) =>
      (await request(app.getHttpServer()).post('/api/leaderboard').set('Authorization', `Bearer ${filip}`).send(body).expect(201)).body
        .entry.id as string;
    const id = await send(game);
    const watched = await request(app.getHttpServer()).get(`/api/leaderboard/${id}`).expect(200);
    expect(watched.body).toMatchObject({ id, displayName: 'Филип', seed: 99, moves: game.moves });
    await request(app.getHttpServer()).get('/api/leaderboard/nothing').expect(404);

    const { date: _date, ...today } = dailyChallenge(dailyDate(new Date()));
    const dailyId = await send({ ...today, moves: [] });
    await request(app.getHttpServer()).get(`/api/leaderboard/${dailyId}`).expect(403);
    await request(app.getHttpServer()).get(`/api/leaderboard/${dailyId}`).set('Authorization', `Bearer ${filip}`).expect(200);
  });

  it('rejects games that could not have been played', async () => {
    const vesna = await register('vesna@leaderboard.test', 'Весна');
    const res = await request(app.getHttpServer())
      .post('/api/leaderboard')
      .set('Authorization', `Bearer ${vesna}`)
      .send({ ...game, moves: [{ day: 2, policyId: 'vaccination' }] })
      .expect(400);
    expect(res.body.message).toContain('not available yet');
    await request(app.getHttpServer()).get('/api/leaderboard?difficulty=extreme').expect(400);
  });
});
