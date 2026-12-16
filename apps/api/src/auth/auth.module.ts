import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.ts';
import { OidcService } from './oidc.service.ts';
import { SessionsService } from './sessions.service.ts';
import { UsersService } from './users.service.ts';

@Module({
  controllers: [AuthController],
  providers: [OidcService, SessionsService, UsersService],
  exports: [SessionsService],
})
export class AuthModule {}
