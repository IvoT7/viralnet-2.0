import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { ActivityService } from './activity.service.js';
import { PathogensAdminService } from './pathogens-admin.service.js';

/**
 * M6 Administration (Konstantin), admins only.
 * GET /api/admin/activity: the activity overview (FR-18).
 * GET/POST /api/admin/pathogens, PATCH/DELETE /api/admin/pathogens/:id (FR-16; presets are read-only).
 */
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminController {
  constructor(
    private readonly activity: ActivityService,
    private readonly pathogens: PathogensAdminService,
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
}
