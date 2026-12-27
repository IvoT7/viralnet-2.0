import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CITIES, countVotes, type PolicyId } from '@viralnet/engine';
import { I18n } from '../../core/i18n/i18n';
import { AudiencePhone, emptiestCity } from './audience-phone';
import { AudienceService, type AudienceState, type JoinAnswer, type LookAnswer } from './audience.service';

const lobby: AudienceState = {
  code: 'ABCDE',
  status: 'lobby',
  setup: { pathogenId: 'covid19', originCityId: 'skopje', difficulty: 'normal' },
  mayors: 1,
  cityMayors: { ohrid: 1 },
  votes: countVotes([]),
  nextCount: null,
  game: null,
  news: [],
  result: null,
};

class FakeRoom {
  readonly enabled = true;
  readonly connected = signal(true);
  readonly closed = signal(false);
  readonly state = signal<AudienceState | null>(null);
  stored: string | null = null;
  lookAnswer: LookAnswer = { ok: true, status: 'lobby', cityMayors: {} };
  voteAnswer: { ok: true } | { ok: false; error: string } = { ok: true };
  readonly joins: unknown[][] = [];
  readonly votes: (readonly PolicyId[])[] = [];
  storedMayor = () => this.stored;
  look = async () => this.lookAnswer;
  join = async (code: string, cityId: string | null, mayorId: string | null): Promise<JoinAnswer> => {
    this.joins.push([code, cityId, mayorId]);
    this.state.set(lobby);
    return { ok: true, code, mayorId: 'm1', cityId: cityId ?? 'ohrid', ballot: mayorId ? ['testing'] : null };
  };
  vote = async (policies: readonly PolicyId[]) => (this.votes.push(policies), this.voteAnswer);
}

async function open(change: (room: FakeRoom) => void = () => undefined) {
  const room = new FakeRoom();
  change(room);
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.overrideComponent(AudiencePhone, { set: { providers: [{ provide: AudienceService, useValue: room }] } });
  TestBed.inject(I18n).set('en');
  const fixture = TestBed.createComponent(AudiencePhone);
  fixture.componentRef.setInput('code', 'abcde');
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const click = async (text: string) => {
    [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!.click();
    await fixture.whenStable();
  };
  const pressed = () => [...el.querySelectorAll('.vote[aria-pressed="true"] .name')].map((n) => n.textContent);
  return { room, el, click, pressed };
}

describe('AudiencePhone', () => {
  it('joins with the chosen city and sends the whole ballot on every tap', async () => {
    const { room, el, click, pressed } = await open();
    await click('Join');
    expect(room.joins[0][0]).toBe('ABCDE');
    expect(CITIES.some((c) => c.id === room.joins[0][1])).toBe(true);
    expect(el.textContent).toContain('The game starts soon');

    await click('Face masks');
    await click('Lockdown');
    await click('Face masks');
    expect(room.votes).toEqual([['masks'], ['masks', 'lockdown'], ['lockdown']]);
    expect(pressed()).toEqual(['Lockdown']);
  });

  it('comes back as the same mayor after a reload', async () => {
    const { room, el, pressed } = await open((r) => (r.stored = 'm1'));
    expect(room.joins).toEqual([['ABCDE', null, 'm1']]);
    expect(el.querySelector('h1')?.textContent).toBe('Ohrid');
    expect(pressed()).toEqual(['Testing & tracing']);
  });

  it('takes a vote back when the server refuses it', async () => {
    const { room, click, pressed } = await open();
    await click('Join');
    room.voteAnswer = { ok: false, error: 'too_many' };
    await click('Face masks');
    expect(pressed()).toEqual([]);
  });

  it('lets you support none of the measures', async () => {
    const { room, el, click } = await open();
    await click('Join');
    await click('I support none of them');
    expect(room.votes).toEqual([[]]);
    expect(el.textContent).toContain('Your vote is saved');
  });

  it('says when there is no such game', async () => {
    const { el } = await open((r) => (r.lookAnswer = { ok: false, error: 'not_found' }));
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('There is no game with that code');
  });
});

describe('emptiestCity', () => {
  it('suggests a city that has the fewest mayors', () => {
    const all = Object.fromEntries(CITIES.map((c) => [c.id, 2]));
    expect(emptiestCity({ ...all, debar: 1 })).toBe('debar');
    expect(emptiestCity({}, () => 0)).toBe(CITIES[0].id);
    expect(emptiestCity({}, () => 0.999)).toBe(CITIES[CITIES.length - 1].id);
  });
});
