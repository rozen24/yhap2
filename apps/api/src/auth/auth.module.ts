import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { getEnv } from '../config/env';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { TokensService } from './tokens.service';
import { ConsoleSmsProvider, HttpSmsProvider, SmsProvider } from './sms/sms.provider';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AuthService,
    OtpService,
    TokensService,
    { provide: SmsProvider, useFactory: () => (getEnv().smsDriver === 'http' ? new HttpSmsProvider() : new ConsoleSmsProvider()) },
  ],
  exports: [TokensService],
})
export class AuthModule {}
