import type { Salon } from '../types/salon';

type CatalogEntry = Pick<Salon, 'isDemo' | 'approvalStatus' | 'city' | 'services' | 'staff'>;
/** Display-only totals for approved real salons; never writes or modifies input. */
export function computeCatalogStats(salons: readonly CatalogEntry[]) {
  const approved = salons.filter(salon => !salon.isDemo && salon.approvalStatus === 'approved');
  return {
    salons: approved.length,
    cities: new Set(approved.map(salon => salon.city)).size,
    services: approved.reduce((sum, salon) => sum + salon.services.filter(service => service.isActive !== false).length, 0),
    staff: approved.reduce((sum, salon) => sum + salon.staff.filter(member => member.isActive !== false).length, 0),
  };
}
