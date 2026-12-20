import { Global, Module } from '@nestjs/common';
import { GeoController } from './geo.controller';
import { GeoService } from './geo.service';

@Global()
@Module({ providers: [GeoService], controllers: [GeoController], exports: [GeoService] })
export class GeoModule {}
