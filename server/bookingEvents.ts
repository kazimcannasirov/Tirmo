import { randomUUID } from 'node:crypto';
import type { BookingNotificationEvent } from '../src/types/salon';
import { BOOKING_EVENT_LIMIT, normalizeBookingEvents } from '../src/utils/bookingNotifications';

export function createBookingEvent(type: BookingNotificationEvent['type'], actorUid: string, schedule: {appointmentDate:unknown;appointmentTime:unknown}): BookingNotificationEvent {
  return {id:randomUUID(),type,actorUid,atIso:new Date().toISOString(),appointmentDate:String(schedule.appointmentDate),appointmentTime:String(schedule.appointmentTime)};
}
export function appendBookingEvent(booking: {notificationEvents?:unknown;appointmentDate?:unknown;appointmentTime?:unknown}, type: BookingNotificationEvent['type'], actorUid: string): BookingNotificationEvent[] {
  return [...normalizeBookingEvents(booking.notificationEvents),createBookingEvent(type,actorUid,{appointmentDate:booking.appointmentDate,appointmentTime:booking.appointmentTime})].slice(-BOOKING_EVENT_LIMIT);
}
