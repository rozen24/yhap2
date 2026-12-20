import { Module } from '@nestjs/common';
import { CertificatesAdminController, CertificatesController } from './certificates.controller';
import { CertificatesService } from './certificates.service';
import { PdfService } from './pdf.service';

@Module({
  controllers: [CertificatesController, CertificatesAdminController],
  providers: [CertificatesService, PdfService],
  exports: [CertificatesService],
})
export class CertificatesModule {}
