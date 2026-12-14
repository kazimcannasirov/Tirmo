import type {BookingRecord,CustomerProfile,Salon,WorkingHoursDay} from '../types/salon';
import {addDaysToIsoDate} from './availability';
import {businessCustomers} from './ownerBusiness';

export function canEnterOwnerDashboard(uid:string|undefined,profile:CustomerProfile|null){return Boolean(uid&&profile?.uid===uid&&profile.role==='salon_owner');}
export function ownedDashboardSalons(salons:Salon[],uid:string){return uid?salons.filter(s=>s.ownerUid===uid&&!s.isDemo):[];}
export function ownedDashboardBookings(bookings:BookingRecord[],salons:Salon[],uid:string){const ids=new Set(ownedDashboardSalons(salons,uid).map(s=>s.id));return uid?bookings.filter(b=>b.salonOwnerId===uid&&ids.has(b.salonId)):[];}
export type FinancePeriod='day'|'week'|'month';
export function financeRange(date:string,period:FinancePeriod){
 const anchor=new Date(date+'T12:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(anchor.getTime())||anchor.toISOString().slice(0,10)!==date)return null;
 if(period==='day')return{from:date,to:date};
 if(period==='week'){const from=addDaysToIsoDate(date,-((anchor.getUTCDay()+6)%7));return{from,to:addDaysToIsoDate(from,6)};}
 return{from:date.slice(0,7)+'-01',to:new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth()+1,0,12)).toISOString().slice(0,10)};
}
function validAmount(value:number){return Number.isFinite(value)&&value>=0&&Number.isSafeInteger(Math.round(value*100));}
export function completedFinance(bookings:BookingRecord[],from:string,to:string){
 const completed=bookings.filter(b=>b.status==='completed'&&b.appointmentDate>=from&&b.appointmentDate<=to);
 const rows=completed.filter(b=>validAmount(b.totalPriceAzn));
 const groups=new Map<string,{key:string;names:string[];count:number;cents:number;bundle:boolean}>();
 let cents=0;
 for(const b of rows){const amount=Math.round(b.totalPriceAzn*100);cents+=amount;
  const ids=[...new Set(b.serviceIds)].sort();const names=[...b.serviceNames];
  const key=ids.length?JSON.stringify(ids):JSON.stringify(names.slice().sort());
  const group=groups.get(key)??{key,names,count:0,cents:0,bundle:ids.length>1||names.length>1};group.count++;group.cents+=amount;groups.set(key,group);
 }
 return{total:cents/100,count:rows.length,invalidAmounts:completed.length-rows.length,groups:[...groups.values()].map(g=>({...g,total:g.cents/100})).sort((a,b)=>b.total-a.total)};
}
export function ownerDashboardSummary(bookings:BookingRecord[],today:string){
 const monthStart=today.slice(0,7)+'-01';
 const clients=businessCustomers(bookings);
 const newCustomers=clients.filter(c=>{const first=c.bookings.filter(b=>b.status==='completed').map(b=>b.appointmentDate).sort()[0];return first&&first>=monthStart&&first<=today;}).length;
 const todayBookings=bookings.filter(b=>b.appointmentDate===today);
 return{todayCount:todayBookings.length,todayPendingCount:todayBookings.filter(b=>b.status==='pending').length,monthRevenue:completedFinance(bookings,monthStart,today),newCustomers};
}

export function validOwnerWorkingHours(days:WorkingHoursDay[]){
 if(!days.length||days.length>7||!days.some(day=>!day.isClosed))return false;
 return days.every(day=>{if(day.isClosed)return true;const parts=day.hours.split(/[–—-]/).map(t=>t.trim());if(parts.length!==2||!parts.every(t=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)))return false;const minutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3));return minutes(parts[1])>minutes(parts[0]);});
}
