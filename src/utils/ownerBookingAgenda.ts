import type { BookingRecord, BookingStatus, Salon } from '../types/salon';

// Staff IDs may be reused by different salons.
export const agendaStaffKey = (salonId: string, staffId: string) =>
  JSON.stringify([salonId, staffId]);

export function agendaStaffOptions(salons: Salon[], bookings: BookingRecord[], salonId: string) {
  const options = new Map<string, { value: string; label: string }>();
  const add = (id: string, salonName: string, staffId: string, staffName: string) => {
    if (salonId !== 'all' && id !== salonId) return;
    const value = agendaStaffKey(id, staffId);
    if (!options.has(value)) options.set(value, {
      value, label: salonId === 'all' ? `${staffName} · ${salonName}` : staffName,
    });
  };
  for (const salon of salons) {
    for (const staff of salon.staff) add(salon.id, salon.name, staff.id, staff.fullName);
  }
  // Keep historical bookings accessible when a staff member has been removed.
  for (const booking of bookings) {
    add(booking.salonId, booking.salonName, booking.staffId, booking.staffName);
  }
  return [...options.values()].sort((a, b) => a.label.localeCompare(b.label, 'az'));
}

export function filterAgendaBookings(bookings: BookingRecord[], filters: {
  salonId: string; staffKey: string; status: BookingStatus | 'all'; date: string | null;
}) {
  const result = bookings.filter(b =>
    (filters.salonId === 'all' || b.salonId === filters.salonId) &&
    (filters.staffKey === 'all' || agendaStaffKey(b.salonId, b.staffId) === filters.staffKey) &&
    (filters.status === 'all' || b.status === filters.status) &&
    (filters.date === null || b.appointmentDate === filters.date)
  );
  // Preserve the existing incoming order in the all-bookings view.
  if (filters.date !== null) result.sort((a, b) =>
    a.appointmentTime.localeCompare(b.appointmentTime) ||
    a.staffName.localeCompare(b.staffName, 'az') || a.id.localeCompare(b.id)
  );
  return result;
}
