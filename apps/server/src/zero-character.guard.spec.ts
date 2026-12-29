import type { ExecutionContext } from '@nestjs/common';
import { hasZeroCharacter, ZeroCharacterGuard } from './zero-character.guard.js';

describe('ZeroCharacterGuard', () => {
  const context = (type: string, request: object) =>
    ({ getType: () => type, switchToHttp: () => ({ getRequest: () => request }) }) as unknown as ExecutionContext;
  const guard = new ZeroCharacterGuard();

  it('finds the character in texts, lists, objects and keys', () => {
    for (const bad of ['a\u0000', ['ok', '\u0000'], { a: { b: ['\u0000'] } }, { '\u0000': 1 }]) {
      expect(hasZeroCharacter(bad)).toBe(true);
    }
    for (const good of ['\\u0000', '', 0, null, undefined, { name: 'Ана', list: [1, true] }]) {
      expect(hasZeroCharacter(good)).toBe(false);
    }
  });

  it('refuses it in the body, the address and the query', () => {
    for (const part of ['body', 'params', 'query']) {
      expect(() => guard.canActivate(context('http', { [part]: { x: '\u0000' } }))).toThrow('zero character');
    }
    expect(guard.canActivate(context('http', { body: { x: 'ok' }, params: {}, query: {} }))).toBe(true);
  });

  it('leaves socket messages alone', () => {
    expect(guard.canActivate(context('ws', {}))).toBe(true);
  });

  it('survives JSON that is nested very deeply', () => {
    let deep: unknown = 'x';
    for (let i = 0; i < 50_000; i++) deep = [deep];
    expect(hasZeroCharacter(deep)).toBe(false);
  });
});
