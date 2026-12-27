import { Body, Controller, Delete, Get, HttpCode, Patch, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { type AuthUser, CurrentUser } from './auth-user.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

/**
 * POST /api/auth/register, POST /api/auth/login → { token, user }; GET /api/auth/me.
 * Logout is done by the browser forgetting the token (JWTs are stateless).
 * PATCH and DELETE /api/auth/me and POST /api/auth/password are the account settings.
 * Everything that checks a password is rate limited: 10 tries per minute per IP.
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  register(@Body() body: unknown) {
    return this.auth.register(body);
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body() body: unknown) {
    return this.auth.login(body);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  rename(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.auth.rename(user.id, body);
  }

  @Post('password')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard, JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  changePassword(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.auth.changePassword(user.id, body);
  }

  @Delete('me')
  @HttpCode(204)
  @UseGuards(ThrottlerGuard, JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  deleteAccount(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.auth.deleteAccount(user.id, body);
  }
}
