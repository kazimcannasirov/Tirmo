import { i18n, tx } from "../i18n/core";
import type { SalonCategory } from '../types/salon';

export const SALON_CATEGORY_OPTIONS: ReadonlyArray<{ value: SalonCategory; label: string }> = [
  { value: 'barber', get label() { return tx("directory.m1e0a92c31a"); } },
  { value: 'womens-hair', get label() { return tx("directory.mb0278ee869"); } },
  { value: 'nails', get label() { return tx("directory.m35e07272f6"); } },
  { value: 'brows-lashes', get label() { return tx("directory.mf1e0d9cbbe"); } },
  { value: 'cosmetology', get label() {return tx("directory.m69056e669f");} },
  { value: 'makeup-bridal', get label() { return tx("directory.m240f362452"); } },
  { value: 'hair-removal', get label() { return tx("directory.m11b5daca45"); } },
  { value: 'spa', get label() { return tx("directory.m484d53e5e4"); } },
];
const values = new Set<string>(SALON_CATEGORY_OPTIONS.map(option => option.value));
export function isSalonCategory(value: unknown): value is SalonCategory {
  return typeof value === 'string' && values.has(value);
}
export function salonCategoryLabel(value: SalonCategory): string {
  return SALON_CATEGORY_OPTIONS.find(option => option.value === value)!.label;
}
const legacy: Record<string, SalonCategory> = {
  barber: 'barber', hair: 'womens-hair', nails: 'nails', spa: 'spa', beauty: 'cosmetology',
};
/** Read-time compatibility only: existing Firestore documents are never rewritten. */
export function normalizeSalonCategories(categories: unknown, category?: unknown): SalonCategory[] {
  if (Array.isArray(categories)) {
    const valid = [...new Set(categories.filter(isSalonCategory))].slice(0, 8);
    if (valid.length) return valid;
  }
  return [isSalonCategory(category) ? category : legacy[String(category)] ?? 'cosmetology'];
}
export function validSalonCategories(value: unknown): value is SalonCategory[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= 8 &&
    value.every(isSalonCategory) && new Set(value).size === value.length;
}
export function salonClassification(input: {categories?: unknown; category?: unknown; unisex?: unknown; salonType?: unknown}) {
  const categories = normalizeSalonCategories(input.categories, input.category);
  return { categories, category: categories[0], categoryLabel: canonicalSalonCategoryLabel(categories[0]),
    unisex: typeof input.unisex === 'boolean' ? input.unisex : input.salonType === 'both' };
}

const categoryLabelKeys:Record<SalonCategory,string>={barber:'m1e0a92c31a','womens-hair':'mb0278ee869',nails:'m35e07272f6','brows-lashes':'mf1e0d9cbbe',cosmetology:'m69056e669f','makeup-bridal':'m240f362452','hair-removal':'m11b5daca45',spa:'m484d53e5e4'};
export function canonicalSalonCategoryLabel(value:SalonCategory):string {return String(i18n.getFixedT('az')('directory.'+categoryLabelKeys[value]));}
