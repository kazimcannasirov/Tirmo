import { tx } from "../i18n/core";
import type { BookingRecord, StaffMember, StaffTimeOff } from '../types/salon';

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutes = (time: string) => Number(time.slice(0,2))*60 + Number(time.slice(3));
export function validTimeOffDate(date: unknown): date is string {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date+'T00:00:00Z')) && new Date(date+'T00:00:00Z').toISOString().slice(0,10) === date;
}

export function validateStaffTimeOff(value: unknown): string | null {
  if (value === undefined) return null;
  if (!Array.isArray(value) || value.length > 100) return tx("mySalons.mecb06ade7d");
  const ids = new Set<string>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(entry.id) || ids.has(entry.id) ||
      !validTimeOffDate(entry.date) || typeof entry.allDay !== 'boolean' || typeof entry.startTime !== 'string' || typeof entry.endTime !== 'string' ||
      !timePattern.test(entry.startTime) || !timePattern.test(entry.endTime) || (!entry.allDay && minutes(entry.startTime) >= minutes(entry.endTime))) {
      return tx("mySalons.m0ead668d45");
    }
    ids.add(entry.id);
  }
  return null;
}

export function staffTimeOffOverlaps(member: Pick<StaffMember,'timeOff'>, date: string, start: number, end: number): boolean {
  // Malformed restrictions must never silently open booking slots.
  if (validateStaffTimeOff(member.timeOff)) return true;
  return (member.timeOff ?? []).some(entry => entry.date === date &&
    (entry.allDay || (start < minutes(entry.endTime) && minutes(entry.startTime) < end)));
}

export function bookingsAffectedByTimeOff(bookings: BookingRecord[], salonId: string, staffId: string, entries: StaffTimeOff[]): BookingRecord[] {
  return bookings.filter(b => {
    if (b.salonId !== salonId || (b.staffId !== staffId && b.staffId !== 'any') || b.status === 'cancelled') return false;
    if (!entries.some(entry => entry.date === b.appointmentDate)) return false;
    const start = typeof b.startMinutes === 'number' ? b.startMinutes : timePattern.test(b.appointmentTime) ? minutes(b.appointmentTime) : NaN;
    const end = typeof b.endMinutes === 'number' ? b.endMinutes : start + Number(b.totalDurationMinutes);
    // Ambiguous old records still need the owner's attention.
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return true;
    return staffTimeOffOverlaps({timeOff:entries},b.appointmentDate,start,end);
  }).sort((a,b) => a.appointmentDate.localeCompare(b.appointmentDate) || a.appointmentTime.localeCompare(b.appointmentTime));
}
