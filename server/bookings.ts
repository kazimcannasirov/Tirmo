import { sendBookingConfirmationEmail } from './bookingTestEmail';
import {prepareCustomerPenalty} from './reputation';
import { hasOwnerRole } from './ownerAuthorization';
import { requireSalonAccess } from './subscriptions';
import { addDaysToIsoDate, getBakuClock } from '../src/utils/availability';
import { canMarkBookingNoShow } from '../src/utils/bookingNoShow';
import { appendBookingEvent, createBookingEvent } from './bookingEvents';
import { cancellationNoticeHours, customerChangeAllowed } from '../src/utils/cancellationPolicy';
import {staffTimeOffOverlaps,validTimeOffDate,validateStaffTimeOff} from '../src/utils/staffTimeOff';
import type {StaffMember,StaffTimeOff} from '../src/types/salon';
import type { BookingDatabase, BookingTransaction } from './firestoreClient';
import { ApiError, SERVER_TIME } from './firebaseRest';
import { executeAtomicBookingTransaction, BookingConflictError, buildSlotLockId, computeBucketRange } from '../src/utils/bookingEngine';
const validId = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
function invalid(message = 'Göndərilən məlumatlar etibarlı deyil.'): never { throw new ApiError('invalid-argument', message); }
function strictKeys(data: any, keys: string[]) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).some(k => !keys.includes(k))) invalid();
}
function text(v: unknown, min: number, max: number): v is string {
  return typeof v === 'string' && v.trim().length >= min && v.length <= max;
}
function plainBooking(data: any) {
  return Object.fromEntries(Object.entries(data).filter(([k]) => !['createdAt', 'updatedAt', 'requestFingerprint'].includes(k)));
}

function bookingInterval(b: Record<string, unknown>) {
  const time = String(b.appointmentTime ?? '');
  const start = typeof b.startMinutes === 'number' ? b.startMinutes :
    /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? Number(time.slice(0,2))*60 + Number(time.slice(3,5)) : NaN;
  const end = typeof b.endMinutes === 'number' ? b.endMinutes : start + Number(b.totalDurationMinutes);
  if (!validId(b.staffId) || b.staffId === 'any' || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > 1440) {
    throw new ApiError('failed-precondition', 'Mövcud randevunun usta və saat məlumatları yoxlanmalıdır.');
  }
  return { start, end };
}

export async function blockStaffTime(db:BookingDatabase,uid:string,input:unknown) {
  strictKeys(input,['salonId','staffId','requestId','date','startTime','endTime']);
  const {salonId,staffId,requestId,date,startTime,endTime}=input as Record<string,unknown>;
  const clock=getBakuClock();
  if(!validId(salonId)||!validId(staffId)||!validId(requestId)||!validTimeOffDate(date)||
     date<clock.dateIso||date>addDaysToIsoDate(clock.dateIso,365)||
     typeof startTime!=='string'||typeof endTime!=='string')invalid();
  const entry:StaffTimeOff={id:'block-'+requestId,date,startTime,endTime,allDay:false};
  if(validateStaffTimeOff([entry]))invalid();
  const minutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3));
  const start=minutes(startTime),end=minutes(endTime);
  return db.runTransaction(async tx=>{
    const salon=await tx.get('salons',salonId);
    if(!salon.exists||salon.data?.ownerUid!==uid||salon.data.approvalStatus!=='approved'||
       salon.data.isDemo===true||!(await hasOwnerRole(tx,uid)))throw new ApiError('permission-denied','owner-block-forbidden',403);
    if(!Array.isArray(salon.data.staff))invalid();
    const staff=salon.data.staff as StaffMember[];
    const member=staff.find(person=>person.id===staffId&&person.isActive!==false);
    if(!member||validateStaffTimeOff(member.timeOff))invalid();
    const previous=member.timeOff?.find(item=>item.id===entry.id);
    if(previous){
      if(previous.date===date&&previous.startTime===startTime&&previous.endTime===endTime&&!previous.allDay)return {id:entry.id};
      throw new ApiError('already-exists','owner-block-conflict',409);
    }
    if(date===clock.dateIso&&start<clock.minutesFromMidnight)invalid();
    const timeOff=[...(member.timeOff??[]),entry];
    if(validateStaffTimeOff(timeOff))invalid();
    await tx.lockDay(salonId,date);
    const bookings=await tx.queryBookings(salonId,date);
    const overlaps=bookings.some(booking=>{
      if(booking.status==='cancelled'||(booking.staffId!==staffId&&booking.staffId!=='any'))return false;
      if(booking.staffId==='any')return true;
      const interval=bookingInterval(booking);
      return start<interval.end&&interval.start<end;
    });
    if(overlaps||staffTimeOffOverlaps(member,date,start,end))throw new ApiError('failed-precondition','owner-block-conflict',409);
    tx.update('salons',salonId,{staff:staff.map(person=>person.id===staffId?{...person,timeOff}:person),updatedAt:SERVER_TIME});
    return {id:entry.id};
  });
}

export async function createBooking(db: BookingDatabase, uid: string, d: any, manual = false) {
  strictKeys(d, [...(manual ? ['expectedPriceAzn','expectedDurationMinutes'] : ['acceptedCancellationNoticeHours']), 'requestId', 'salonId', 'customerName', 'customerPhone', 'staffId', 'serviceIds', 'appointmentDate', 'appointmentTime', 'note']);
  if (!validId(d.requestId) || !validId(d.salonId) || !text(d.customerName, 2, 80) || !text(d.customerPhone, 9, 30) ||
      !(d.staffId === null || validId(d.staffId)) || !Array.isArray(d.serviceIds) || d.serviceIds.length < 1 || d.serviceIds.length > 10 ||
      !d.serviceIds.every(validId) || new Set(d.serviceIds).size !== d.serviceIds.length ||
      !text(d.note, 0, 300) || typeof d.appointmentDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.appointmentDate) ||
      !Number.isFinite(Date.parse(d.appointmentDate + 'T00:00:00Z')) || new Date(d.appointmentDate + 'T00:00:00Z').toISOString().slice(0, 10) !== d.appointmentDate ||
      typeof d.appointmentTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.appointmentTime)) invalid();
  if (manual && (!validId(d.staffId) || !Number.isFinite(d.expectedPriceAzn) || d.expectedPriceAzn <= 0 || !Number.isInteger(d.expectedDurationMinutes) || d.expectedDurationMinutes < 10 || d.expectedDurationMinutes > 240)) invalid();
  const manualFields = manual ? {customerUid:'',status:'confirmed',bookingSource:'manual',createdByUid:uid} : {};
  let acceptedPolicy: number;
  try { acceptedPolicy = cancellationNoticeHours(d.acceptedCancellationNoticeHours); } catch { invalid('Ləğv müddəti düzgün deyil.'); }
  // Bind retries to the authenticated user; never trust a submitted customer UID.
  const { createHash } = await import('node:crypto');
  const bookingId = 'bk-' + createHash('sha256').update(uid + (manual ? ':manual:' : ':') + d.requestId).digest('hex');
  const createdEvent = createBookingEvent('created',uid,d);
  const fingerprint = createHash('sha256').update(JSON.stringify([d.salonId, d.customerName, d.customerPhone, d.staffId, d.serviceIds, d.appointmentDate, d.appointmentTime, d.note, ...(manual ? [d.expectedPriceAzn,d.expectedDurationMinutes] : d.acceptedCancellationNoticeHours === undefined ? [] : [acceptedPolicy])])).digest('hex');
  try {
    return await db.runTransaction(async tx => {
      await tx.lockDay(d.salonId, d.appointmentDate);
      if (manual) {
        const salon = await tx.get('salons',d.salonId);
        if (!salon.exists || salon.data!.ownerUid !== uid || !(await hasOwnerRole(tx,uid))) throw new ApiError('permission-denied','Yalnız öz salonunuza əl ilə randevu əlavə edə bilərsiniz.',403);
      }
      const prior = await tx.get('bookings', bookingId);
      if (prior.exists) {
        if (prior.data!.requestFingerprint !== fingerprint) throw new ApiError('already-exists', 'Sorğu identifikatoru artıq istifadə olunub.', 409);
        return plainBooking(prior.data);
      }
      await requireSalonAccess(tx,d.salonId);
      // Existing appointments without slotLocks also occupy their original times.
      const existing = await tx.queryBookings(d.salonId, d.appointmentDate);
      const legacyLocks = new Set<string>();
      for (const b of existing) {
        if (b.status === 'cancelled') continue;
        const { start, end } = bookingInterval(b);
        for (const bucket of computeBucketRange(start, end).bucketIndices) legacyLocks.add(buildSlotLockId(d.salonId, String(b.staffId), d.appointmentDate, bucket));
      }
      let policyHours = 0;
      const result = await executeAtomicBookingTransaction({
        getDoc: async (collection, id) => {
          const snap = await tx.get(collection, id);
          const raw = snap.data;
          if (collection === 'salons' && raw) {
            policyHours = cancellationNoticeHours(raw.cancellationNoticeHours);
            if (!manual && policyHours !== acceptedPolicy) throw new ApiError('failed-precondition','Salonun ləğv qaydası dəyişib. Səhifəni yeniləyib yeni qaydanı oxuyun.');
            const totals = liveServiceTotals(raw,d.serviceIds);
            if (manual && (totals.totalPriceAzn !== d.expectedPriceAzn || totals.totalDurationMinutes !== d.expectedDurationMinutes)) throw new ApiError('failed-precondition','Xidmətin qiyməti və ya müddəti dəyişib. Boş saatları yeniləyib yeni məbləği yoxlayın.');
          }
          if (collection === 'slotLocks' && legacyLocks.has(id)) return { exists: true, data: raw ?? {} };
          return { exists: snap.exists, data: raw };
        },
        setDoc: (collection, id, data) => tx.create(collection, id, collection === 'bookings' ? { ...data, requestFingerprint: fingerprint, cancellationNoticeHours:policyHours, notificationEvents:[createdEvent], ...manualFields } : data),
        createTimestamp: () => SERVER_TIME,
      }, {
        bookingId, salonId: d.salonId, customerUid: uid, customerName: d.customerName,
        customerPhone: d.customerPhone, requestedStaffId: d.staffId, serviceIds: d.serviceIds,
        appointmentDate: d.appointmentDate, appointmentTime: d.appointmentTime, note: d.note,
      });
      return plainBooking({...result,cancellationNoticeHours:policyHours,notificationEvents:[createdEvent],...manualFields});
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof BookingConflictError) throw new ApiError(error.code === 'SLOT_ALREADY_BOOKED' ? 'already-exists' : 'failed-precondition', error.message, error.code === 'SLOT_ALREADY_BOOKED' ? 409 : 400, { bookingCode: error.code });
    throw error;
  }
}

export async function updateBookingStatus(db: BookingDatabase, uid: string, d: any) {
  strictKeys(d, ['bookingId', 'status']);
  if (!validId(d.bookingId) || !['confirmed', 'completed', 'cancelled', 'no_show'].includes(d.status)) invalid();
  const confirmation = await db.runTransaction(async tx => {
    const snap = await tx.get('bookings', d.bookingId);
    if (!snap.exists) throw new ApiError('not-found', 'Randevu tapılmadı.', 404);
    const b = snap.data!;
    const admin = await tx.get('admins', uid);
    const isAdmin = admin.exists && admin.data!.active === true;
    const owner = b.salonOwnerId === uid && await hasOwnerRole(tx,uid);
    const customer = b.customerUid === uid;
    if (d.status === 'no_show' ? !owner : (!isAdmin && !owner && !(customer && d.status === 'cancelled'))) throw new ApiError('permission-denied', 'Bu əməliyyata icazəniz yoxdur.', 403);
    if (b.status === d.status) return;
    if (!['pending', 'confirmed'].includes(String(b.status))) throw new ApiError('failed-precondition', 'Randevu artıq yekunlaşıb.');
    if (d.status === 'no_show' && !canMarkBookingNoShow(b as any)) throw new ApiError('failed-precondition', 'Müştəri gəlmədi statusu yalnız başlama vaxtı keçmiş təsdiqlənmiş randevu üçün seçilə bilər.');
    if (!owner && !isAdmin && d.status === 'cancelled' && !customerChangeAllowed(b as any)) throw new ApiError('failed-precondition','Ləğv müddəti bitib. Salonla əlaqə saxlayın.');
    await tx.lockDay(String(b.salonId), String(b.appointmentDate));
    const refs: string[] = [];
    if (d.status === 'cancelled') {
      const { start, end } = bookingInterval(b);
      await tx.markBookingCancelled(String(b.salonId),String(b.appointmentDate),d.bookingId,start);
      for (const bucket of computeBucketRange(start, end).bucketIndices) refs.push(buildSlotLockId(String(b.salonId), String(b.staffId), String(b.appointmentDate), bucket));
    }
    const locks = await Promise.all(refs.map(ref => tx.get('slotLocks', ref)));
    const applyPenalty = customer && d.status === 'cancelled'
      ? await prepareCustomerPenalty(tx, uid, 0.2)
      : null;
    tx.update('bookings', d.bookingId, { status: d.status, updatedAt: SERVER_TIME, notificationEvents:appendBookingEvent(b,d.status,uid) });
    locks.forEach((lock, i) => { if (lock.exists && lock.data!.bookingId === d.bookingId) tx.delete('slotLocks', refs[i]); });
    applyPenalty?.();
    if (d.status === 'confirmed') {
      return {
        bookingId: String(d.bookingId),
        customerUid: typeof b.customerUid === "string" ? b.customerUid : "",
        salonName: typeof b.salonName === "string" ? b.salonName : "",
        appointmentDate: String(b.appointmentDate),
        appointmentTime: String(b.appointmentTime),
      };
    }
  });
  if (confirmation) await sendBookingConfirmationEmail(confirmation);
  return { success: true };
}

function validDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0,10) === value;
}

async function prepareReschedule(tx: import('./firestoreClient').BookingTransaction, uid: string, bookingId: string, date: string) {
  const snap = await tx.get('bookings', bookingId);
  if (!snap.exists) throw new ApiError('not-found', 'Randevu tapılmadı.', 404);
  const b = snap.data!;
  const owner = b.salonOwnerId === uid && await hasOwnerRole(tx,uid);
  if (!owner && b.customerUid !== uid) throw new ApiError('permission-denied', 'Bu randevunu dəyişməyə icazəniz yoxdur.', 403);
  if (!owner && b.customerUid === uid && !customerChangeAllowed(b as any)) throw new ApiError('failed-precondition','Ləğv və vaxt dəyişmə müddəti bitib. Salonla əlaqə saxlayın.');
  if (!['pending','confirmed'].includes(String(b.status))) throw new ApiError('failed-precondition', 'Yekunlaşmış randevunun vaxtı dəyişdirilə bilməz.');
  const { getBakuClock } = await import('../src/utils/availability');
  const clock = getBakuClock();
  const old = bookingInterval(b);
  if (String(b.appointmentDate) < clock.dateIso || (b.appointmentDate === clock.dateIso && old.start <= clock.minutesFromMidnight)) throw new ApiError('failed-precondition', 'Başlamış və ya keçmiş randevunun vaxtı dəyişdirilə bilməz.');
  const salonId = String(b.salonId);
  await tx.lockDay(salonId, String(b.appointmentDate));
  await tx.lockDay(salonId, date);
  const salon = await tx.get('salons', salonId);
  if (!salon.exists || salon.data!.ownerUid !== b.salonOwnerId) throw new ApiError('failed-precondition', 'Salon məlumatları dəyişib.');
  const raw = salon.data!;
  if (!Array.isArray(b.serviceIds) || !b.serviceIds.length || !b.serviceIds.every(validId) || new Set(b.serviceIds).size !== b.serviceIds.length || !Array.isArray(raw.services)) invalid('Randevunun xidmət məlumatları yoxlanmalıdır.');
  const services = b.serviceIds.map((id: string) => (raw.services as any[]).find(s => s.id === id));
  if (services.some((s: any) => !s || s.isActive === false || !Number.isInteger(s.durationMinutes) || s.durationMinutes <= 0 || !Number.isFinite(s.priceAzn) || s.priceAzn <= 0)) throw new ApiError('failed-precondition', 'Randevunun xidmətləri artıq aktiv deyil. Salonla əlaqə saxlayın.');
  if (services.reduce((sum: number,s: any) => sum + s.durationMinutes,0) !== b.totalDurationMinutes || !Number.isFinite(b.totalPriceAzn) || Number(b.totalPriceAzn) <= 0) throw new ApiError('failed-precondition', 'Xidmət müddəti dəyişib. Salonla əlaqə saxlayın.');
  const existing = await tx.queryBookings(salonId, date);
  const occupied = new Set<string>();
  for (const other of existing) {
    if (other.id === bookingId || other.status === 'cancelled') continue;
    const {start,end} = bookingInterval(other);
    for (const bucket of computeBucketRange(start,end).bucketIndices) occupied.add(buildSlotLockId(salonId,String(other.staffId),date,bucket));
  }
  const evaluate = async (time: string) => {
    const writes: Array<{ collection: 'bookings' | 'slotLocks'; id: string; data: Record<string, unknown> }> = [];
    const result = await executeAtomicBookingTransaction({
      getDoc: async (collection,id) => {
        const lock = await tx.get(collection,id);
        if (collection === 'slotLocks') {
          if (occupied.has(id)) return {exists:true,data:lock.data ?? {}};
          if (lock.exists && lock.data!.bookingId === bookingId) return {exists:false};
        }
        return lock;
      },
      setDoc: (collection,id,data) => { writes.push({collection,id,data}); },
      createTimestamp: () => SERVER_TIME,
    }, { bookingId, salonId, customerUid:String(b.customerUid), customerName:String(b.customerName), customerPhone:String(b.customerPhone),
      requestedStaffId:String(b.staffId), serviceIds:b.serviceIds as string[], appointmentDate:date, appointmentTime:time, note:String(b.note ?? ''), nowClock:clock });
    return {result,writes};
  };
  return {b,owner,old,evaluate};
}

function rescheduleError(error: unknown): never {
  if (error instanceof BookingConflictError) throw new ApiError(error.code === 'SLOT_ALREADY_BOOKED' ? 'already-exists' : 'failed-precondition', error.message, error.code === 'SLOT_ALREADY_BOOKED' ? 409 : 400, {bookingCode:error.code});
  throw error;
}

// Returns available times only, never other customers' booking data.
export async function rescheduleOptions(db: BookingDatabase, uid: string, d: any) {
  strictKeys(d,['bookingId','appointmentDate']);
  if (!validId(d.bookingId) || !validDate(d.appointmentDate)) invalid();
  try {
    return await db.runTransaction(async tx => {
      const {b,evaluate} = await prepareReschedule(tx,uid,d.bookingId,d.appointmentDate);
      const slots: string[] = [];
      // Reads are cached by BookingTransaction; the same bucket is fetched once.
      for (let minute=0;minute<1440;minute+=30) {
        const time = String(Math.floor(minute/60)).padStart(2,'0') + ':' + String(minute%60).padStart(2,'0');
        try { await evaluate(time); slots.push(time); }
        catch (e) {
          if (!(e instanceof BookingConflictError) || !['SLOT_ALREADY_BOOKED','INVALID_SCHEDULE','PAST_TIME'].includes(e.code)) throw e;
        }
      }
      return {slots,version:Number(b.rescheduleVersion ?? 0)};
    });
  } catch (e) { return rescheduleError(e); }
}

export async function rescheduleBooking(db: BookingDatabase, uid: string, d: any) {
  strictKeys(d,['bookingId','appointmentDate','appointmentTime','expectedVersion']);
  if (!validId(d.bookingId) || !validDate(d.appointmentDate) || typeof d.appointmentTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.appointmentTime) || !Number.isSafeInteger(d.expectedVersion) || d.expectedVersion < 0) invalid();
  try {
    return await db.runTransaction(async tx => {
      const {b,owner,old,evaluate} = await prepareReschedule(tx,uid,d.bookingId,d.appointmentDate);
      if (b.appointmentDate === d.appointmentDate && b.appointmentTime === d.appointmentTime) return plainBooking(b);
      if (Number(b.rescheduleVersion ?? 0) !== d.expectedVersion) throw new ApiError('already-exists','Randevu artıq dəyişdirilib. Siyahını yeniləyib yenidən seçin.',409);
      const {result,writes} = await evaluate(d.appointmentTime);
      const oldIds = computeBucketRange(old.start,old.end).bucketIndices.map(bucket => buildSlotLockId(String(b.salonId),String(b.staffId),String(b.appointmentDate),bucket));
      const oldLocks = await Promise.all(oldIds.map(id => tx.get('slotLocks',id)));
      const newIds = new Set(writes.filter(w => w.collection === 'slotLocks').map(w => w.id));
      // Every source/destination read precedes the first write.
      const newLocks = await Promise.all(writes.filter(w => w.collection === 'slotLocks').map(async w => ({...w,snap:await tx.get('slotLocks',w.id)})));
      for (const w of newLocks) {
        if (w.snap.exists) tx.update('slotLocks',w.id,w.data);
        else tx.create('slotLocks',w.id,w.data);
      }
      oldLocks.forEach((lock,i) => { if (!newIds.has(oldIds[i]) && lock.exists && lock.data!.bookingId === d.bookingId) tx.delete('slotLocks',oldIds[i]); });
      const update = {
        appointmentDate:result.appointmentDate,appointmentTime:result.appointmentTime,endTime:result.endTime,
        startMinutes:result.startMinutes,endMinutes:result.endMinutes,startBucket:result.startBucket,endBucket:result.endBucket,
        // A customer's change needs renewed owner approval; an owner's change keeps approval.
        notificationEvents:appendBookingEvent({...b,appointmentDate:result.appointmentDate,appointmentTime:result.appointmentTime},'rescheduled',uid),
        status:owner ? b.status : 'pending',rescheduleVersion:Number(b.rescheduleVersion ?? 0)+1,updatedAt:SERVER_TIME,
      };
      tx.update('bookings',d.bookingId,update);
      return plainBooking({...b,...update});
    });
  } catch (e) { return rescheduleError(e); }
}

function liveServiceTotals(raw: Record<string,unknown>, ids: string[]) {
  if (!Array.isArray(raw.services)) invalid('Salonun xidmətləri düzgün qurulmayıb.');
  const services = ids.map(id => (raw.services as any[]).find(s => s.id === id));
  if (services.some(s => !s || s.isActive === false || !Number.isFinite(s.priceAzn) || s.priceAzn <= 0 || !Number.isInteger(s.durationMinutes) || s.durationMinutes <= 0)) invalid('Seçilmiş xidmət aktiv deyil və ya düzgün qiymətləndirilməyib.');
  const totalPriceAzn = services.reduce((sum,s)=>sum+s.priceAzn,0);
  if (totalPriceAzn > 10000) invalid('Ümumi qiymət icazə verilən həddi aşır.');
  return {totalPriceAzn,totalDurationMinutes:services.reduce((sum,s)=>sum+s.durationMinutes,0),serviceNames:services.map(s=>String(s.name))};
}

export async function createManualBooking(db: BookingDatabase, uid: string, data: any) {
  return createBooking(db,uid,data,true);
}

export async function manualBookingOptions(db: BookingDatabase, uid: string, d: any) {
  strictKeys(d,['salonId','staffId','serviceIds','appointmentDate']);
  if (!validId(d.salonId) || !validId(d.staffId) || !validDate(d.appointmentDate) || !Array.isArray(d.serviceIds) || d.serviceIds.length<1 || d.serviceIds.length>10 || !d.serviceIds.every(validId) || new Set(d.serviceIds).size!==d.serviceIds.length) invalid();
  try {
    return await db.runTransaction(async tx=>{
      await tx.lockDay(d.salonId,d.appointmentDate);
      const salon = await tx.get('salons',d.salonId);
      if (!salon.exists || salon.data!.ownerUid !== uid || !(await hasOwnerRole(tx,uid))) throw new ApiError('permission-denied','Yalnız öz salonunuzun əl ilə randevu saatlarına baxa bilərsiniz.',403);
      await requireSalonAccess(tx,d.salonId);
      const totals = liveServiceTotals(salon.data!,d.serviceIds);
      const existing = await tx.queryBookings(d.salonId,d.appointmentDate);
      const occupied = new Set<string>();
      for (const b of existing) {
        if (b.status==='cancelled') continue;
        const {start,end}=bookingInterval(b);
        for (const bucket of computeBucketRange(start,end).bucketIndices) occupied.add(buildSlotLockId(d.salonId,String(b.staffId),d.appointmentDate,bucket));
      }
      const slots: string[]=[];
      for (let minute=0;minute<1440;minute+=30) {
        const time=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
        try {
          await executeAtomicBookingTransaction({
            getDoc:async(collection,id)=>{
              const snap=await tx.get(collection,id);
              if(collection==='slotLocks' && occupied.has(id)) return {exists:true,data:snap.data??{}};
              return snap;
            },setDoc:()=>{},createTimestamp:()=>SERVER_TIME,
          },{bookingId:'manual-availability',salonId:d.salonId,customerUid:uid,customerName:'Əl ilə randevu',customerPhone:'+994500000000',requestedStaffId:d.staffId,serviceIds:d.serviceIds,appointmentDate:d.appointmentDate,appointmentTime:time,note:''});
          slots.push(time);
        } catch(e) {
          if (!(e instanceof BookingConflictError) || !['SLOT_ALREADY_BOOKED','INVALID_SCHEDULE','PAST_TIME'].includes(e.code)) throw e;
        }
      }
      return {slots,...totals};
    });
  } catch(e) { return rescheduleError(e); }
}

export async function publicNextAvailability(db: BookingDatabase, input: unknown) {
  strictKeys(input,['day','salonIds']);
  const {day,salonIds} = input as Record<string, unknown>;
  if ((day!=='today'&&day!=='tomorrow')||!Array.isArray(salonIds)||
      !salonIds.length||salonIds.length>8||!salonIds.every(validId)||new Set(salonIds).size!==salonIds.length) invalid();
  const clock=getBakuClock();
  const dateIso=day==='today'?clock.dateIso:addDaysToIsoDate(clock.dateIso,1);

  const slots=await Promise.all(salonIds.map(salonId=>db.runTransaction(tx=>nextAvailableTime(tx,salonId,dateIso,clock))));
  return {dateIso,slots:slots.filter(slot=>slot!==null)};
}

export async function nextAvailableTime(tx:BookingTransaction,salonId:string,dateIso:string,clock=getBakuClock(),cancelledStarts?:number[]) {
    const salon=await tx.get('salons',salonId);
    const raw=salon.data;
    if(!salon.exists||raw?.approvalStatus!=='approved'||raw.isDemo===true)return null;
    try { await requireSalonAccess(tx,salonId); }
    catch(error) { if(error instanceof ApiError&&error.status===402)return null;throw error; }
    const service=Array.isArray(raw.services)?raw.services.find(service=>service?.isActive!==false):undefined;
    if(!service||!validId(service.id))return null;
    try { liveServiceTotals(raw,[service.id]); }
    catch(error) { if(error instanceof ApiError&&error.code==='invalid-argument')return null;throw error; }

    await tx.lockDay(salonId,dateIso);
    const [existing,locks]=await Promise.all([tx.queryBookings(salonId,dateIso),tx.querySlotLockIds(salonId,dateIso)]);
    const occupied=new Set(locks);
    for(const booking of existing){
      if(booking.status==='cancelled')continue;
      let interval;
      try { interval=bookingInterval(booking); }
      catch(error) { if(error instanceof ApiError&&error.code==='failed-precondition')return null;throw error; }
      for(const index of computeBucketRange(interval.start,interval.end).bucketIndices){
        occupied.add(buildSlotLockId(salonId,String(booking.staffId),dateIso,index));
      }
    }

    const firstMinute=dateIso===clock.dateIso?Math.floor(clock.minutesFromMidnight/30)*30+30:0;
    const candidates=cancelledStarts
      ? [...new Set(cancelledStarts)].filter(start=>Number.isInteger(start)&&start>=firstMinute&&start<1440).sort((a,b)=>a-b)
      : Array.from({length:Math.ceil((1440-firstMinute)/30)},(_,i)=>firstMinute+i*30);
    for(const minute of candidates){
      const time=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
      try {
        await executeAtomicBookingTransaction({
          getDoc:async(collection,id)=>collection==='salons'?salon:{exists:occupied.has(id)},
          setDoc:()=>{},createTimestamp:()=>SERVER_TIME,
        },{bookingId:'availability-preview',salonId,customerUid:'availability-preview',customerName:'',customerPhone:'',
          requestedStaffId:null,serviceIds:[service.id],appointmentDate:dateIso,appointmentTime:time,note:'',nowClock:clock});
        return {salonId,time,serviceId:service.id,serviceName:String(service.name??'')};
      } catch(error) {
        if(!(error instanceof BookingConflictError))throw error;
        if(['SLOT_ALREADY_BOOKED','INVALID_SCHEDULE','PAST_TIME'].includes(error.code))continue;
        return null;
      }
    }
    return null;
}
