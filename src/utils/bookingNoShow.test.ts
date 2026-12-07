import test from 'node:test';
import assert from 'node:assert/strict';
import type { BookingRecord } from '../types/salon';
import { canMarkBookingNoShow } from './bookingNoShow';
import { BOOKING_STATUS_META } from './bookingEngine';
import { filterAgendaBookings } from './ownerBookingAgenda';
import { buildBookingNotifications } from './bookingNotifications';

const baseBooking = {
  id: 'bk-1',
  salonId: 'salon-1',
  salonName: 'Salon',
  salonOwnerId: 'owner-1',
  customerUid: 'customer-1',
  customerName: 'Müştəri',
  customerPhone: '+994501234567',
  staffId: 'staff-1',
  staffName: 'Usta',
  serviceIds: ['svc-1'],
  serviceNames: ['Xidmət'],
  appointmentDate: '2026-05-10',
  appointmentTime: '14:00',
  totalDurationMinutes: 60,
  totalPriceAzn: 25,
  note: '',
  status: 'confirmed',
} as BookingRecord;

test('only confirmed bookings strictly after their Baku start time can be marked as no_show', () => {
  const exactStart = Date.parse('2026-05-10T14:00:00+04:00');
  assert.equal(canMarkBookingNoShow(baseBooking, exactStart - 1), false);
  assert.equal(canMarkBookingNoShow(baseBooking, exactStart), false);
  assert.equal(canMarkBookingNoShow(baseBooking, exactStart + 1), true);

  for (const status of ['pending', 'completed', 'cancelled', 'no_show'] as const) {
    assert.equal(canMarkBookingNoShow({ ...baseBooking, status }, exactStart + 60_000), false);
  }

  assert.equal(canMarkBookingNoShow({ ...baseBooking, appointmentDate: '2026-02-30' }, exactStart + 60_000), false);
  assert.equal(canMarkBookingNoShow({ ...baseBooking, appointmentTime: '25:00' }, exactStart + 60_000), false);
});

test('no_show status meta and agenda filtering treat no_show as its own terminal status', () => {
  assert.equal(BOOKING_STATUS_META.no_show.label, 'Müştəri gəlmədi');
  assert.notEqual(BOOKING_STATUS_META.no_show.label, BOOKING_STATUS_META.completed.label);
  assert.notEqual(BOOKING_STATUS_META.no_show.label, BOOKING_STATUS_META.cancelled.label);

  const noShowBooking: BookingRecord = { ...baseBooking, id: 'bk-ns', status: 'no_show' };
  const completedBooking: BookingRecord = { ...baseBooking, id: 'bk-done', status: 'completed' };
  const filtered = filterAgendaBookings([noShowBooking, completedBooking], {
    salonId: 'all',
    staffKey: 'all',
    status: 'no_show',
    date: null,
  });
  assert.deepEqual(filtered.map(b => b.id), ['bk-ns']);
});

test('no_show notifications inform the customer (including when owner and customer are the same account), suppress owner panel notifications, and skip reminders', () => {
  const noShowBooking: BookingRecord = {
    ...baseBooking,
    status: 'no_show',
    notificationEvents: [
      {
        id: 'ev-ns',
        type: 'no_show',
        actorUid: 'owner-1',
        atIso: '2026-05-10T10:15:00.000Z',
        appointmentDate: '2026-05-10',
        appointmentTime: '14:00',
      },
    ],
  };
  const thirtyMinBefore = Date.parse('2026-05-10T13:30:00+04:00');
  const customerNotes = buildBookingNotifications([noShowBooking], 'customer-1', 'customer', thirtyMinBefore);
  assert.equal(customerNotes.length, 1);
  assert.equal(customerNotes[0].title, 'Salon gəlmədiyinizi qeyd etdi');

  const ownerNotes = buildBookingNotifications([noShowBooking], 'owner-1', 'owner', thirtyMinBefore);
  assert.equal(ownerNotes.length, 0);

  // Same account acting as both salon owner and customer:
  const sameAccountBooking: BookingRecord = {
    ...noShowBooking,
    salonOwnerId: 'same-uid',
    customerUid: 'same-uid',
    notificationEvents: [
      {
        id: 'ev-ns-same',
        type: 'no_show',
        actorUid: 'same-uid',
        atIso: '2026-05-10T10:15:00.000Z',
        appointmentDate: '2026-05-10',
        appointmentTime: '14:00',
      },
    ],
  };
  const sameAccountCustomerNotes = buildBookingNotifications([sameAccountBooking], 'same-uid', 'customer', thirtyMinBefore);
  assert.equal(sameAccountCustomerNotes.length, 1);
  assert.equal(sameAccountCustomerNotes[0].title, 'Salon gəlmədiyinizi qeyd etdi');

  const sameAccountOwnerNotes = buildBookingNotifications([sameAccountBooking], 'same-uid', 'owner', thirtyMinBefore);
  assert.equal(sameAccountOwnerNotes.length, 0);
});
