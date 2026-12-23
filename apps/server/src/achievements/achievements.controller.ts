import { Controller, Get, UseGuards } from '@nestjs/common';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AchievementsService } from './achievements.service.js';

/** GET /api/achievements/mine (logged in): every achievement, whether you have it, and which are new. */
@Controller('achievements')
export class AchievementsController {
  constructor(private readonly achievements: AchievementsService) {}

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: AuthUser) {
    return this.achievements.mine(user.id);
  }
}
