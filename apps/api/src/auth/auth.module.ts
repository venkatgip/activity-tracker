import { Module } from '@nestjs/common';
import { AccessService } from './access.service.js';
import { AuthController } from './auth.controller.js';
import { GoogleService } from './google.service.js';
import { SessionService } from './session.service.js';

// SessionGuard and RolesGuard are registered globally in AppModule (APP_GUARD).
@Module({
  controllers: [AuthController],
  providers: [AccessService, GoogleService, SessionService],
  exports: [SessionService],
})
export class AuthModule {}
