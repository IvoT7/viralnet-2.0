import { Module } from '@nestjs/common';
import { PathogensModule } from '../pathogens/pathogens.module.js';
import { AudienceGateway } from './audience.gateway.js';
import { AudienceManager } from './audience.js';
import { GAME_RECORD_STORE, type GameRecordStore } from './game-record.store.js';
import { gameRecordStoreProvider } from './game-record-store.provider.js';
import { MultiplayerController } from './multiplayer.controller.js';
import { RoomManager } from './rooms.js';
import { VersusGateway } from './versus.gateway.js';

function dayMs(value: string | undefined, fallback: number): number {
  const ms = Number(value);
  return Number.isFinite(ms) && ms >= 1 ? ms : fallback;
}

/** Milliseconds per game day: VERSUS_DAY_MS (tests use a few ms), 700 by default (a game lasts about two minutes). */
export function versusDayMs(env: NodeJS.ProcessEnv = process.env): number {
  return dayMs(env['VERSUS_DAY_MS'], 700);
}

/** AUDIENCE_DAY_MS, 1000 by default: 10 seconds between two counts of the votes, three minutes a game. */
export function audienceDayMs(env: NodeJS.ProcessEnv = process.env): number {
  return dayMs(env['AUDIENCE_DAY_MS'], 1000);
}

/** M4 Multiplayer: Virus vs Ministry (FR-11–13) and audience mode (Konstantin). */
@Module({
  // The hosts can also pick a disease an admin added.
  imports: [PathogensModule],
  controllers: [MultiplayerController],
  // Achievements and the admin overview read the games too.
  exports: [GAME_RECORD_STORE],
  providers: [
    gameRecordStoreProvider,
    { provide: RoomManager, inject: [GAME_RECORD_STORE], useFactory: (store: GameRecordStore) => new RoomManager(store, versusDayMs()) },
    VersusGateway,
    { provide: AudienceManager, inject: [GAME_RECORD_STORE], useFactory: (store: GameRecordStore) => new AudienceManager(store, audienceDayMs()) },
    AudienceGateway,
  ],
})
export class MultiplayerModule {}
