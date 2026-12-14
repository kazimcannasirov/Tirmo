import test from 'node:test';
import assert from 'node:assert/strict';
import {canEnterOwnerDashboard,ownedDashboardBookings,ownedDashboardSalons,financeRange,completedFinance,ownerDashboardSummary,validOwnerWorkingHours} from './ownerDashboard';
import {parseHashToAppView,appViewToHash} from './customerProfile';
import type {BookingRecord,Salon,CustomerProfile} from '../types/salon';
const salon=(id:string,ownerUid='owner',isDemo=false)=>({id,ownerUid,isDemo} as Salon);
const booking=(patch:Partial<BookingRecord>={})=>({id:'b',salonId:'mine',salonOwnerId:'owner',customerUid:'client',customerName:'Client',customerPhone:'+994501234567',appointmentDate:'2026-11-18',appointmentTime:'10:00',status:'completed',totalPriceAzn:30,serviceIds:['cut'],serviceNames:['Cut'],...patch} as BookingRecord);
test('owner dashboard requires exact stored owner role and matching UID; customer/unknown roles have no bypass',()=>{
 assert.equal(canEnterOwnerDashboard('owner',{uid:'owner',role:'salon_owner'} as CustomerProfile),true);
 for(const p of [null,{uid:'other',role:'salon_owner'},{uid:'owner',role:'customer'},{uid:'owner',role:'admin'}])assert.equal(canEnterOwnerDashboard('owner',p as CustomerProfile|null),false);
 assert.equal(canEnterOwnerDashboard(undefined,{uid:'owner',role:'salon_owner'} as CustomerProfile),false);
});
test('scoping excludes other owners, demo salons and bookings with an injected owner or salon ID',()=>{
 const salons=[salon('mine'),salon('other','other'),salon('demo','owner',true)];assert.deepEqual(ownedDashboardSalons(salons,'owner').map(s=>s.id),['mine']);
 assert.deepEqual(ownedDashboardBookings([booking(),booking({id:'x',salonOwnerId:'other'}),booking({id:'y',salonId:'other'}),booking({id:'z',salonId:'demo'})],salons,'owner').map(b=>b.id),['b']);assert.equal(ownedDashboardBookings([booking()],salons,'').length,0);
});
test('financial periods use calendar dates, Monday weeks, leap months and reject invalid dates',()=>{
 assert.deepEqual(financeRange('2026-11-22','week'),{from:'2026-11-16',to:'2026-11-22'});assert.deepEqual(financeRange('2024-02-10','month'),{from:'2024-02-01',to:'2024-02-29'});assert.deepEqual(financeRange('2026-11-18','day'),{from:'2026-11-18',to:'2026-11-18'});assert.equal(financeRange('2026-02-30','month'),null);assert.equal(financeRange('','day'),null);
});
test('revenue uses completed historical totals, exact cents and transparent service bundles, never current service prices',()=>{
 const rows=[booking({totalPriceAzn:10.1}),booking({id:'b2',totalPriceAzn:10.2}),booking({id:'bundle',totalPriceAzn:45,serviceIds:['cut','beard'],serviceNames:['Cut','Beard']}),booking({id:'pending',status:'pending',totalPriceAzn:999}),booking({id:'cancelled',status:'cancelled',totalPriceAzn:999}),booking({id:'no',status:'no_show',totalPriceAzn:999}),booking({id:'invalid',totalPriceAzn:NaN}),booking({id:'outside',appointmentDate:'2026-10-10',totalPriceAzn:99})];
 const result=completedFinance(rows,'2026-11-01','2026-11-30');assert.equal(result.total,65.3);assert.equal(result.count,3);assert.equal(result.invalidAmounts,1);assert.equal(result.groups.find(g=>g.bundle)?.total,45);assert.equal(result.groups.reduce((n,g)=>n+g.total,0),65.3);assert.equal(completedFinance([],'2026-11-01','2026-11-30').total,0);
});
test('new customer count uses first completed visit across full history and visits exclude cancelled appointments',()=>{
 const result=ownerDashboardSummary([booking({id:'old',appointmentDate:'2026-10-10'}),booking(),booking({id:'new',customerPhone:'+994507654321'}),booking({id:'cancel',customerPhone:'+994509999999',status:'cancelled'})],'2026-11-18');assert.equal(result.newCustomers,1);assert.equal(result.todayCount,3);assert.equal(result.monthRevenue.total,60);
 const pending=ownerDashboardSummary([booking({status:'pending'}),booking({status:'pending',appointmentDate:'2026-11-19'}),booking({status:'confirmed'})],'2026-11-18');
 assert.equal(pending.todayCount,2);
 assert.equal(pending.todayPendingCount,1);
});
test('owner route roundtrips without changing existing salon/profile routes',()=>{assert.deepEqual(parseHashToAppView('#sahib-paneli'),{name:'ownerDashboard'});assert.equal(appViewToHash({name:'ownerDashboard'}),'#sahib-paneli');assert.deepEqual(parseHashToAppView('#salonlarim'),{name:'mySalons'});assert.equal(appViewToHash({name:'customerProfile'}),'#profilim');});

test('new salon form rejects incomplete, reversed and invalid hours while preserving closed days; unsafe money is excluded',()=>{
 assert.equal(validOwnerWorkingHours([{dayLabel:'Mon',hours:'09:00 – 20:00'},{dayLabel:'Sun',hours:'Closed',isClosed:true}]),true);
 for(const hours of ['09:00–','20:00–09:00','09:00–09:00','24:00–25:00'])assert.equal(validOwnerWorkingHours([{dayLabel:'Mon',hours}]),false);
 assert.equal(validOwnerWorkingHours([{dayLabel:'Sun',hours:'Closed',isClosed:true}]),false);
 const result=completedFinance([booking({totalPriceAzn:1e308})],'2026-11-01','2026-11-30');assert.equal(result.total,0);assert.equal(result.invalidAmounts,1);
});
