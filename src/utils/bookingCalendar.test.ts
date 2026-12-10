import test from 'node:test';
import assert from 'node:assert/strict';
import type {BookingRecord} from '../types/salon';
import {bookingCalendarEvent} from './bookingCalendar';

const booking:BookingRecord={
 id:'test-appointment',salonId:'test-salon',salonName:'Baxım, Bakı',salonOwnerId:'owner',
 customerUid:'customer',customerName:'Private name',customerPhone:'+994501234567',staffId:'staff',staffName:'Usta',
 serviceIds:['cut'],serviceNames:['Saç kəsimi'],appointmentDate:'2026-12-08',appointmentTime:'09:30',
 totalDurationMinutes:45,totalPriceAzn:20,note:'Private note',status:'pending',
};

test('calendar export uses Baku time, marks pending and excludes customer information',()=>{
 const text=bookingCalendarEvent(booking,'Bakı; Nəsimi\nTest ünvanı',new Date('2026-12-01T00:00:00Z'))!;
 assert.match(text,/DTSTART:20261208T053000Z\r\nDTEND:20261208T061500Z/);
 assert.match(text,/STATUS:TENTATIVE/);
 assert.ok(text.includes('LOCATION:Bakı\\; Nəsimi\\nTest ünvanı'));
 assert.ok(!text.includes('Private'));
 assert.ok(!text.includes(booking.customerPhone));
 assert.equal(bookingCalendarEvent({...booking,status:'cancelled'},''),null);
 assert.match(bookingCalendarEvent({...booking,status:'confirmed'},'')!,/STATUS:CONFIRMED/);
});
