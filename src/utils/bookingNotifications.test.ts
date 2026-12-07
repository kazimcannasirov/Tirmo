import test from 'node:test';
import assert from 'node:assert/strict';
import type { BookingRecord, BookingNotificationEvent } from '../types/salon';
import { buildBookingNotifications, normalizeBookingEvents, notificationReadKey, parseNotificationReadIds } from './bookingNotifications';
import { appendBookingEvent } from '../../server/bookingEvents';
const event = (type: BookingNotificationEvent['type'],actorUid='owner',id: string=type):BookingNotificationEvent => ({id,type,actorUid,atIso:'2099-01-05T05:00:00Z',appointmentDate:'2099-01-05',appointmentTime:'10:00'});
const base={id:'bk',salonId:'s',salonName:'Salon',salonOwnerId:'owner',customerUid:'customer',customerName:'Müştəri',staffName:'Usta',appointmentDate:'2099-01-05',appointmentTime:'10:00',status:'pending'} as BookingRecord;
const now=Date.parse('2099-01-05T05:30:00Z');

test('notifications are scoped to the account and audience; repeated snapshots do not create new events',()=>{
 const booking={...base,notificationEvents:[event('created','customer'),event('confirmed'),event('rescheduled','customer')]};
 const customer=buildBookingNotifications([booking],'customer','customer',now);
 assert.deepEqual(customer.map(x=>x.title).sort(),['Randevu sorğunuz göndərildi','Randevu təsdiqləndi']);
 const owner=buildBookingNotifications([booking],'owner','owner',now);
 assert.deepEqual(owner.map(x=>x.title).sort(),['Randevunun vaxtı dəyişdi','Yeni randevu sorğusu']);
 assert.equal(buildBookingNotifications([booking],'stranger','customer',now).length,0);
 assert.deepEqual(buildBookingNotifications([booking,booking],'customer','customer',now),customer);
 assert.equal(buildBookingNotifications([base],'customer','customer',now).length,0);
});
test('confirmed appointment reminders honor Baku time, vanish after cancellation/start and have stable IDs',()=>{
 const b={...base,status:'confirmed' as const};
 const first=buildBookingNotifications([b],'customer','customer',now);
 assert.equal(first.length,1);assert.match(first[0].id,/reminder/);
 assert.equal(buildBookingNotifications([b],'customer','customer',now+1)[0].id,first[0].id);
 for(const status of ['pending','cancelled','completed'] as const) assert.equal(buildBookingNotifications([{...b,status}],'customer','customer',now).length,0);
 assert.equal(buildBookingNotifications([b],'customer','customer',Date.parse('2099-01-05T06:00:00Z')).length,0);
 assert.equal(buildBookingNotifications([b],'customer','customer',Date.parse('2099-01-05T04:59:59Z')).length,0);
 assert.equal(buildBookingNotifications([b],'owner','owner',now).length,1);
});
test('events retain the appointment date from the change, validate data and cap history',()=>{
 const b={...base,appointmentDate:'2099-01-06',notificationEvents:[event('confirmed')]};
 assert.equal(buildBookingNotifications([b],'customer','customer',now)[0].appointmentDate,'2099-01-05');
 assert.deepEqual(normalizeBookingEvents([null,{},event('confirmed'),event('confirmed'),{...event('created'),atIso:'invalid'}]),[event('confirmed')]);
 const many=Array.from({length:30},(_,i)=>event('rescheduled','owner','event-'+i));
 assert.equal(normalizeBookingEvents(many).length,20);
 const appended=appendBookingEvent({...base,notificationEvents:many},'cancelled','customer');
 assert.equal(appended.length,20);assert.equal(appended.at(-1)?.type,'cancelled');assert.equal(appended.at(-1)?.actorUid,'customer');
});
test('read markers are bounded and isolate users and owner/customer panels',()=>{
 assert.notEqual(notificationReadKey('one','customer'),notificationReadKey('two','customer'));
 assert.notEqual(notificationReadKey('one','customer'),notificationReadKey('one','owner'));
 assert.deepEqual(parseNotificationReadIds('broken'),[]);
 assert.deepEqual(parseNotificationReadIds('["one", "one", 42]'),['one']);
 assert.equal(parseNotificationReadIds(JSON.stringify(Array.from({length:1100},(_,i)=>'id-'+i))).length,1000);
});
