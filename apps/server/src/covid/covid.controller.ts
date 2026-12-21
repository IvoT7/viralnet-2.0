import { Controller, Get, Header, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { type CovidEstimate, type CovidSeries, CovidService, type ImportResult } from './covid.service.js';

/** Real COVID-19 data (module M5). Reading is public; importing is for admins. */
@Controller('covid')
export class CovidController {
  constructor(private readonly covid: CovidService) {}

  @Get()
  countries() {
    return this.covid.countries();
  }

  /** Weekly cases and deaths. The data no longer changes, so browsers may keep it for an hour. */
  @Get(':country')
  @Header('Cache-Control', 'public, max-age=3600')
  series(@Param('country') country: string): Promise<CovidSeries> {
    return this.covid.series(country);
  }

  /** β and R0 from the growth of weekly cases: ?from=2020-09-27&to=2020-11-08 */
  @Get(':country/estimate')
  estimate(@Param('country') country: string, @Query() query: Record<string, string | undefined>): Promise<CovidEstimate> {
    return this.covid.estimate(country, query);
  }

  /** Imports the bundled CSV file again (replaces the country's rows). */
  @Post(':country/import')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  import(@Param('country') country: string): Promise<ImportResult> {
    return this.covid.importSnapshot(country);
  }
}
