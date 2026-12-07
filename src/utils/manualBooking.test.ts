import test from 'node:test';
import assert from 'node:assert/strict';
import type { BookingRecord } from '../types/salon';
import { buildBookingNotifications } from './bookingNotifications';
import { filterAgendaBookings } from './ownerBookingAgenda';
import { serializeFirestoreRecord, verifyBookingsAndSlotLocksBackupIntegrity } from './migrationBackup';
const b={id:'manual',bookingSource:'manual',createdByUid:'owner',salonId:'s',salonName:'Salon',salonOwnerId:'owner',customerUid:'',customerName:'Qonaq',customerPhone:'+994501234567',staffId:'staff',staffName:'Usta',serviceIds:['srv'],totalDurationMinutes:60,totalPriceAzn:50,appointmentDate:'2099-01-05',appointmentTime:'10:00',status:'confirmed',notificationEvents:[{id:'created',type:'created',actorUid:'owner',atIso:'2099-01-04T05:00:00Z',appointmentDate:'2099-01-05',appointmentTime:'10:00'}]} as BookingRecord;

test('manual booking is visible to owner without assigning the guest to a customer account',()=>{
 assert.equal(filterAgendaBookings([b],{salonId:'s',staffKey:'all',status:'confirmed',date:b.appointmentDate}).length,1);
 assert.equal(buildBookingNotifications([b],'owner','owner',Date.parse('2099-01-04T06:00:00Z'))[0].title,'Əl ilə randevu əlavə edildi');
 assert.equal(buildBookingNotifications([b],'owner','customer',Date.parse('2099-01-04T06:00:00Z')).length,0);
 assert.equal(buildBookingNotifications([b],'random-customer','customer').length,0);
});
test('backup accepts unlinked manual guests but still rejects missing customer IDs on online bookings',()=>{
 const verify=(record:Record<string,unknown>)=>verifyBookingsAndSlotLocksBackupIntegrity([{id:'manual',rawData:record}],[{id:'manual',path:'bookings/manual',data:serializeFirestoreRecord(record)}],[],[]);
 const record={...b,createdAt:{seconds:4000000000,nanoseconds:0},updatedAt:{seconds:4000000600,nanoseconds:0}};
 assert.equal(verify(record).isValid,true);
 assert.equal(verify({...record,bookingSource:'online'}).isValid,false);
});
