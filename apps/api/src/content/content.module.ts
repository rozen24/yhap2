import { Module } from '@nestjs/common';
import { CatalogController, ContentAdminController } from './content.controller';
import { CatalogService } from './catalog.service';
import { ContentAdminService } from './content-admin.service';
import { MediaService } from './media.service';

@Module({
  controllers: [CatalogController, ContentAdminController],
  providers: [CatalogService, ContentAdminService, MediaService],
  exports: [CatalogService],
})
export class ContentModule {}
