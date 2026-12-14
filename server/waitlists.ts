import {addDaysToIsoDate,getBakuClock} from '../src/utils/availability';
import {nextAvailableTime} from './bookings';
import type {BookingDatabase} from './firestoreClient';
import {ApiError} from './firebaseRest';

interface Cancellation {id:string;start:number}
const cancellations=(value:unknown):Cancellation[]=>Array.isArray(value)?value:[];
interface Watch {salonId:string;dateIso:string;previousCancellation:string|null}
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(value);
const invalid=()=>new ApiError('invalid-argument','Gözləmə siyahısı məlumatları etibarlı deyil.');

export async function updateWaitlist(db:BookingDatabase,uid:string,input:unknown) {
  if(!input||typeof input!=='object'||Array.isArray(input))throw invalid();
  const {action,salonId,dateIso}=input as Record<string,unknown>;
  const clock=getBakuClock();
  if(action!=='list'&&(
    (action!=='join'&&action!=='leave')||!validId(salonId)||typeof dateIso!=='string'||
    !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)||!Number.isFinite(Date.parse(dateIso+'T12:00:00Z'))||
    new Date(dateIso+'T12:00:00Z').toISOString().slice(0,10)!==dateIso||
    (action==='join'&&(dateIso<clock.dateIso||dateIso>addDaysToIsoDate(clock.dateIso,20)))
  ))throw invalid();

  const entries=await db.runTransaction(async tx=>{
    const saved=await tx.get('bookingWaitlists',uid);
    const entries=((saved.data?.entries??[]) as Watch[]).filter(entry=>entry.dateIso>=clock.dateIso);
    if(action==='list')return entries;
    const index=entries.findIndex(entry=>entry.salonId===salonId&&entry.dateIso===dateIso);
    if(action==='leave'){
      if(index!==-1)entries.splice(index,1);
    }else if(index===-1){
      if(entries.length>=12)throw new ApiError('failed-precondition','Gözləmə siyahısı doludur.',409);
      const salon=await tx.get('salons',salonId as string);
      if(!salon.exists||salon.data?.approvalStatus!=='approved'||salon.data.isDemo===true)throw invalid();
      const {snapshot}=await tx.getBookingDay(salonId as string,dateIso as string);
      entries.push({salonId:salonId as string,dateIso:dateIso as string,
        previousCancellation:cancellations(snapshot.data?.cancellations).at(-1)?.id??null});
    }
    if(saved.exists)tx.update('bookingWaitlists',uid,{entries});
    else if(entries.length)tx.create('bookingWaitlists',uid,{entries});
    return entries;
  },true);

  return Promise.all(entries.map(entry=>db.runTransaction(async tx=>{
    const salon=await tx.get('salons',entry.salonId);
    if(salon.data?.approvalStatus!=='approved'||salon.data.isDemo===true)return null;
    const {snapshot}=await tx.getBookingDay(entry.salonId,entry.dateIso);
    const history=cancellations(snapshot.data?.cancellations);
    const changed=history.slice(history.findIndex(event=>event.id===entry.previousCancellation)+1);
    const slot=changed.length?await nextAvailableTime(tx,entry.salonId,entry.dateIso,clock,changed.map(event=>event.start)):null;
    return {salonId:entry.salonId,dateIso:entry.dateIso,slug:String(salon.data.slug??entry.salonId),
      salonName:String(salon.data.name??''),time:slot?.time??null,serviceName:slot?.serviceName??null,
      serviceId:slot?.serviceId??null};
  }))).then(rows=>rows.filter(row=>row!==null));
}
