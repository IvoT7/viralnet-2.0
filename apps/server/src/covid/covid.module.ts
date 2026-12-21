import { Module } from '@nestjs/common';
import { covidStoreProvider } from './covid-store.provider.js';
import { CovidController } from './covid.controller.js';
import { CovidService } from './covid.service.js';

/** M5 real data (Ivo): COVID-19 numbers for North Macedonia, β estimate. */
@Module({
  controllers: [CovidController],
  providers: [CovidService, covidStoreProvider],
})
export class CovidModule {}
