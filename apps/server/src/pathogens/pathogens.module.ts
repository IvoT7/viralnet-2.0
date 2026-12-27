import { Module } from '@nestjs/common';
import { pathogenStoreProvider } from '../admin/pathogen-store.provider.js';
import { PATHOGEN_STORE } from '../admin/pathogen.store.js';
import { PathogensController } from './pathogens.controller.js';

/** One pathogen store for the admin page, the public list and the multiplayer games. */
@Module({
  controllers: [PathogensController],
  providers: [pathogenStoreProvider],
  exports: [PATHOGEN_STORE],
})
export class PathogensModule {}
