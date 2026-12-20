import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { getEnv } from './config/env';
import { JwtAuthGuard, PermissionsGuard } from './common/guards/auth.guards';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './audit/audit.module';
import { RbacModule } from './rbac/rbac.module';
import { GeoModule } from './geo/geo.module';
import { AuthModule } from './auth/auth.module';
import { EnrollmentModule } from './enrollment/enrollment.module';
import { UsersModule } from './users/users.module';
import { ContentModule } from './content/content.module';
import { CertificatesModule } from './certificates/certificates.module';
import { LearningModule } from './learning/learning.module';
import { AssessmentsModule } from './assessments/assessments.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { SiteModule } from './site/site.module';
import { HomeModule } from './home/home.module';
import { IdentityModule } from './identity/identity.module';
import { OverviewModule } from './overview/overview.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 240 }],
      skipIf: () => getEnv().throttleDisabled,
    }),
    ScheduleModule.forRoot(),
    JwtModule.register({}),
    PrismaModule,
    AuditModule,
    RbacModule,
    GeoModule,
    EnrollmentModule,
    AuthModule,
    UsersModule,
    ContentModule,
    CertificatesModule,
    LearningModule,
    AssessmentsModule,
    AnalyticsModule,
    SiteModule,
    HomeModule,
    IdentityModule,
    OverviewModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
