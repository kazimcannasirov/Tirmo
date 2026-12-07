import {STORAGE_KEYS} from '../config/brand';
import { tx } from "../i18n/core";
import type { BookingRecord, BookingNotificationEvent } from '../types/salon';

export const BOOKING_EVENT_LIMIT = 20;
const eventTypes = ['created','confirmed','completed','cancelled','rescheduled','no_show'];
export function normalizeBookingEvents(value: unknown): BookingNotificationEvent[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.slice(-BOOKING_EVENT_LIMIT).filter((e): e is BookingNotificationEvent => {
    if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(e.id) || ids.has(e.id) ||
      !eventTypes.includes(e.type) || typeof e.actorUid !== 'string' || e.actorUid.length > 128 ||
      typeof e.atIso !== 'string' || e.atIso.length > 40 || !Number.isFinite(Date.parse(e.atIso)) ||
      typeof e.appointmentDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.appointmentDate) ||
      typeof e.appointmentTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(e.appointmentTime)) return false;
    ids.add(e.id);return true;
  }).map(e => ({id:e.id,type:e.type,actorUid:e.actorUid,atIso:e.atIso,appointmentDate:e.appointmentDate,appointmentTime:e.appointmentTime}));
}

export type BookingNotification = {
  id: string; bookingId: string; title: string; summary: string;
  appointmentDate: string; appointmentTime: string; atIso: string;
};
export function buildBookingNotifications(bookings: BookingRecord[], uid: string, scope: 'owner' | 'customer', now = Date.now()): BookingNotification[] {
  const items = new Map<string,BookingNotification>();
  const titles = {
    created: scope === 'owner' ? tx("booking.m37fd848037") : tx("booking.m89597bceef"),
    confirmed:tx("booking.m17eba8893e"),completed:tx("booking.mdede7ada36"),cancelled:tx("booking.m686409ff45"),rescheduled:tx("booking.m6f80e97706"),no_show:tx("booking.m21c73c7711"),
  };
  for (const b of bookings) {
    if ((scope === 'owner' ? b.salonOwnerId : b.customerUid) !== uid) continue;
    const summary = scope === 'owner' ? `${b.customerName} · ${b.salonName}` : `${b.salonName} · ${b.staffName}`;
    for (const e of normalizeBookingEvents(b.notificationEvents)) {
      const customerOnlyEvent = e.type === 'confirmed' || e.type === 'completed' || e.type === 'no_show';
      if (scope === 'owner' && customerOnlyEvent) continue;
      // Do not notify people about their own status/time edits in the same role.
      if (e.type !== 'created' && !(scope === 'customer' && customerOnlyEvent) && e.actorUid === uid) continue;
      const id = `${b.id}:${e.id}`;
      items.set(id,{id,bookingId:b.id,title:e.type === 'created' && b.bookingSource === 'manual' ? tx("booking.mfbfd8f3592") : titles[e.type],summary,appointmentDate:e.appointmentDate,appointmentTime:e.appointmentTime,atIso:e.atIso});
    }
    const start = Date.parse(`${b.appointmentDate}T${b.appointmentTime}:00+04:00`);
    if (b.status === 'confirmed' && Number.isFinite(start) && start > now && start-now <= 3_600_000) {
      const id = `${b.id}:reminder:${b.appointmentDate}:${b.appointmentTime}`;
      items.set(id,{id,bookingId:b.id,title:tx("booking.m74600fc0fc"),summary,appointmentDate:b.appointmentDate,appointmentTime:b.appointmentTime,atIso:new Date(start-3_600_000).toISOString()});
    }
  }
  return [...items.values()].sort((a,b)=>Date.parse(b.atIso)-Date.parse(a.atIso)||a.id.localeCompare(b.id)).slice(0,100);
}

export const notificationReadKey = (uid: string, scope: 'owner' | 'customer') => STORAGE_KEYS.notifications(uid,scope);
export function parseNotificationReadIds(value: string | null): string[] {
  try { const data: unknown = JSON.parse(value ?? '[]');return Array.isArray(data) ? [...new Set(data.filter((v): v is string => typeof v === 'string' && v.length<=400))].slice(-1000) : []; }
  catch { return []; }
}
