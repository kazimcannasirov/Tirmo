import test from 'node:test';
import assert from 'node:assert/strict';
import type { BookingRecord, Salon } from '../types/salon';
import { agendaStaffKey, agendaStaffOptions, filterAgendaBookings } from './ownerBookingAgenda';
import { addDaysToIsoDate, getBakuClock } from './availability';

const booking = (id: string, salonId: string, date: string, time: string, status = 'pending'): BookingRecord => ({
  id, salonId, salonName: salonId, staffId: 'shared-id', staffName: 'Usta',
  appointmentDate: date, appointmentTime: time, status,
} as BookingRecord);
const records = [
  booking('late', 'a', '2026-11-15', '15:00'),
  booking('tomorrow', 'a', '2026-11-16', '09:00'),
  booking('other-salon', 'b', '2026-11-15', '09:00', 'confirmed'),
  booking('early', 'a', '2026-11-15', '10:00'),
];
const defaults = { salonId: 'all', staffKey: 'all', status: 'all' as const, date: '2026-11-15' };

test('daily agenda sorts by appointment time without mutating the incoming list', () => {
  assert.deepEqual(filterAgendaBookings(records, defaults).map(b => b.id), ['other-salon', 'early', 'late']);
  assert.equal(records[0].id, 'late');
  assert.deepEqual(filterAgendaBookings(records, { ...defaults, date: null }), records);
});

test('staff selection does not mix equal staff IDs from different salons', () => {
  assert.deepEqual(filterAgendaBookings(records, { ...defaults, staffKey: agendaStaffKey('b', 'shared-id') }).map(b => b.id), ['other-salon']);
  assert.equal(filterAgendaBookings(records, { ...defaults, salonId: 'a', status: 'confirmed' }).length, 0);
  assert.equal(filterAgendaBookings(records, { ...defaults, date: '2026-11-16' })[0].id, 'tomorrow');
});

test('staff choices retain removed staff and prefer current names, scoped to salon', () => {
  const salons = [{ id: 'a', name: 'Salon A', staff: [{ id: 'shared-id', fullName: 'Yeni ad' }] }] as Salon[];
  const options = agendaStaffOptions(salons, records, 'all');
  assert.equal(options.length, 2);
  assert.equal(options.find(o => o.value === agendaStaffKey('a', 'shared-id'))?.label, 'Yeni ad · Salon A');
  assert.equal(agendaStaffOptions(salons, records, 'b').length, 1);
});

test('agenda dates use Baku time and navigate year and leap-day boundaries', () => {
  assert.equal(getBakuClock(new Date('2026-11-14T21:00:00Z')).dateIso, '2026-11-15');
  assert.equal(addDaysToIsoDate('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysToIsoDate('2028-03-01', -1), '2028-02-29');
});
