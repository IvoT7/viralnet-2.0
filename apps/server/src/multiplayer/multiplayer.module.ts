import { Module } from '@nestjs/common';
import { GAME_RECORD_STORE, type GameRecordStore } from './game-record.store.js';
import { gameRecordStoreProvider } from './game-record-store.provider.js';
import { RoomManager } from './rooms.js';
import { VersusGateway } from './versus.gateway.js';

/** Milliseconds per game day: VERSUS_DAY_MS (tests use a few ms), 700 by default (a game lasts about two minutes). */
export function versusDayMs(env: NodeJS.ProcessEnv = process.env): number {
  const ms = Number(env['VERSUS_DAY_MS']);
  return Number.isFinite(ms) && ms >= 1 ? ms : 700;
}

/** M4 Multiplayer, Virus vs Ministry (Konstantin, FR-11–13). */
@Module({
  providers: [
    gameRecordStoreProvider,
    { provide: RoomManager, inject: [GAME_RECORD_STORE], useFactory: (store: GameRecordStore) => new RoomManager(store, versusDayMs()) },
    VersusGateway,
  ],
})
export class MultiplayerModule {}
