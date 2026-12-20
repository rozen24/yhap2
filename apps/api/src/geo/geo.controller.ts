import { Controller, Get, Header, ParseIntPipe, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators';
import { GeoService } from './geo.service';

@ApiTags('geo')
@Public()
@Controller('geo')
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('divisions')
  @Header('Cache-Control', 'public, max-age=3600')
  divisions() {
    return this.geo.divisions();
  }

  /** Districts of a division, or upazilas of a district. */
  @Get(':id/children')
  @Header('Cache-Control', 'public, max-age=3600')
  children(@Param('id', ParseIntPipe) id: number) {
    return this.geo.children(id);
  }
}
