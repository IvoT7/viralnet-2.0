import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { ActivityService } from './activity.service.js';

/** M6 Administration (Konstantin), admins only. GET /api/admin/activity: the activity overview (FR-18). */
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminController {
  constructor(private readonly activity: ActivityService) {}

  @Get('activity')
  overview() {
    return this.activity.overview();
  }
}
