import {localizedApiError} from '../i18n/core';
import { tx } from "../i18n/core";
import { auth } from '../firebase';
export class BookingApiError extends Error {
  constructor(message: string, public code: string, public details?: { bookingCode?: string }) { super(message); }
}
/** Public check: can this salon accept a new online booking right now? Returns null when unknown. */
export async function fetchSalonBookingStatus(salonId: string): Promise<boolean | null> {
  try {
    const response = await fetch('/api/booking/salon-status', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ data: { salonId } }),
    });
    if (!response.ok) return null;
    const body = await response.json() as { result?: { accepting?: boolean } };
    return typeof body.result?.accepting === 'boolean' ? body.result.accepting : null;
  } catch {
    return null;
  }
}
export async function callBookingApi<T>(route: 'create' | 'status' | 'reschedule' | 'reschedule-options' | 'manual-create' | 'manual-options' | 'block-time' | 'salon-approval' | 'salon-access' | 'salon-trial' | 'payment-create' | 'payment-check' | 'waitlist' | 'customer-rating' | 'salon-review', data: unknown): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new BookingApiError(tx("booking.m9f3a3be8fb"),'booking/unauthenticated');
  const token = await user.getIdToken();
  const response = await fetch(`/api/booking/${route}`, {
    method: 'POST',
    credentials: 'same-origin',
    redirect: 'manual',
    signal: AbortSignal.timeout(80_000),
    headers: {
      'content-type': 'application/json',
      'x-salonbook-authorization': `Bearer ${token}`
    },
    body: JSON.stringify({data}),
  });
  if (response.type === 'opaqueredirect' || [301,302,303,307,308].includes(response.status)) {
    throw new BookingApiError(tx("booking.mb3f2a19c1e"),'booking/unavailable');
  }
  let body: { result?: T; error?: { message?: string; status?: string; details?: { bookingCode?: string } } };
  try { body = await response.json(); }
  catch {
    const type = (response.headers.get('content-type') ?? '').toLowerCase();
    const kind = type.includes('html') ? 'HTML' : type.includes('json') ? 'INVALID_JSON' : 'OTHER';
    throw new BookingApiError(tx("booking.mbc56598f9e", {v0: response.status, v1: kind}),'booking/unavailable');
  }
  if (!response.ok || body.error) throw new BookingApiError(localizedApiError(body.error?.status,body.error?.message),`booking/${body.error?.status ?? 'unavailable'}`,body.error?.details);
  return body.result as T;
}
