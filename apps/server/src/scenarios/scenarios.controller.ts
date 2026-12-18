import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ScenariosService } from './scenarios.service.js';

@Controller('scenarios')
export class ScenariosController {
  constructor(private readonly scenarios: ScenariosService) {}

  @Get()
  list() {
    return this.scenarios.list();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.scenarios.get(id);
  }

  @Post()
  create(@Body() body: unknown) {
    return this.scenarios.create(body);
  }

  @Get(':id/runs')
  runs(@Param('id') id: string) {
    return this.scenarios.runs(id);
  }

  @Post(':id/run')
  run(@Param('id') id: string, @Query('runs') runs?: string) {
    return this.scenarios.run(id, runs ? Number(runs) : 50);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.scenarios.remove(id);
  }
}
