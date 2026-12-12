import { hasOwnerRole } from './ownerAuthorization';
import { createHash } from 'node:crypto';
import type { BookingDatabase, BookingTransaction } from './firestoreClient';
import { ApiError, SERVER_TIME } from './firebaseRest';
import { TRIAL_DAYS, OWNER_PLANS, MONTHLY_PRICE_AZN, isOwnerPlan, subscriptionState, type SalonSubscription } from '../src/utils/subscriptionPolicy';
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
function validate(d:any,keys:string[]) {
 if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!keys.includes(k))||!id(d.salonId))throw new ApiError('invalid-argument','Sorğu düzgün deyil.');
}
async function requireAdmin(tx:BookingTransaction,uid:string){const a=await tx.get('admins',uid);if(!a.exists||a.data!.active!==true)throw new ApiError('permission-denied','Yalnız aktiv administrator üçün icazəlidir.',403);}
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
function identityKeys(s:any){
 let phone=String(s.businessPhone??s.phone??'').replace(/\D/g,'');
 if(phone.length===10&&phone.startsWith('0'))phone='994'+phone.slice(1);
 if(!/^994\d{9}$/.test(phone))throw new ApiError('failed-precondition','Sınaq üçün salonun Azərbaycan telefon nömrəsini yoxlayın.');
 const address=[s.city,s.district,s.address].map(v=>String(v??'').normalize('NFKC').toLocaleLowerCase('az').replace(/[^\p{L}\p{N}]/gu,'')).join(':');
 if(!s.address||!s.city||!s.district)throw new ApiError('failed-precondition','Sınaq üçün salonun ünvanını yoxlayın.');
 return ['phone-'+hash(phone),'address-'+hash(address)];
}
export async function requireSalonAccess(tx:BookingTransaction,salonId:string){
 const record=await tx.get('salonSubscriptions',salonId);
 if(!record.exists||record.data?.salonId!==salonId||subscriptionState(record.data as unknown as SalonSubscription).accessUntil<=Date.now())throw new ApiError('failed-precondition','Salon hazırda yeni randevu qəbul etmir. Salonla əlaqə saxlayın.',402);
}
function blank(salonId:string,s:any):SalonSubscription{return {salonId,ownerUid:String(s.ownerUid),trialStartedAtIso:null,trialEndsAtIso:null,paidUntilIso:null};}
async function trialData(tx:BookingTransaction,salonId:string,s:any,current:any){
 if(current?.trialStartedAtIso) return {data:current,identities:[] as string[]};
 const keys=identityKeys(s);const used=await Promise.all(keys.map(k=>tx.get('trialIdentities',k)));
 if(used.some(v=>v.exists))throw new ApiError('already-exists','Bu telefon və ya ünvan üzrə sınaq artıq istifadə olunub. Müraciəti yoxlayın; təkrar sınaqsız təsdiq və ya ödənişlə aktivləşdirmə mümkündür.',409);
 const now=Date.now();return {data:{...(current??blank(salonId,s)),ownerUid:s.ownerUid,...(isOwnerPlan(s.requestedPlan)?{trialPlan:s.requestedPlan}:{}),trialStartedAtIso:new Date(now).toISOString(),trialEndsAtIso:new Date(now+TRIAL_DAYS*86400000).toISOString()},identities:keys};
}
export async function salonBookingStatus(db:BookingDatabase,d:any){
 validate(d,['salonId']);
 return db.runTransaction(async tx=>{
  const s=await tx.get('salons',d.salonId);if(!s.exists)throw new ApiError('not-found','Salon tapılmadı.',404);
  const record=await tx.get('salonSubscriptions',d.salonId);
  // Public answer only: whether the salon can take a new online booking right now.
  const accepting=s.data!.approvalStatus==='approved'&&record.exists&&record.data?.salonId===d.salonId&&
   subscriptionState(record.data as unknown as SalonSubscription).accessUntil>Date.now();
  return {accepting};
 });
}
export async function salonAccessInfo(db:BookingDatabase,uid:string,d:any){
 validate(d,['salonId']);return db.runTransaction(async tx=>{
 const s=await tx.get('salons',d.salonId);if(!s.exists)throw new ApiError('not-found','Salon tapılmadı.',404);
 if(s.data!.ownerUid!==uid||!(await hasOwnerRole(tx,uid)))await requireAdmin(tx,uid);
 const record=await tx.get('salonSubscriptions',d.salonId);
 const requestedPlan=isOwnerPlan(s.data!.requestedPlan)?s.data!.requestedPlan:null;
 return {subscription:record.exists?record.data:null,requestedPlan,monthlyPriceAzn:requestedPlan?OWNER_PLANS[requestedPlan]:MONTHLY_PRICE_AZN,trialDays:TRIAL_DAYS,serverNowIso:new Date().toISOString()};
 });
}
export async function approveSalon(db:BookingDatabase,uid:string,d:any){
 validate(d,['salonId','status','startTrial']);if(!['approved','rejected'].includes(d.status)||typeof d.startTrial!=='boolean')throw new ApiError('invalid-argument','Qərar düzgün deyil.');
 return db.runTransaction(async tx=>{
 await requireAdmin(tx,uid);const s=await tx.get('salons',d.salonId);if(!s.exists)throw new ApiError('not-found','Salon tapılmadı.',404);
 const ownerUid=typeof s.data!.ownerUid==='string'?s.data!.ownerUid:'';
 const owner=d.status==='approved'&&id(ownerUid)?await tx.get('users',ownerUid):null;
 if(d.status==='approved'&&(!owner?.exists||owner.data?.uid!==ownerUid||!['customer','salon_owner','admin'].includes(String(owner.data?.role))))throw new ApiError('failed-precondition','Salon sahibinin hesab profili tapılmadı və ya düzgün deyil.',409);
 const current=await tx.get('salonSubscriptions',d.salonId);
 const trial=d.status==='approved'&&d.startTrial?await trialData(tx,d.salonId,s.data!,current.data):null;
 if(d.status==='approved'&&!current.exists&&!trial)tx.create('salonSubscriptions',d.salonId,{...blank(d.salonId,s.data!),createdAt:SERVER_TIME,updatedAt:SERVER_TIME});
 if(trial){
 for(const key of trial.identities)tx.create('trialIdentities',key,{salonId:d.salonId,trialStartedAtIso:trial.data.trialStartedAtIso,createdAt:SERVER_TIME});
 if(current.exists)tx.update('salonSubscriptions',d.salonId,{...trial.data,updatedAt:SERVER_TIME});else tx.create('salonSubscriptions',d.salonId,{...trial.data,createdAt:SERVER_TIME,updatedAt:SERVER_TIME});
 }
 if(owner?.data?.role==='customer')tx.update('users',ownerUid,{role:'salon_owner',updatedAt:SERVER_TIME});
 tx.update('salons',d.salonId,{approvalStatus:d.status,updatedAt:SERVER_TIME});return {success:true};
 },true);
}
export async function startSalonTrial(db:BookingDatabase,uid:string,d:any){
 validate(d,['salonId']);return db.runTransaction(async tx=>{
 await requireAdmin(tx,uid);const s=await tx.get('salons',d.salonId);if(!s.exists||s.data!.approvalStatus!=='approved')throw new ApiError('failed-precondition','Əvvəl salonu təsdiqləyin.');
 const current=await tx.get('salonSubscriptions',d.salonId);const trial=await trialData(tx,d.salonId,s.data!,current.data);
 if(!trial.identities.length)return {success:true};
 for(const key of trial.identities)tx.create('trialIdentities',key,{salonId:d.salonId,trialStartedAtIso:trial.data.trialStartedAtIso,createdAt:SERVER_TIME});
 if(current.exists)tx.update('salonSubscriptions',d.salonId,{...trial.data,updatedAt:SERVER_TIME});else tx.create('salonSubscriptions',d.salonId,{...trial.data,createdAt:SERVER_TIME,updatedAt:SERVER_TIME});
 return {success:true};
 },true);
}
