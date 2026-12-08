import { hasOwnerRole } from './ownerAuthorization';
import { createHash } from 'node:crypto';
import type { BookingDatabase, BookingTransaction } from './firestoreClient';
import { ApiError, SERVER_TIME } from './firebaseRest';
import { EpointGateway } from './epoint';
import { MONTHLY_PRICE_AZN, OWNER_PLANS, isOwnerPlan, oneCalendarMonthAfter, subscriptionState, type SalonSubscription } from '../src/utils/subscriptionPolicy';
const valid=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
function input(d:any,keys:string[]){if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!keys.includes(k))||!valid(d.salonId))throw new ApiError('invalid-argument','Ödəniş sorğusu düzgün deyil.');}
async function owner(tx:BookingTransaction,uid:string,salonId:string){const s=await tx.get('salons',salonId);if(!s.exists||s.data!.ownerUid!==uid||!(await hasOwnerRole(tx,uid)))throw new ApiError('permission-denied','Yalnız salon sahibi üçün icazəlidir.',403);if(s.data!.approvalStatus!=='approved')throw new ApiError('failed-precondition','Əvvəl salon təsdiqlənməlidir.');return s.data!;}
function summary(id:string,data:any){return {orderId:id,status:data.status,redirectUrl:typeof data.redirectUrl==='string'?data.redirectUrl:null};}
export async function createCheckout(db:BookingDatabase,gateway:EpointGateway,uid:string,d:any){
 input(d,['salonId','requestId']);if(!valid(d.requestId))throw new ApiError('invalid-argument','Sorğu identifikatoru düzgün deyil.');
 if(!gateway.configured())throw new ApiError('unavailable','Onlayn ödəniş hələ aktivləşdirilməyib. Merchant hesabı tələb olunur.',503);
 const id='sb-'+createHash('sha256').update(uid+':'+d.salonId+':'+d.requestId).digest('hex');
 const reserved=await db.runTransaction(async tx=>{
 const s=await owner(tx,uid,d.salonId);const access=await tx.get('salonSubscriptions',d.salonId);
 const plan=isOwnerPlan(s.requestedPlan)?s.requestedPlan:null;
 const amountAzn=plan?OWNER_PLANS[plan]:MONTHLY_PRICE_AZN;
 if(typeof access.data?.pendingOrderId==='string'){
 const previous=await tx.get('paymentOrders',access.data.pendingOrderId);
 if(previous.exists&&!['paid','failed'].includes(String(previous.data!.status)))return {created:false as const,id:access.data.pendingOrderId,data:previous.data!};
 }
 const prior=await tx.get('paymentOrders',id);if(prior.exists)return {created:false as const,id,data:prior.data!};
 const data={salonId:d.salonId,ownerUid:uid,status:'creating',amountAzn,...(plan?{plan}:{}),currency:'AZN',transaction:null,redirectUrl:null,createdAt:SERVER_TIME,updatedAt:SERVER_TIME};
 tx.create('paymentOrders',id,data);
 if(access.exists)tx.update('salonSubscriptions',d.salonId,{pendingOrderId:id,updatedAt:SERVER_TIME});else tx.create('salonSubscriptions',d.salonId,{salonId:d.salonId,ownerUid:s.ownerUid,trialStartedAtIso:null,trialEndsAtIso:null,paidUntilIso:null,pendingOrderId:id,createdAt:SERVER_TIME,updatedAt:SERVER_TIME});
 return {created:true as const,id,data};
 },true);
 if(!reserved.created)return summary(reserved.id,reserved.data);
 try{
 const result=await gateway.create(id,reserved.data.amountAzn);
 await db.runTransaction(async tx=>{const order=await tx.get('paymentOrders',id);if(!order.exists)throw new ApiError('not-found','Ödəniş tapılmadı.',404);if(['paid','failed'].includes(String(order.data!.status)))return;
 if(order.data!.transaction&&order.data!.transaction!==result.transaction)throw new ApiError('failed-precondition','Ödəniş identifikatoru uyğun deyil.');
 tx.update('paymentOrders',id,{...result,status:'pending',updatedAt:SERVER_TIME});},true);
 const latest=await db.runTransaction(tx=>tx.get('paymentOrders',id));return summary(id,latest.data);
 }catch{
 // A timeout may occur after Epoint created the transaction. Never recreate it blindly.
 await db.runTransaction(async tx=>{const o=await tx.get('paymentOrders',id);if(o.exists&&o.data!.status==='creating')tx.update('paymentOrders',id,{status:'uncertain',updatedAt:SERVER_TIME});},true);
 return {orderId:id,status:'uncertain',redirectUrl:null};
 }
}
async function applyProviderResult(db:BookingDatabase,orderId:string,transaction:string,success:boolean,amount?:unknown,currency?:unknown){
 if(!valid(orderId)||!transaction||transaction.length>200)throw new ApiError('invalid-argument','Ödəniş identifikatoru düzgün deyil.');
 return db.runTransaction(async tx=>{
 const order=await tx.get('paymentOrders',orderId);if(!order.exists)throw new ApiError('not-found','Ödəniş tapılmadı.',404);const o=order.data!;
 const quoted=o.amountAzn;
 if(typeof quoted!=='number'||!Number.isFinite(quoted)||quoted<=0||o.currency!=='AZN'||(o.transaction&&o.transaction!==transaction)||(amount!==undefined&&Number(amount)!==quoted)||(currency!==undefined&&currency!=='AZN'))throw new ApiError('failed-precondition','Ödəniş məlumatları uyğun deyil.');
 if(o.status==='paid')return {status:'paid'};
 const access=await tx.get('salonSubscriptions',String(o.salonId));
 if(!success){if(o.status!=='failed')tx.update('paymentOrders',orderId,{status:'failed',transaction,updatedAt:SERVER_TIME});return {status:'failed'};}
 const receiptId=createHash('sha256').update('epoint:'+transaction).digest('hex');const receipt=await tx.get('subscriptionPayments',receiptId);
 if(receipt.exists){if(receipt.data!.orderId!==orderId)throw new ApiError('already-exists','Ödəniş artıq işlənib.',409);return {status:'paid'};}
 if(!access.exists)throw new ApiError('failed-precondition','Salon abunə qeydi tapılmadı.');
 const a=access.data!;const start=Math.max(Date.now(),subscriptionState(a as unknown as SalonSubscription).accessUntil);const paidUntilIso=new Date(oneCalendarMonthAfter(start)).toISOString();
 tx.create('subscriptionPayments',receiptId,{salonId:o.salonId,orderId,provider:'epoint',transaction,amountAzn:quoted,...(isOwnerPlan(o.plan)?{plan:o.plan}:{}),currency:'AZN',paidUntilIso,createdAt:SERVER_TIME});
 tx.update('salonSubscriptions',String(o.salonId),{paidUntilIso,...(isOwnerPlan(o.plan)?{paidPlan:o.plan}:{}),...(a.pendingOrderId===orderId?{pendingOrderId:null}:{}),updatedAt:SERVER_TIME});
 tx.update('paymentOrders',orderId,{status:'paid',transaction,updatedAt:SERVER_TIME});return {status:'paid'};
 },true);
}
export async function checkCheckout(db:BookingDatabase,gateway:EpointGateway,uid:string,d:any){
 input(d,['salonId','orderId']);if(!valid(d.orderId))throw new ApiError('invalid-argument','Ödəniş identifikatoru düzgün deyil.');
 const current=await db.runTransaction(async tx=>{await owner(tx,uid,d.salonId);const o=await tx.get('paymentOrders',d.orderId);if(!o.exists||o.data!.salonId!==d.salonId)throw new ApiError('not-found','Ödəniş tapılmadı.',404);return o.data!;});
 if(current.status==='paid'||!current.transaction)return summary(d.orderId,current);
 const result=await gateway.status(String(current.transaction));
 if((result.transaction!==undefined&&result.transaction!==current.transaction)||(result.order_id!==undefined&&result.order_id!==d.orderId)||(result.operation_code!==undefined&&String(result.operation_code)!=='100'))throw new ApiError('failed-precondition','Ödəniş nəticəsi uyğun deyil.');
 if(result.status==='success'||result.status==='failed'||result.status==='error')await applyProviderResult(db,d.orderId,String(current.transaction),result.status==='success',result.amount,result.currency);
 const latest=await db.runTransaction(tx=>tx.get('paymentOrders',d.orderId));return summary(d.orderId,latest.data);
}
export async function processEpointCallback(db:BookingDatabase,gateway:EpointGateway,body:any){
 const data=gateway.verify(body?.data,body?.signature);
 if(data.status!=='success'&&data.status!=='failed')return {received:true};
 if(typeof data.order_id!=='string'||typeof data.transaction!=='string'||data.amount===undefined||(data.operation_code!==undefined&&String(data.operation_code)!=='100'))throw new ApiError('invalid-argument','Ödəniş nəticəsi düzgün deyil.');
 await applyProviderResult(db,data.order_id,data.transaction,data.status==='success',data.amount,data.currency);return {received:true};
}
