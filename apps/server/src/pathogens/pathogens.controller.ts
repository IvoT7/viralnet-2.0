import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { PATHOGENS } from '@viralnet/engine';

/** Serves the same disease presets the browser uses — one shared engine package. */
@Controller('pathogens')
export class PathogensController {
  @Get()
  list() {
    return PATHOGENS;
  }

  @Get(':id')
  get(@Param('id') id: string) {
    const pathogen = PATHOGENS.find((p) => p.id === id);
    if (!pathogen) throw new NotFoundException(`Unknown pathogen "${id}"`);
    return pathogen;
  }
}
