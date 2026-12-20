import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { apiError } from '../common/errors';

@Injectable()
export class GeoService {
  constructor(private readonly prisma: PrismaService) {}

  divisions() {
    return this.prisma.geoUnit.findMany({
      where: { level: 'DIVISION' },
      orderBy: { nameEn: 'asc' },
      select: { id: true, nameBn: true, nameEn: true },
    });
  }

  children(parentId: number) {
    return this.prisma.geoUnit.findMany({
      where: { parentId },
      orderBy: { nameEn: 'asc' },
      select: { id: true, level: true, nameBn: true, nameEn: true },
    });
  }

  /** Checks that district belongs to division and upazila to district. */
  async validateLocation(divisionId?: number | null, districtId?: number | null, upazilaId?: number | null) {
    if (!divisionId && !districtId && !upazilaId) return;
    if (!divisionId || !districtId) {
      throw apiError(400, 'INVALID_LOCATION', 'Choose both a division and a district');
    }
    const units = await this.prisma.geoUnit.findMany({
      where: { id: { in: [divisionId, districtId, ...(upazilaId ? [upazilaId] : [])] } },
    });
    const byId = new Map(units.map((u) => [u.id, u]));
    const div = byId.get(divisionId);
    const dis = byId.get(districtId);
    const upa = upazilaId ? byId.get(upazilaId) : undefined;
    const ok =
      div?.level === 'DIVISION' &&
      dis?.level === 'DISTRICT' &&
      dis.parentId === div.id &&
      (!upazilaId || (upa?.level === 'UPAZILA' && upa.parentId === dis.id));
    if (!ok) throw apiError(400, 'INVALID_LOCATION', 'The division, district and upazila do not match');
  }
}
