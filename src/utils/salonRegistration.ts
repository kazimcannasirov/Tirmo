import {i18n} from '../i18n/core';
import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import { salonClassification, validSalonCategories } from './salonCategories';
import type {
  CityName,
  CoverImageKey,
  SalonApprovalStatus,
  SalonCategory,
  SalonService,
  SalonType,
  WorkingHoursDay,
} from '../types/salon';

export interface SalonTypeOption {
  value: SalonType;
  label: string;
  description: string;
}

export const SALON_TYPE_OPTIONS: SalonTypeOption[] = [
  {
    value: 'barber',
    get label() { return tx("mySalons.m3ae8a73b32"); },
    get description() { return tx("mySalons.m95ff1bb2db"); },
  },
  {
    value: 'beauty',
    get label() { return tx("mySalons.mf77ba502aa"); },
    get description() { return tx("mySalons.m3ec0d8f39c"); },
  },
  {
    value: 'both',
    get label() { return tx("mySalons.m81b7f0cc0a"); },
    get description() { return tx("mySalons.md49279ba52"); },
  },
];

export const CITY_OPTIONS: CityName[] = [DATA.dc5aa0ebd66, DATA.d619b2d380e, DATA.d161ea2124b];

export const COVER_IMAGE_OPTIONS: Array<{
  key: CoverImageKey;
  label: string;
  subtitle: string;
}> = [
  {
    key: 'heroAtelier',
    get label() { return tx("mySalons.m7a0fd56efd"); },
    get subtitle() { return tx("mySalons.md2c71d674e"); },
  },
  {
    key: 'barberLounge',
    get label() { return tx("mySalons.m5ac14d5c17"); },
    get subtitle() { return tx("mySalons.m4c1f1bc99d"); },
  },
  {
    key: 'beautyStudio',
    get label() { return tx("mySalons.m76517b9d5d"); },
    get subtitle() { return tx("mySalons.me74b429ebc"); },
  },
  {
    key: 'nailAtelier',
    get label() { return tx("mySalons.m0bf053d1e8"); },
    get subtitle() { return tx("mySalons.m9d39734193"); },
  },
  {
    key: 'spaSanctuary',
    get label() { return tx("mySalons.m8596602d26"); },
    get subtitle() { return tx("mySalons.ma067570368"); },
  },
];

export const APPROVAL_STATUS_META: Record<
  SalonApprovalStatus,
  {
    label: string;
    description: string;
    tone: 'pending' | 'approved' | 'rejected';
  }
> = {
  pending: {
    get label() { return tx("mySalons.mc1fe3793c1"); },
    get description() { return tx("mySalons.m23e0640e9c"); },
    tone: 'pending',
  },
  approved: {
    get label() { return tx("mySalons.mfc08af11df"); },
    get description() { return tx("mySalons.m63590621f8"); },
    tone: 'approved',
  },
  rejected: {
    get label() { return tx("mySalons.m6a9a44aa73"); },
    get description() { return tx("mySalons.mff552164a5"); },
    tone: 'rejected',
  },
};

export const DEFAULT_WORKING_HOURS: WorkingHoursDay[] = [
  { dayLabel: DATA.d399ba3fe18, hours: '09:00 – 20:00', isClosed: false },
  { dayLabel: DATA.d8e835dbe84, hours: '09:00 – 20:00', isClosed: false },
  { dayLabel: DATA.d477a8e04ec, hours: '09:00 – 20:00', isClosed: false },
  { dayLabel: DATA.dc6ffe6e3f6, hours: '09:00 – 20:00', isClosed: false },
  { dayLabel: DATA.ddd43cdfb02, hours: '09:00 – 20:00', isClosed: false },
  { dayLabel: DATA.d22a9f6c8a6, hours: '10:00 – 20:00', isClosed: false },
  { dayLabel: 'Bazar', hours: '10:00 – 18:00', isClosed: false },
];

export interface SalonServiceDraft {
  id: string;
  category: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceAzn: number;
  isActive?: boolean;
}

export interface SalonRegistrationDraft {
  requestedPlan?: OwnerPlan;
  name: string;
  salonType: SalonType;
  categories?: SalonCategory[];
  unisex?: boolean;
  tagline: string;
  description: string;
  city: CityName;
  district: string;
  address: string;
  businessPhone: string;
  instagramHandle: string;
  coverImageKey: CoverImageKey;
  workingHours: WorkingHoursDay[];
  services: SalonServiceDraft[];
}

export interface SalonEditInput extends SalonRegistrationDraft {
  isOpenNow: boolean;
}

export interface SalonValidationErrors {
  name?: string;
  salonType?: string;
  categories?: string;
  tagline?: string;
  description?: string;
  city?: string;
  district?: string;
  address?: string;
  businessPhone?: string;
  instagramHandle?: string;
  workingHours?: string;
  services?: string;
}

export interface SalonValidationResult {
  isValid: boolean;
  errors: SalonValidationErrors;
}

export function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function sanitizeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || 'item-1';
}

export function mapSalonTypeToCategory(salonType: SalonType): {
  category: SalonCategory;
  categoryLabel: string;
} {
  const value = salonType === 'barber' ? 'barber' : 'cosmetology';
  const {category, categoryLabel} = salonClassification({category: value});
  return {category, categoryLabel};
}

/** Legacy callers can omit classification; explicit new values are validated before writing. */
export function classificationForWrite(input: {salonType: SalonType; categories?: SalonCategory[]; unisex?: boolean}) {
  if (input.categories !== undefined && !validSalonCategories(input.categories)) throw new Error(tx("mySalons.m8694dc78c8"));
  if (input.unisex !== undefined && typeof input.unisex !== 'boolean') throw new Error(tx("mySalons.m489591cf17"));
  return salonClassification({...mapSalonTypeToCategory(input.salonType), ...input});
}

export function buildSalonSlug(name: string, suffix: string): string {
  const normalized = name
    .toLocaleLowerCase('az-AZ')
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const base = normalized.length >= 2 ? normalized.slice(0, 110) : 'salon';
  const cleanSuffix = suffix.replace(/[^a-z0-9]/gi, '').toLowerCase() || '01';
  return `${base}-${cleanSuffix}`.slice(0, 140);
}

export function computeTodayHoursSummary(workingHours: WorkingHoursDay[]): string {
  const openDay = workingHours.find((d) => !d.isClosed && d.hours.trim().length >= 3);
  if (openDay) {
    return clampText(openDay.hours, 40);
  }
  return String(i18n.getFixedT('az')('mySalons.m208993833f'));
}

export function sanitizeWorkingHours(workingHours: WorkingHoursDay[]): WorkingHoursDay[] {
  const sanitized = workingHours
    .slice(0, 7)
    .map((wh, index) => {
      const fallbackLabel = DEFAULT_WORKING_HOURS[index]?.dayLabel ?? DATA.d8661304e41.replace('{{v0}}', String(index + 1));
      const dayLabel = clampText(wh.dayLabel || fallbackLabel, 40) || fallbackLabel;
      const isClosed = Boolean(wh.isClosed);
      const hours = isClosed
        ? DATA.d631f9d704e
        : clampText(wh.hours || '09:00 – 20:00', 40) || '09:00 – 20:00';
      return {
        dayLabel,
        hours,
        isClosed,
      };
    });

  if (sanitized.length === 0) {
    return DEFAULT_WORKING_HOURS.map((d) => ({ ...d }));
  }
  return sanitized;
}

export function sanitizeSalonServices(
  services: SalonServiceDraft[],
  salonId: string
): SalonService[] {
  const cleanId = sanitizeId(salonId);
  return services.slice(0, 20).map((srv, index) => ({
    id: sanitizeId(srv.id || `srv-${index + 1}`),
    salonId: cleanId,
    category: clampText(srv.category || DATA.d06c0b90642, 60) || DATA.d06c0b90642,
    name: clampText(srv.name, 100),
    description: clampText(srv.description || DATA.d5a1bc33d9f, 300),
    durationMinutes: Math.max(10, Math.min(360, Math.round(Number(srv.durationMinutes) || 45))),
    priceAzn: Math.max(1, Math.min(10000, Math.round(Number(srv.priceAzn) || 25))),
    isActive: srv.isActive !== false,
  }));
}

export function validateSalonStep1(draft: {
  name: string;
  salonType: SalonType;
  categories?: SalonCategory[];
  unisex?: boolean;
  tagline: string;
  description: string;
}): SalonValidationResult {
  const errors: SalonValidationErrors = {};
  const name = draft.name.trim();
  const tagline = draft.tagline.trim();
  const description = draft.description.trim();

  if (name.length < 2) {
    errors.name = tx("mySalons.m73d7ac28ff");
  } else if (name.length > 100) {
    errors.name = tx("mySalons.mfccf603a0b");
  }

  if (!['barber', 'beauty', 'both'].includes(draft.salonType)) {
    errors.salonType = tx("mySalons.m0fa9e76c81");
  }

  if (draft.categories !== undefined && !validSalonCategories(draft.categories)) errors.categories = tx("mySalons.m73a2331508");
  if (draft.unisex !== undefined && typeof draft.unisex !== 'boolean') errors.categories = tx("mySalons.m489591cf17");

  if (tagline.length < 2) {
    errors.tagline = tx("mySalons.m8b6f5fd12f");
  } else if (tagline.length > 200) {
    errors.tagline = tx("mySalons.me63c8d72e6");
  }

  if (description.length < 10) {
    errors.description = tx("mySalons.m56b43df791");
  } else if (description.length > 1500) {
    errors.description = tx("mySalons.m2d6216031e");
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateSalonStep2(draft: {
  city: CityName;
  district: string;
  address: string;
  businessPhone: string;
  instagramHandle: string;
}): SalonValidationResult {
  const errors: SalonValidationErrors = {};
  const district = draft.district.trim();
  const address = draft.address.trim();
  const phone = draft.businessPhone.trim();
  const digits = phone.replace(/\D/g, '');

  if (!CITY_OPTIONS.includes(draft.city)) {
    errors.city = tx("mySalons.mf005a83997");
  }

  if (district.length < 2) {
    errors.district = tx("mySalons.m4395fd97ec");
  } else if (district.length > 80) {
    errors.district = tx("mySalons.mc01a3fdcca");
  }

  if (address.length < 4) {
    errors.address = tx("mySalons.m690f4bb3f6");
  } else if (address.length > 180) {
    errors.address = tx("mySalons.mf133420090");
  }

  if (phone.length < 9 || phone.length > 30 || digits.length < 9 || digits.length > 15) {
    errors.businessPhone =
      tx("mySalons.mb60e874562");
  }

  if (draft.instagramHandle.trim().length > 60) {
    errors.instagramHandle = tx("mySalons.m8ae3b2f0d5");
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateSalonStep3(draft: {
  workingHours: WorkingHoursDay[];
  services: SalonServiceDraft[];
}): SalonValidationResult {
  const errors: SalonValidationErrors = {};

  if (!Array.isArray(draft.workingHours) || draft.workingHours.length === 0) {
    errors.workingHours = tx("mySalons.m202ea61588");
  } else if (draft.workingHours.length > 7) {
    errors.workingHours = tx("mySalons.m8b7d2008a2");
  } else {
    const hasOpenDay = draft.workingHours.some((d) => !d.isClosed);
    if (!hasOpenDay) {
      errors.workingHours = tx("mySalons.m2b17e3de9f");
    } else {
      const invalidDay = draft.workingHours.find(
        (d) => d.dayLabel.trim().length < 2 || (!d.isClosed && d.hours.trim().length < 3)
      );
      if (invalidDay) {
        errors.workingHours =
          tx("mySalons.mb2678e065b");
      }
    }
  }

  if (!Array.isArray(draft.services) || draft.services.length === 0) {
    errors.services = tx("mySalons.m3cfc5df8b0");
  } else if (draft.services.length > 20) {
    errors.services = tx("mySalons.mbf5edd5028");
  } else {
    const invalidService = draft.services.find(
      (srv) =>
        srv.name.trim().length < 2 ||
        srv.name.trim().length > 100 ||
        srv.category.trim().length < 2 ||
        Number(srv.durationMinutes) < 10 ||
        Number(srv.durationMinutes) > 360 ||
        Number(srv.priceAzn) < 1 ||
        Number(srv.priceAzn) > 10000
    );
    if (invalidService) {
      errors.services =
        tx("mySalons.m1e8a104e6d");
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateSalonRegistrationAll(
  draft: SalonRegistrationDraft
): SalonValidationResult {
  const s1 = validateSalonStep1(draft);
  const s2 = validateSalonStep2(draft);
  const s3 = validateSalonStep3(draft);
  const errors: SalonValidationErrors = {
    ...s1.errors,
    ...s2.errors,
    ...s3.errors,
  };
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function buildNewSalonCreatePayload(
  draft: SalonRegistrationDraft,
  authenticatedUid: string,
  salonId: string
) {
  const cleanId = sanitizeId(salonId);
  const cleanOwnerUid = sanitizeId(authenticatedUid);
  const classification = classificationForWrite(draft);
  const cleanHours = sanitizeWorkingHours(draft.workingHours);
  const cleanServices = sanitizeSalonServices(draft.services, cleanId);
  const minPrice = cleanServices.reduce(
    (min, srv) => (srv.priceAzn < min ? srv.priceAzn : min),
    cleanServices[0]?.priceAzn ?? 25
  );

  return {
    id: cleanId,
    slug: buildSalonSlug(draft.name, cleanId.slice(-4)),
    tenantId: sanitizeId(`tenant-${cleanId}`),
    ownerUid: cleanOwnerUid,
    // Security invariant: every client-created salon MUST start as pending.
    approvalStatus: 'pending' as const,
    ...(isOwnerPlan(draft.requestedPlan) ? {requestedPlan:draft.requestedPlan} : {}),
    salonType: draft.salonType,
    name: clampText(draft.name, 100),
    ...classification,
    tagline: clampText(draft.tagline, 200),
    description: clampText(draft.description, 1500),
    city: draft.city,
    district: clampText(draft.district, 80),
    address: clampText(draft.address, 180),
    businessPhone: clampText(draft.businessPhone, 30),
    instagramHandle: clampText(draft.instagramHandle || '', 60),
    rating: 0,
    reviewCount: 0,
    startingPriceAzn: Math.max(1, minPrice),
    isOpenNow: true,
    todayHours: computeTodayHoursSummary(cleanHours),
    isFeatured: false,
    coverImageKey: draft.coverImageKey,
    highlights: [
      DATA.d5815ff7e0f,
      DATA.d273b7ae0a1,
    ],
    workingHours: cleanHours,
    services: cleanServices,
    staff: [],
    availableDates: [],
    availableTimeSlots: [],
  };
}

export function buildOwnerSalonUpdatePayload(
  input: SalonEditInput,
  salonId: string
) {
  const cleanId = sanitizeId(salonId);
  const classification = classificationForWrite(input);
  const cleanHours = sanitizeWorkingHours(input.workingHours);
  const cleanServices = sanitizeSalonServices(input.services, cleanId);
  const minPrice = cleanServices.reduce(
    (min, srv) => (srv.priceAzn < min ? srv.priceAzn : min),
    cleanServices[0]?.priceAzn ?? 25
  );

  // Strictly only owner-permitted business fields (never ownerUid, approvalStatus, isFeatured, rating, reviewCount, tenantId, id, createdAt).
  return {
    name: clampText(input.name, 100),
    salonType: input.salonType,
    ...classification,
    tagline: clampText(input.tagline, 200),
    description: clampText(input.description, 1500),
    city: input.city,
    district: clampText(input.district, 80),
    address: clampText(input.address, 180),
    businessPhone: clampText(input.businessPhone, 30),
    instagramHandle: clampText(input.instagramHandle || '', 60),
    startingPriceAzn: Math.max(1, minPrice),
    isOpenNow: Boolean(input.isOpenNow),
    todayHours: computeTodayHoursSummary(cleanHours),
    coverImageKey: input.coverImageKey,
    workingHours: cleanHours,
    services: cleanServices,
  };
}
import {isOwnerPlan,type OwnerPlan} from './subscriptionPolicy';
