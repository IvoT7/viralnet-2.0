import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { GAME_RECORD_STORE, type GameRecordStore } from './game-record.store.js';
import { type PlayedGameView, viewFor } from './played-games.js';

/** GET /api/multiplayer/mine (logged in): your finished multiplayer games, newest first. */
@Controller('multiplayer')
export class MultiplayerController {
  constructor(@Inject(GAME_RECORD_STORE) private readonly store: GameRecordStore) {}

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  async mine(@CurrentUser() user: AuthUser): Promise<PlayedGameView[]> {
    const games = await this.store.listByUser(user.id);
    return games.flatMap((g) => viewFor(user.id, g) ?? []);
  }
}
