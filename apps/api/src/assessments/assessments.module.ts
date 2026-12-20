import { Module } from '@nestjs/common';
import { CertificatesModule } from '../certificates/certificates.module';
import { IdentityModule } from '../identity/identity.module';
import { AssessmentsAdminController, AssessmentsController } from './assessments.controller';
import { AssessmentsService } from './assessments.service';

@Module({ imports: [CertificatesModule, IdentityModule], controllers: [AssessmentsController, AssessmentsAdminController], providers: [AssessmentsService] })
export class AssessmentsModule {}
