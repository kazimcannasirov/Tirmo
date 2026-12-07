import type { BookingStatus } from '../types/salon';

export function canMarkBookingNoShow(
  booking: { status?: BookingStatus | string; appointmentDate?: string; appointmentTime?: string },
  now = Date.now()
): boolean {
  if (
    booking.status !== 'confirmed' ||
    typeof booking.appointmentDate !== 'string' ||
    typeof booking.appointmentTime !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(booking.appointmentDate) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(booking.appointmentTime)
  ) {
    return false;
  }
  const start = Date.parse(`${booking.appointmentDate}T${booking.appointmentTime}:00+04:00`);
  return (
    Number.isFinite(start) &&
    new Date(`${booking.appointmentDate}T00:00:00Z`).toISOString().slice(0, 10) === booking.appointmentDate &&
    now > start
  );
}
