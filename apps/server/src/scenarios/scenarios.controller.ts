import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { JwtAuthGuard, OptionalJwtGuard } from '../auth/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { ScenariosService } from './scenarios.service.js';

@Controller('scenarios')
export class ScenariosController {
  constructor(private readonly scenarios: ScenariosService) {}

  /** All scenarios of all users: admin only. */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  list() {
    return this.scenarios.list();
  }

  /** The logged-in user's scenarios. Declared before ':id' so "mine" is not read as an id. */
  @Get('mine')
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: AuthUser) {
    return this.scenarios.mine(user.id);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.scenarios.get(id);
  }

  @Get(':id/runs')
  runs(@Param('id') id: string) {
    return this.scenarios.runs(id);
  }

  /** Guests can save too; a logged-in user becomes the owner. */
  @Post()
  @UseGuards(OptionalJwtGuard)
  create(@Body() body: unknown, @CurrentUser() user?: AuthUser) {
    return this.scenarios.create(body, user?.id ?? null);
  }

  @Post(':id/run')
  run(@Param('id') id: string, @Query('runs') runs?: string) {
    return this.scenarios.run(id, runs ? Number(runs) : 50);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(OptionalJwtGuard)
  remove(@Param('id') id: string, @CurrentUser() user?: AuthUser) {
    return this.scenarios.remove(id, user);
  }
}
