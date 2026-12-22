import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { SessionGuard } from './session.guard';
import { NoSessionResolver, SessionResolver } from './session-resolver';

@Module({
  providers: [
    { provide: SessionResolver, useClass: NoSessionResolver },
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AuthModule {}
