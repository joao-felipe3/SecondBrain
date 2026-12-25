import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthSession, AuthSessionSchema } from './auth-session.schema';
import { DeviceCredential, DeviceCredentialSchema } from './device-credential.schema';
import { DeviceCredentialsController } from './device-credentials.controller';
import { LoginThrottle } from './login-throttle';
import { OutsideKey, OutsideKeySchema } from './outside-key.schema';
import { OutsideKeysController } from './outside-keys.controller';
import { OutsideKeysService } from './outside-keys.service';
import { OwnerCredential, OwnerCredentialSchema } from './owner-credential.schema';
import { SessionGuard } from './session.guard';
import { SessionResolver } from './session-resolver';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OwnerCredential.name, schema: OwnerCredentialSchema },
      { name: AuthSession.name, schema: AuthSessionSchema },
      { name: DeviceCredential.name, schema: DeviceCredentialSchema },
      { name: OutsideKey.name, schema: OutsideKeySchema },
    ]),
  ],
  controllers: [AuthController, DeviceCredentialsController, OutsideKeysController],
  providers: [
    AuthService,
    LoginThrottle,
    OutsideKeysService,
    { provide: SessionResolver, useExisting: AuthService },
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
  exports: [SessionResolver],
})
export class AuthModule {}
