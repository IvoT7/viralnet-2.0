import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { JwtAuthGuard, OptionalJwtGuard } from '../auth/jwt-auth.guard.js';
import { LeaderboardService } from './leaderboard.service.js';

/**
 * GET /api/leaderboard?difficulty=normal&limit=20 (public): each player's best game.
 * GET /api/leaderboard/daily?date=2026-12-27 (public): the daily challenge of that day, today by default.
 * GET /api/leaderboard/mine (logged in): all of your own games, newest first.
 * GET /api/leaderboard/:id (public): one game with its moves, to watch it.
 * POST /api/leaderboard (logged in): { pathogenId, originCityId, difficulty, seed, moves }.
 * The server replays the game and saves its own score.
 */
@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly leaderboard: LeaderboardService) {}

  @Get()
  top(@Query('difficulty') difficulty?: string, @Query('limit') limit?: string) {
    return this.leaderboard.top(difficulty, limit);
  }

  @Get('daily')
  daily(@Query('date') date?: string) {
    return this.leaderboard.daily(date);
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: AuthUser) {
    return this.leaderboard.mine(user.id);
  }

  // After 'daily' and 'mine', or it would catch those too.
  @Get(':id')
  @UseGuards(OptionalJwtGuard)
  replay(@Param('id') id: string, @CurrentUser() user?: AuthUser) {
    return this.leaderboard.replay(id, user?.id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  submit(@Body() body: unknown, @CurrentUser() user: AuthUser) {
    return this.leaderboard.submit(body, user.id);
  }
}
