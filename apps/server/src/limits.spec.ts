import { parsePathogen } from './admin/pathogens-admin.service.js';
import { parseRegion } from './admin/regions-admin.service.js';
import { parseRegister } from './auth/auth.service.js';
import { jwtSecret } from './auth/jwt-secret.js';
import { MAX_MOVES, parseSubmission } from './leaderboard/leaderboard.service.js';
import { MAX_INTERVENTIONS, parseCreateBody } from './scenarios/scenarios.service.js';

/**
 * Validation on the server (NFR-05): the first and the last value that is allowed, the ones next to
 * them that are not, and what the person is told. "< 8" written as "<= 8" fails here.
 */
type Limits = [field: string, allowed: unknown[], refused: unknown[], message: string | RegExp];

/** Replaces one value, also inside: with('config.days', 5). */
function change(body: object, path: string, value: unknown): object {
  const copy = structuredClone(body) as Record<string, any>;
  const keys = path.split('.');
  const last = keys.pop()!;
  keys.reduce((o, key) => o[key], copy)[last] = value;
  return copy;
}

const text = (length: number) => 'x'.repeat(length);
const NOT_TEXT = [undefined, null, 5, {}, ['ab']];
const NOT_A_NUMBER = [undefined, null, '5', NaN, Infinity, {}];
/** The Lab may send numbers as text, so there only real nonsense is refused. */
const NONSENSE = [undefined, 'many', NaN, Infinity, { valueOf: 5 }];

function check(name: string, parse: (body: unknown) => unknown, body: object, limits: Limits[]): void {
  describe(name, () => {
    it('takes the example, but not something that is not an object', () => {
      expect(() => parse(body)).not.toThrow();
      for (const wrong of [null, undefined, 'text', 5]) expect(() => parse(wrong)).toThrow();
    });

    it.each(limits)('%s', (field, allowed, refused, message) => {
      for (const value of allowed) expect(() => parse(change(body, field, value)), `${JSON.stringify(value)} is allowed`).not.toThrow();
      for (const value of refused) expect(() => parse(change(body, field, value)), `${JSON.stringify(value)} is refused`).toThrow(message);
    });
  });
}

describe('Limits of what the server accepts (NFR-05)', () => {
  check('a new account', parseRegister, { email: 'ana@viralnet.test', password: 'password', displayName: 'Ana' }, [
    ['email', [' ANA@viralnet.test ', `${text(241)}@viralnet.mk`], [`${text(243)}@viralnet.mk`, 'ana', 'ana@', 'a b@c.mk', ...NOT_TEXT], 'Enter a valid email address'],
    ['password', [text(8), text(72), 'ш'.repeat(36)], [text(7), '', ...NOT_TEXT], 'at least 8 characters'],
    // bcrypt ignores everything after 72 bytes, and a Cyrillic letter has two.
    ['password', [], [text(73), 'ш'.repeat(37)], 'too long (max 72 bytes)'],
    ['displayName', ['Аб', text(40), `  ${text(40)}  `], ['A', ' A ', '    ', text(41), ...NOT_TEXT], 'must be 2-40 characters'],
  ]);

  const disease = { name: 'Zombie flu', beta: 0.5, incubationDays: 5, infectiousDays: 7, mortalityRate: 0.01 };
  check('a disease of an admin (FR-16)', parsePathogen, disease, [
    ['name', ['ab', text(60)], ['a', ' a ', text(61), ...NOT_TEXT], 'name must be 2 to 60 characters'],
    ['beta', [0.01, 10], [0.009, 10.01, ...NOT_A_NUMBER], 'beta must be a number from 0.01 to 10'],
    ['incubationDays', [0.5, 60], [0.4, 60.1, ...NOT_A_NUMBER], 'incubationDays must be a number from 0.5 to 60'],
    ['infectiousDays', [1, 60], [0.9, 60.1, ...NOT_A_NUMBER], 'infectiousDays must be a number from 1 to 60'],
    ['mortalityRate', [0, 1], [-0.01, 1.01, ...NOT_A_NUMBER], 'mortalityRate must be a number from 0 to 1'],
  ]);

  check('a region of an admin (FR-16)', parseRegion, { name: 'Krushevo', population: 8385, hospitalBeds: 10 }, [
    ['name', ['ab', text(60)], ['a', ' a ', text(61), ...NOT_TEXT], 'name must be 2 to 60 characters'],
    ['population', [100, 5_000_000], [99, 5_000_001, 100.5, ...NOT_A_NUMBER], 'population must be a whole number from 100 to 5000000'],
    ['hospitalBeds', [0, 100_000], [-1, 100_001, 0.5, ...NOT_A_NUMBER], 'hospitalBeds must be a whole number from 0 to 100000'],
  ]);

  const game = { pathogenId: 'covid19', originCityId: 'ohrid', difficulty: 'easy', seed: 1, moves: [{ day: 3, policyId: 'masks' }] };
  const moves = (count: number) => Array.from({ length: count }, () => ({ day: 1, policyId: 'masks' }));
  check('a game for the leaderboard (FR-10)', parseSubmission, game, [
    ['pathogenId', ['ebola'], ['zombie', ...NOT_TEXT], 'Unknown disease'],
    ['originCityId', ['skopje'], ['paris', ...NOT_TEXT], 'Unknown starting city'],
    ['difficulty', ['normal', 'hard'], ['constructor', ...NOT_TEXT], 'difficulty must be easy, normal or hard'],
    ['seed', [0, 2 ** 31 - 1], [-1, 2 ** 31, 0.5, ...NOT_A_NUMBER], 'seed must be a whole number from 0 to 2147483647'],
    ['moves', [[], moves(MAX_MOVES)], [moves(MAX_MOVES + 1)], `at most ${MAX_MOVES} moves`],
    ['moves', [], NOT_TEXT.filter((x) => !Array.isArray(x)), 'moves must be a list'],
    ['moves.0.day', [0, 180], [-1, 181, 0.5, ...NOT_A_NUMBER], 'Move 1: day must be a whole number from 0 to 180'],
    ['moves.0.policyId', ['schools'], ['teleport', ...NOT_TEXT], 'Move 1: unknown measure'],
    ['moves.0', [], [null, 'masks'], 'Move 1: day'],
  ]);

  const masks = { type: 'masks', startDay: 5, endDay: 20 };
  const scenario = {
    name: 'Mine',
    pathogen: 'covid19',
    config: {
      population: 1000,
      initialInfected: 10,
      initialImmune: 0,
      days: 100,
      seed: 7,
      disease: { r0: 2, incubationDays: 5, infectiousDays: 7, ifr: 0.01 },
      interventions: [masks],
    },
  };
  check('a scenario from the Lab (FR-03, FR-04, FR-07)', parseCreateBody, scenario, [
    ['name', ['a', text(80), ` ${text(80)} `], ['', '  ', text(81), ...NOT_TEXT], '"name" must be 1-80 characters'],
    ['pathogen', [undefined, null, 'ebola'], ['zombie', 5, {}], /"pathogen" must be one of covid19, .*ebola/],
    ['config.population', [20, '20'], NONSENSE, '"config.population" must be a number'],
    ['config.population', [10], [9, 0, -5], 'population must be at least 10'],
    ['config.initialInfected', [1, 1000], [0, 1001], 'initialInfected must be between 1 and population'],
    ['config.initialInfected', [], NONSENSE, '"config.initialInfected" must be a number'],
    ['config.initialImmune', [undefined, 0, 990], [-1, 991], 'initialImmune must'],
    ['config.days', [1, 2000], [0, 2001], 'days must be between 1 and 2000'],
    ['config.days', [], NONSENSE, '"config.days" must be a number'],
    ['config.seed', [undefined, 0], ['lucky', NaN, {}], '"config.seed" must be a number'],
    ['config.disease.r0', [0, 18], [-0.1, ...NONSENSE], 'r0'],
    ['config.disease.incubationDays', [0.1], [0, -1], 'periods must be > 0'],
    ['config.disease.incubationDays', [], NONSENSE, '"config.disease.incubationDays" must be a number'],
    ['config.disease.infectiousDays', [0.1], [0, -1], 'periods must be > 0'],
    ['config.disease.infectiousDays', [], NONSENSE, '"config.disease.infectiousDays" must be a number'],
    ['config.disease.ifr', [0, 1], [-0.01, 1.01, ...NONSENSE], 'ifr'],
    ['config.interventions', [[], Array(MAX_INTERVENTIONS).fill(masks)], [Array(MAX_INTERVENTIONS + 1).fill(masks)], `at most ${MAX_INTERVENTIONS} measures`],
    ['config.interventions.0.type', ['lockdown', 'vaccination'], ['magic', undefined], /interventions\[0\].type must be one of masks, /],
    ['config.interventions.0.endDay', [5], [4], 'config.interventions[0] ends before it starts'],
    ['config.interventions.0.endDay', [], NONSENSE, '"config.interventions[0].endDay" must be a number'],
    ['config.interventions.0.startDay', [20], NONSENSE, '"config.interventions[0].startDay" must be a number'],
  ]);

  it('saves what was sent, without the spaces around the texts', () => {
    expect(parseRegister({ email: ' Ana@Viralnet.TEST ', password: ' pass word ', displayName: ' Ana ' })).toEqual({
      email: 'ana@viralnet.test',
      password: ' pass word ',
      displayName: 'Ana',
    });
    const { interventions, ...config } = scenario.config;
    expect(parseCreateBody({ ...scenario, name: ' Mine ' })).toEqual({
      name: 'Mine',
      pathogen: 'covid19',
      config: { ...config, interventions: [{ id: 'masks-0', ...interventions[0] }] },
    });
    expect(parsePathogen({ ...disease, name: ' Zombie flu ', slug: 'covid19' })).toEqual(disease);
  });

  it('does not start in production without a long secret for the logins', () => {
    const secret = (value: string | undefined, mode = 'production') => () => jwtSecret({ NODE_ENV: mode, JWT_SECRET: value });
    expect(secret(text(16))()).toBe(text(16));
    for (const bad of [undefined, '', text(15)]) expect(secret(bad)).toThrow('JWT_SECRET must be set (at least 16 characters)');
    expect(secret(undefined, 'test')()).toMatch(/dev-secret/);
  });
});
