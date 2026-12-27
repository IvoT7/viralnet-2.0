import { randomInt } from 'node:crypto';

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** A free 5-letter room code, without I and O (easy to confuse with 1 and 0). */
export function newCode(taken: (code: string) => boolean): string {
  let code = '';
  do code = Array.from({ length: 5 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
  while (taken(code));
  return code;
}
