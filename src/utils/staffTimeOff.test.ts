import test from 'node:test';
import assert from 'node:assert/strict';
import type { BookingRecord, StaffMember, StaffTimeOff } from '../types/salon';
import { bookingsAffectedByTimeOff, staffTimeOffOverlaps, validateStaffTimeOff } from './staffTimeOff';
import { calculateStaffAvailableSlots, resolveStaffShiftForDate } from './availability';
import { sanitizeStaffMembers } from './salonScheduling';
const date='2099-01-05';
const entry: StaffTimeOff={id:'off-one',date,allDay:false,startTime:'16:00',endTime:'17:00'};
const member: StaffMember={id:'staff',salonId:'s',fullName:'Test Usta',role:'Usta',experienceYears:5,rating:5,isActive:true,timeOff:[entry]};
const hours=['Bazar ertəsi','Çərşənbə axşamı','Çərşənbə','Cümə axşamı','Cümə','Şənbə','Bazar'].map(dayLabel=>({dayLabel,hours:'09:00 – 20:00',isClosed:false}));

test('time off validates real dates, IDs, limits and time intervals',()=>{
 assert.equal(validateStaffTimeOff(undefined),null);
 assert.equal(validateStaffTimeOff([entry]),null);
 for(const value of [[{...entry,date:'2099-02-30'}],[{...entry,endTime:'16:00'}],[{...entry,startTime:'25:00'}],[entry,entry],Array.from({length:101},(_,i)=>({...entry,id:'off-'+i}))]) assert.ok(validateStaffTimeOff(value));
 assert.equal(validateStaffTimeOff([{...entry,allDay:true,startTime:'00:00',endTime:'23:59'}]),null);
});

test('partial blocks use half-open overlap including cross-boundary appointments',()=>{
 assert.equal(staffTimeOffOverlaps(member,date,15*60,16*60),false);
 assert.equal(staffTimeOffOverlaps(member,date,17*60,18*60),false);
 assert.equal(staffTimeOffOverlaps(member,date,15*60+30,16*60+30),true);
 assert.equal(staffTimeOffOverlaps(member,'2099-01-06',16*60,17*60),false);
 assert.equal(staffTimeOffOverlaps({...member,timeOff:[{...entry,allDay:true}]},date,9*60,10*60),true);
 assert.equal(staffTimeOffOverlaps({...member,timeOff:{} as StaffTimeOff[]},date,9*60,10*60),true);
});

test('public availability excludes dated blocks without changing weekly shifts; save sanitization retains entries',()=>{
 const clean=sanitizeStaffMembers([member],'s',hours)[0];
 assert.deepEqual(clean.timeOff,[entry]);
 const options={member:clean,salonId:'s',salonWorkingHours:hours,dateIso:date,durationMinutes:60,realBookings:[],activeStaffCount:1,bakuClock:{dateIso:'2098-12-31',minutesFromMidnight:0,dayKey:'wed' as const}};
 const slots=calculateStaffAvailableSlots(options).slots.map(s=>s.startTime);
 assert.ok(slots.includes('15:00'));assert.ok(slots.includes('17:00'));assert.ok(!slots.includes('15:30'));assert.ok(!slots.includes('16:00'));
 assert.equal(resolveStaffShiftForDate({...clean,timeOff:[{...entry,allDay:true}]},date,hours).isWorking,false);
 assert.ok(calculateStaffAvailableSlots({...options,member:{...clean,timeOff:undefined}}).slots.some(s=>s.startTime==='16:00'));
});

test('conflict warning is scoped to salon/staff and retains ambiguous legacy bookings without modifying any records',()=>{
 const b={id:'b',salonId:'s',staffId:'staff',appointmentDate:date,appointmentTime:'15:30',totalDurationMinutes:60,status:'confirmed'} as BookingRecord;
 const records=[b,{...b,id:'cancel',status:'cancelled' as const},{...b,id:'otherSalon',salonId:'other'},{...b,id:'otherStaff',staffId:'other'},{...b,id:'legacy',staffId:'any'}];
 const before=JSON.stringify(records);
 assert.deepEqual(bookingsAffectedByTimeOff(records,'s','staff',[entry]).map(b=>b.id).sort(),['b','legacy']);
 assert.equal(JSON.stringify(records),before);
});
