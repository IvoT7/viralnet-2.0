import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { userStoreProvider } from '../users/user-store.provider.js';
import { UsersController } from '../users/users.controller.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard, OptionalJwtGuard } from './jwt-auth.guard.js';
import { jwtSecret } from './jwt-secret.js';
import { RolesGuard } from './roles.guard.js';

/** M1 Auth: accounts, JWT login, guards. Global so every feature module can use the guards. */
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => ({ secret: jwtSecret(), signOptions: { expiresIn: '7d' } }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }]),
  ],
  controllers: [AuthController, UsersController],
  providers: [AuthService, userStoreProvider, JwtAuthGuard, OptionalJwtGuard, RolesGuard],
  exports: [JwtModule, JwtAuthGuard, OptionalJwtGuard, RolesGuard],
})
export class AuthModule {}
