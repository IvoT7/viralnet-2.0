import { BadRequestException, type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';

/** True when any text inside the JSON value (also a key) has a zero character. Without recursion, so deep JSON can't break it. */
export function hasZeroCharacter(json: unknown): boolean {
  const open: unknown[] = [json];
  while (open.length > 0) {
    const next = open.pop();
    if (typeof next === 'string') {
      if (next.includes('\u0000')) return true;
    } else if (next && typeof next === 'object') {
      for (const [key, inner] of Object.entries(next)) open.push(key, inner);
    }
  }
  return false;
}

/**
 * PostgreSQL can't store the zero character (it answers with an error), so no HTTP request may contain one.
 * Global guards also run for socket messages; those never save the text they get, so they pass.
 */
@Injectable()
export class ZeroCharacterGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const { body, params, query } = context.switchToHttp().getRequest<Request>();
    if ([body, params, query].some(hasZeroCharacter)) throw new BadRequestException('Text must not contain the zero character');
    return true;
  }
}
