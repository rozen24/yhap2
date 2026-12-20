import { Global, Module } from '@nestjs/common';
import { EnrollmentService } from './enrollment.service';
import { ModuleAccessService } from './module-access.service';

@Global()
@Module({ providers: [EnrollmentService, ModuleAccessService], exports: [EnrollmentService, ModuleAccessService] })
export class EnrollmentModule {}
