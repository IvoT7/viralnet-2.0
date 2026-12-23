import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { ActivityService } from './activity.service.js';
import { PathogensAdminService } from './pathogens-admin.service.js';
import { RegionsAdminService } from './regions-admin.service.js';

/**
 * M6 Administration (Konstantin), admins only.
 * GET /api/admin/activity: the activity overview (FR-18).
 * GET/POST /api/admin/pathogens, PATCH/DELETE /api/admin/pathogens/:id (FR-16; presets are read-only).
 * GET/POST /api/admin/regions, PATCH/DELETE /api/admin/regions/:id (FR-16; the engine's cities are read-only).
 */
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminController {
  constructor(
    private readonly activity: ActivityService,
    private readonly pathogens: PathogensAdminService,
    private readonly regions: RegionsAdminService,
  ) {}

  @Get('activity')
  overview() {
    return this.activity.overview();
  }

  @Get('pathogens')
  listPathogens() {
    return this.pathogens.list();
  }

  @Post('pathogens')
  createPathogen(@Body() body: unknown) {
    return this.pathogens.create(body);
  }

  @Patch('pathogens/:id')
  updatePathogen(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.pathogens.update(id, body);
  }

  @Delete('pathogens/:id')
  @HttpCode(204)
  removePathogen(@Param('id', ParseIntPipe) id: number) {
    return this.pathogens.remove(id);
  }

  @Get('regions')
  listRegions() {
    return this.regions.list();
  }

  @Post('regions')
  createRegion(@Body() body: unknown) {
    return this.regions.create(body);
  }

  @Patch('regions/:id')
  updateRegion(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.regions.update(id, body);
  }

  @Delete('regions/:id')
  @HttpCode(204)
  removeRegion(@Param('id', ParseIntPipe) id: number) {
    return this.regions.remove(id);
  }
}
