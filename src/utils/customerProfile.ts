import {displayLegacyProfileName} from '../config/brand';
import {formatDate} from '../i18n/core';
import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import type { AppView } from '../types/salon';

export interface CustomerProfileValidationResult {
  isValid: boolean;
  errors: {
    displayName?: string;
    phone?: string;
  };
}

export interface InitialCustomerProfileSeedInput {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
}

export function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function sanitizePhotoUrl(url: string | null | undefined): string {
  if (!url) return '';
  const trimmed = url.trim().slice(0, 500);
  return trimmed.startsWith('https://') ? trimmed : '';
}

export function buildInitialCustomerProfilePayload(
  input: InitialCustomerProfileSeedInput
) {
  return {
    uid: input.uid.trim(),
    displayName:
      clampText(input.displayName || '', 80) || displayLegacyProfileName(DATA.d20b5d7376c),
    email: clampText(input.email || '', 160),
    photoURL: sanitizePhotoUrl(input.photoURL),
    phone: '',
    // All newly registered accounts strictly receive the customer role by default.
    role: 'customer' as const,
  };
}

export function validateCustomerProfileInput(input: {
  displayName: string;
  phone: string;
}): CustomerProfileValidationResult {
  const errors: CustomerProfileValidationResult['errors'] = {};
  const trimmedName = input.displayName.trim();
  const trimmedPhone = input.phone.trim();

  if (trimmedName.length < 2) {
    errors.displayName = tx("account.m3feac301b1");
  } else if (trimmedName.length > 80) {
    errors.displayName = tx("account.mfff5064cb2");
  }

  if (trimmedPhone.length > 0) {
    const digitsOnly = trimmedPhone.replace(/\D/g, '');
    if (trimmedPhone.length > 30) {
      errors.phone = tx("account.mc16dea564a");
    } else if (digitsOnly.length < 9 || digitsOnly.length > 15) {
      errors.phone =
        tx("account.m72aefa9bce");
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function buildCustomerProfileUpdatePayload(input: {
  displayName: string;
  phone: string;
  photoURL?: string | null;
}) {
  return {
    displayName: clampText(input.displayName, 80),
    phone: clampText(input.phone, 30),
    photoURL: sanitizePhotoUrl(input.photoURL),
  };
}

export function formatProfileDateAz(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) {
    return tx("account.m283de5875f");
  }
  return formatDate(date,{day:'numeric',month:'long',year:'numeric'});
}

export function getProfileInitials(displayName: string): string {
  const parts = displayName
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function mapFirebaseAuthErrorAz(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return tx("account.mfa8f23c97a");
    case 'auth/cancelled-popup-request':
      return tx("account.m2812aa15f3");
    case 'auth/popup-blocked':
      return tx("account.m3dfa5e295e");
    case 'auth/network-request-failed':
      return tx("account.m5492800ead");
    case 'auth/too-many-requests':
      return tx("account.mbdb98ee25b");
    case 'auth/user-disabled':
      return tx("account.m458c883837");
    case 'auth/unauthorized-domain':
      return tx("account.mc2693a3528");
    default:
      return tx("account.m117b642a77");
  }
}

export function parseHashToAppView(hash: string): AppView {
  const normalized = hash.trim();
  if (normalized === '#ui-kit') return {name:'uiKit'};
  if (normalized === '#favorilerim') return {name:'favorites'};
  if (normalized === '#salonlar') return { name: 'directory' };
  if (normalized === '#salon-qeydiyyati') return { name: 'registerSalon' };
  if (normalized === '#salon-sahibleri') return { name: 'forSalonOwners' };
  if (normalized === '#sahib-xosgeldin') return {name:'ownerWelcome'};
  if (normalized === '#sahib-paneli') return {name:'ownerDashboard'};
  if (normalized === '#salonlarim') return { name: 'mySalons' };
  if (normalized === '#admin') return { name: 'admin' };
  if (normalized === '#daxil-ol') return { name: 'login' };
  if (normalized === '#randevularim') return { name: 'customerProfile', tab: 'bookings' };
  if (normalized === '#profilim') {
    return { name: 'customerProfile' };
  }
  if (normalized === '#haqqimizda') return { name: 'about' };
  if (normalized.startsWith('#usta/')) {
    const match = /^#usta\/([^/]+)\/([^/]+)$/.exec(normalized);
    if (match) {
      try {
        return {name:'staffProfile',salonSlug:decodeURIComponent(match[1]),staffId:decodeURIComponent(match[2])};
      } catch (error) {
        if (!(error instanceof URIError)) throw error;
      }
    }
  }
  if (normalized.startsWith('#salon/')) {
    try {
      const [pathname, query] = normalized.slice('#salon/'.length).split('?', 2);
      const slug = decodeURIComponent(pathname).trim();
      const params = new URLSearchParams(query);
      const staff = params.get('usta');
      const service = params.get('xidmet');
      const date = params.get('tarix');
      const time = params.get('saat');
      if (slug) return {name:'profile',salonSlug:slug,
        ...(staff?{initialStaffId:staff}:{}),
        ...(service?{initialServiceId:service}:{}),
        ...(date?{initialDateIso:date}:{}),
        ...(service&&date&&time&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)?{initialTime:time}:{})};
    } catch (error) {
      if (!(error instanceof URIError)) throw error;
    }
  }
  return { name: 'home' };
}

export function appViewToHash(view: AppView): string {
  switch (view.name) {
    case 'home':
      return '#ana-sehife';
    case 'favorites':
      return '#favorilerim';
    case 'directory':
      return '#salonlar';
    case 'staffProfile':
      return `#usta/${encodeURIComponent(view.salonSlug)}/${encodeURIComponent(view.staffId)}`;
    case 'profile': {
      const params = [
        view.initialStaffId && `usta=${encodeURIComponent(view.initialStaffId)}`,
        view.initialServiceId && `xidmet=${encodeURIComponent(view.initialServiceId)}`,
        view.initialDateIso && view.initialServiceId && `tarix=${encodeURIComponent(view.initialDateIso)}`,
        view.initialServiceId && view.initialDateIso && view.initialTime && 'saat='+encodeURIComponent(view.initialTime),
      ].filter(Boolean).join('&');
      return `#salon/${encodeURIComponent(view.salonSlug)}${params?`?${params}`:''}`;
    }
    case 'forSalonOwners':
      return '#salon-sahibleri';
    case 'registerSalon':
      return '#salon-qeydiyyati';
    case 'ownerWelcome':
      return '#sahib-xosgeldin';
    case 'ownerDashboard':
      return '#sahib-paneli';
    case 'mySalons':
      return '#salonlarim';
    case 'admin':
      return '#admin';
    case 'login':
      return '#daxil-ol';
    case 'customerProfile':
      return view.tab === 'bookings' ? '#randevularim' : '#profilim';
    case 'account':
      return '#profilim';
    case 'about':
      return '#haqqimizda';
    case 'uiKit':
      return '#ui-kit';
  }
}


export function parseCustomerAge(value: string): number | undefined {
  if (!/^\d+$/.test(value.trim())) return undefined;
  const age = Number(value);
  return Number.isSafeInteger(age) && age >= 0 ? age : undefined;
}
