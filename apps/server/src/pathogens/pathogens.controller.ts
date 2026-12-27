import { Controller, Get, Inject, NotFoundException, Param } from '@nestjs/common';
import type { Pathogen } from '@viralnet/engine';
import { PATHOGEN_STORE, type PathogenStore, playablePathogens } from '../admin/pathogen.store.js';

/** The diseases the games offer: the engine presets first, then the ones admins added (FR-16). */
@Controller('pathogens')
export class PathogensController {
  constructor(@Inject(PATHOGEN_STORE) private readonly store: PathogenStore) {}

  @Get()
  list(): Promise<Pathogen[]> {
    return playablePathogens(this.store);
  }

  @Get(':id')
  async get(@Param('id') id: string): Promise<Pathogen> {
    const pathogen = (await playablePathogens(this.store)).find((p) => p.id === id);
    if (!pathogen) throw new NotFoundException(`Unknown pathogen "${id}"`);
    return pathogen;
  }
}
