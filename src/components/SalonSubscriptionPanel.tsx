import {Button} from './ui/Button.jsx';
import {formatDate} from '../i18n/core';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import { Reveal } from './Reveal';
import { useCallback, useEffect, useRef, useState } from 'react';
import { callBookingApi, BookingApiError } from '../services/bookingApi';
import { formatPriceAzn } from "../utils/salonFilters";
import { subscriptionReminderDays, subscriptionState, type SalonSubscription } from '../utils/subscriptionPolicy';
type Access = {subscription:(SalonSubscription & {pendingOrderId?:string|null})|null; requestedPlan?:SalonSubscription['trialPlan']|null; monthlyPriceAzn:number; serverNowIso:string; paymentConfigured:boolean};
type Checkout = {orderId:string;status:string;redirectUrl:string|null};
const message=(e:unknown)=>e instanceof BookingApiError?e.message:tx("mySalons.me42cb5d39d");
const date=(n:number)=>formatDate(new Date(n),{day:'numeric',month:'long',year:'numeric',weekday:'long',hour:'2-digit',minute:'2-digit'});
export function SalonSubscriptionPanel({salonId,admin=false,approved=true,onManage}:{salonId:string;admin?:boolean;approved?:boolean;onManage?:()=>void}) {
  useSiteLanguage();
 const noticeOnly=Boolean(onManage);
 const [info,setInfo]=useState<Access|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[order,setOrder]=useState<Checkout|null>(null);
 const [clock,setClock]=useState(Date.now());const offset=useRef(0),request=useRef<string|null>(null),generation=useRef(0);
 const load=useCallback(async()=>{
  const value=await callBookingApi<Access>('salon-access',{salonId});setInfo(value);offset.current=Date.parse(value.serverNowIso)-Date.now();setClock(Date.now()+offset.current);return value;
 },[salonId]);
 useEffect(()=>{const g=++generation.current;setInfo(null);setOrder(null);setError('');request.current=null;
  void callBookingApi<Access>('salon-access',{salonId}).then(value=>{if(g!==generation.current)return;setInfo(value);offset.current=Date.parse(value.serverNowIso)-Date.now();setClock(Date.now()+offset.current);
   if(!admin&&!noticeOnly&&value.paymentConfigured&&value.subscription?.pendingOrderId)void callBookingApi<Checkout>('payment-check',{salonId,orderId:value.subscription.pendingOrderId}).then(o=>{if(g!==generation.current)return;setOrder(o);if(o.status==='paid')void load().catch(e=>setError(message(e)));}).catch(e=>{if(g===generation.current)setError(message(e));});
  }).catch(e=>{if(g===generation.current)setError(message(e));});
  const tick=()=>setClock(Date.now()+offset.current);const timer=window.setInterval(tick,30000);window.addEventListener('focus',tick);
  return()=>{generation.current++;window.clearInterval(timer);window.removeEventListener('focus',tick);};
 },[salonId,admin,load,noticeOnly]);
 async function act(kind:'trial'|'pay'|'check'|'owner-role'){
  setBusy(true);setError('');try{
   if(kind==='owner-role')await callBookingApi('salon-approval',{salonId,status:'approved',startTrial:false});
   else if(kind==='trial')await callBookingApi('salon-trial',{salonId});
   else if(kind==='check'&&order){const checked=await callBookingApi<Checkout>('payment-check',{salonId,orderId:order.orderId});setOrder(checked);if(['paid','failed'].includes(checked.status))request.current=null;}
   else if(kind==='pay'){
    request.current??=crypto.randomUUID();const next=await callBookingApi<Checkout>('payment-create',{salonId,requestId:request.current});setOrder(next);
    if(next.status==='paid'||next.status==='failed')request.current=null;
    if(next.status==='pending'&&next.redirectUrl){window.location.assign(next.redirectUrl);return;}
   }
   await load();
  }catch(e){setError(message(e));}finally{setBusy(false);}
 }
 const price=info ? formatPriceAzn(info.monthlyPriceAzn) : '';
 const state=subscriptionState(info?.subscription??null,clock);
 const days=subscriptionReminderDays(state.accessUntil,clock);
 if(onManage){
  if(!info||(!days&&state.status!=='expired'))return null;
  const plan=info.requestedPlan?'Salonum '+(info.requestedPlan==='lite'?'Lite':'Pro'):tx('ownerReminder.currentPlan');
  const title=state.status==='expired'?'ownerReminder.expired':state.status==='trial'?'ownerReminder.trial':'ownerReminder.active';
  return <section className="tirmo-subscription-reminder" aria-label={tx('ownerReminder.manage')}>
    <div>
      <h2>{tx(title,{days})}</h2>
      <p>{plan} · {tx('ownerPlans.plannedPrice',{price})}</p>
      {state.accessUntil>0&&<p>{tx('ownerReminder.endsAt',{date:date(state.accessUntil)})}</p>}
      {state.status==='expired'&&<p>{tx('mySalons.mcedc21d233')}</p>}
    </div>
    <Button variant="secondary" onClick={onManage}>{tx('ownerReminder.manage')}</Button>
  </section>;
 }
 const label={unconfigured:tx("mySalons.m989bda86b0"),trial:tx("mySalons.m77bd2c7fe1"),active:tx("mySalons.m47c4bfada6"),expired:tx("mySalons.ma99a3c1ee5")}[state.status];
 const button='px-4 py-2 text-sm rounded-[18px] border border-[color:var(--sb-border)] disabled:opacity-50';
 return <section aria-label={tx("mySalons.m27fd894200")} className="m-4 sm:m-6 p-4 sm:p-5 rounded-[18px] border border-[color:var(--sb-border)] bg-[var(--sb-soft)] text-[color:var(--sb-ink)] space-y-3">
  <div className="flex flex-wrap justify-between gap-2"><Reveal as="h3" className="font-semibold">{tx("mySalons.m6801e2d425")}</Reveal>{info&&<span className="text-sm">{tx("ownerPlans.plannedPrice",{price})}</span>}</div>
  {!info&&!error&&<p role="status" className="text-sm">{tx("mySalons.m02a3c47b1a")}</p>}
  {info&&<><p className="font-medium">{systemText(label)}</p>{state.accessUntil>0&&<p className="text-sm">{state.status==='expired'?tx("mySalons.m5ab26fb8db"):tx("mySalons.m48dae49c17")}: {date(state.accessUntil)} {" " + tx("mySalons.m2d3613e871")}</p>}
   {state.status==='trial'&&<p className="text-sm">{tx("mySalons.mcc14302965") + " "}{Math.ceil((state.accessUntil-clock)/86400000)} {" " + tx("mySalons.md90e10985b")}</p>}
   <p className="sb-copy text-sm text-[color:var(--sb-muted)]">{tx("mySalons.mcedc21d233")}</p>
   {admin&&approved&&!info.subscription?.trialStartedAtIso&&<Button loading={busy} type="button" className={button} disabled={busy} onClick={()=>void act('trial')}>{tx("mySalons.m1e9097b9f3")}</Button>}
   {info.requestedPlan&&<p className="text-sm">Salonum {info.requestedPlan==='lite'?'Lite':'Pro'}</p>}
   {!admin&&approved&&(info.paymentConfigured?<div className="space-y-2">
    <p className="sb-copy text-sm">{tx("mySalons.m27bbbdddee")}</p>
    {(!order||['paid','failed'].includes(order.status))&&<Button loading={busy} type="button" className={button+' bg-[var(--sb-black)] text-white'} disabled={busy} onClick={()=>void act('pay')}>{tx("ownerPlans.pay",{price})}</Button>}
    {order&&<div className="space-y-2"><p role="status" className="text-sm">{order.status==='paid'?tx("mySalons.md80bd5b9f9"):order.status==='failed'?tx("mySalons.mdfc3ad44f1"):order.status==='uncertain'?tx("mySalons.m3449cd6e12"):tx("mySalons.m83806b70a4")}</p>
     {order.status==='pending'&&order.redirectUrl&&<a className={button+' inline-block'} href={order.redirectUrl}>{tx("mySalons.me128abbbfb")}</a>}
     {!['paid','failed'].includes(order.status)&&<Button loading={busy} type="button" className={button} disabled={busy} onClick={()=>void act('check')}>{tx("mySalons.m834309776e")}</Button>}
    </div>}
   </div>:<p className="text-sm">{tx("mySalons.m255d336603")}</p>)}
  </>}
  {admin&&approved&&<Button loading={busy} type="button" className={button} disabled={busy} onClick={()=>void act('owner-role')}>{tx("mySalons.syncOwnerRole")}</Button>}
  {error&&<p role="alert" className="text-sm text-[color:var(--danger)]">{systemText(error)}</p>}
  <Button loading={busy} type="button" className={button} disabled={busy} onClick={()=>{setBusy(true);setError('');void load().catch(e=>setError(message(e))).finally(()=>setBusy(false));}}>{busy?tx("mySalons.mb497d3de94"):tx("mySalons.mda261c58b2")}</Button>
 </section>;
}
