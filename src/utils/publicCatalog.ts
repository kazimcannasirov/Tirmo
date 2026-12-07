import type { Salon } from '../types/salon';
/** Public discovery is limited to real salons with explicit admin approval. */
export function publicCatalogSalons(salons: Salon[]): Salon[] {
  const seen = new Set<string>();
  return salons.filter(salon => {
    if (salon.isDemo === true || salon.approvalStatus !== 'approved' || seen.has(salon.id)) return false;
    seen.add(salon.id);
    return true;
  });
}
