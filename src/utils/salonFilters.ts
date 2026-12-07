import {formatMoney} from '../i18n/core';
import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import { SALON_CATEGORY_OPTIONS, salonClassification, salonCategoryLabel } from './salonCategories';
import type {
  BookingDraft,
  Salon,
  SalonCategory,
  SalonFilterState,
  SalonService,
} from '../types/salon';

export const CATEGORY_OPTIONS: Array<{ value: SalonCategory | 'all'; label: string }> = [
  { value: 'all', get label() { return tx("directory.mfba8f830ba"); } },
  ...SALON_CATEGORY_OPTIONS,
];

export const SORT_OPTIONS: Array<{ value: SalonFilterState['sortBy']; label: string }> = [
  { value: 'recommended', get label() { return tx("directory.ma72e7ee8c5"); } },
  { value: 'rating-desc', get label() { return tx("directory.m557bf93764"); } },
  { value: 'price-asc', get label() { return tx("directory.m736b78c617"); } },
  { value: 'price-desc', get label() { return tx("directory.m772a9d1212"); } },
];

/**
 * Normalizes Azerbaijani text for reliable case-insensitive search matching.
 */
export function normalizeAzText(input: string): string {
  return input
    .toLocaleLowerCase('az-AZ')
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .trim();
}

export function extractLocationOptions(salons: Salon[]): string[] {
  const cities = Array.from(new Set(salons.map((s) => s.city)));
  const bakuDistricts = Array.from(
    new Set(salons.filter((s) => s.city === DATA.dc5aa0ebd66).map((s) => s.district))
  );
  return ['all', ...bakuDistricts, ...cities.filter((c) => c !== DATA.dc5aa0ebd66)];
}

export function filterAndSortSalons(
  salons: Salon[],
  filters: SalonFilterState
): Salon[] {
  const normalizedQuery = normalizeAzText(filters.query);

  const filtered = salons.filter((salon) => {
    if (filters.category !== 'all' && !salonClassification(salon).categories.includes(filters.category)) {
      return false;
    }

    if (filters.unisexOnly && !salonClassification(salon).unisex) return false;

    if (filters.location !== 'all') {
      const matchesCity = salon.city === filters.location;
      const matchesDistrict = salon.district === filters.location;
      if (!matchesCity && !matchesDistrict) {
        return false;
      }
    }

    if (filters.onlyOpenNow && !salon.isOpenNow) {
      return false;
    }

    if (normalizedQuery.length > 0) {
      const searchableHaystack = [
        salon.name,
        ...salonClassification(salon).categories.map(salonCategoryLabel),
        salon.city,
        salon.district,
        salon.address,
        salon.tagline,
        ...salon.services.map((srv) => `${srv.name} ${srv.category}`),
      ]
        .map(normalizeAzText)
        .join(' ');

      if (!searchableHaystack.includes(normalizedQuery)) {
        return false;
      }
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filters.sortBy) {
      case 'rating-desc':
        if (b.rating !== a.rating) return b.rating - a.rating;
        return b.reviewCount - a.reviewCount;
      case 'price-asc':
        return a.startingPriceAzn - b.startingPriceAzn;
      case 'price-desc':
        return b.startingPriceAzn - a.startingPriceAzn;
      case 'recommended':
      default:
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return b.rating - a.rating;
    }
  });

  return sorted;
}

export function toggleServiceSelection(
  currentIds: string[],
  serviceId: string
): string[] {
  if (currentIds.includes(serviceId)) {
    return currentIds.filter((id) => id !== serviceId);
  }
  return [...currentIds, serviceId];
}

export function getSelectedServices(
  allServices: SalonService[],
  selectedIds: string[]
): SalonService[] {
  const idSet = new Set(selectedIds);
  return allServices.filter((s) => idSet.has(s.id));
}

export function calculateSelectionTotals(selectedServices: SalonService[]): {
  totalPriceAzn: number;
  totalDurationMinutes: number;
  serviceCount: number;
} {
  return selectedServices.reduce(
    (acc, service) => ({
      totalPriceAzn: acc.totalPriceAzn + service.priceAzn,
      totalDurationMinutes: acc.totalDurationMinutes + service.durationMinutes,
      serviceCount: acc.serviceCount + 1,
    }),
    { totalPriceAzn: 0, totalDurationMinutes: 0, serviceCount: 0 }
  );
}

export function formatDurationAz(minutes: number): string {
  const hours = Math.floor(Math.max(0,minutes) / 60), mins = Math.max(0,minutes) % 60;
  if (!hours) return tx('booking.durationMinutes', {count:mins});
  if (!mins) return tx('booking.durationHours', {count:hours});
  return tx('booking.durationCombined', {hours,minutes:mins});
}
export function formatPriceAzn(amount: number): string {return formatMoney(amount);}

export function groupServicesByCategory(
  services: SalonService[]
): Array<{ category: string; items: SalonService[] }> {
  const map = new Map<string, SalonService[]>();
  for (const service of services) {
    const existing = map.get(service.category);
    if (existing) {
      existing.push(service);
    } else {
      map.set(service.category, [service]);
    }
  }
  return Array.from(map.entries()).map(([category, items]) => ({
    category,
    items,
  }));
}

export interface BookingValidationResult {
  isValid: boolean;
  errors: {
    services?: string;
    date?: string;
    time?: string;
    customerName?: string;
    customerPhone?: string;
  };
}

export function validateBookingDraft(draft: BookingDraft): BookingValidationResult {
  const errors: BookingValidationResult['errors'] = {};

  if (draft.selectedServiceIds.length === 0) {
    errors.services = tx("directory.m90343356f9");
  }
  if (!draft.selectedDate) {
    errors.date = tx("directory.mbf4b2442a0");
  }
  if (!draft.selectedTime) {
    errors.time = tx("directory.m3a611a2135");
  }
  if (draft.customerName.trim().length < 2) {
    errors.customerName = tx("directory.mf5f7b9a58a");
  }
  const digits = draft.customerPhone.replace(/\D/g, '');
  if (digits.length < 9) {
    errors.customerPhone = tx("directory.m3a02bc0895");
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
