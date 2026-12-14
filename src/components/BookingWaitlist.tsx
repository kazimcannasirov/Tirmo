import {useEffect,useRef,useState} from 'react';
import {Bell} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {callBookingApi} from '../services/bookingApi';
import {formatIsoDateAz} from '../utils/availability';
import {formatClock,tx} from '../i18n/core';
import {appViewToHash} from '../utils/customerProfile';
import type {AppView} from '../types/salon';

export interface WaitlistEntry {
  salonId:string;dateIso:string;slug:string;salonName:string;
  time:string|null;serviceName:string|null;serviceId:string|null;
}
export const waitlistChangeEvent='tirmo-waitlist-change';
export function waitlistBookingHref(item:WaitlistEntry) {
  if (!item.time || !item.serviceId) return null;
  return appViewToHash({name:'profile',salonSlug:item.slug,initialDateIso:item.dateIso,
    initialServiceId:item.serviceId,initialTime:item.time});
}
interface Props {
  uid?:string;
  selection?:{salonId:string;dateIso:string};
  onNavigate?:(view:AppView)=>void;
}

export function BookingWaitlist({uid,selection,onNavigate}:Props) {
  const [items,setItems]=useState<WaitlistEntry[]|null>(null);
  const [error,setError]=useState(false);
  const [busy,setBusy]=useState(false);
  const request=useRef(0);
  const mutating=useRef(false);
  useEffect(()=>{
    if(!uid)return;
    let loading=false;
    async function load(){
      if(mutating.current||loading)return;
      loading=true;
      const id=++request.current;
      try {
        const rows=await callBookingApi<WaitlistEntry[]>('waitlist',{action:'list'});
        if(request.current===id){setItems(rows);setError(false);}
      } catch {if(request.current===id)setError(true);}
      finally {loading=false;}
    }
    void load();
    const refresh=()=>{if(!document.hidden)void load();};
    const timer=window.setInterval(refresh,60000);
    window.addEventListener('focus',refresh);
    return ()=>{request.current++;window.clearInterval(timer);window.removeEventListener('focus',refresh);};
  },[uid]);

  async function update(action:'join'|'leave',target:{salonId:string;dateIso:string}){
    if(mutating.current)return;
    mutating.current=true;
    const id=++request.current;
    setError(false);setBusy(true);
    try {
      const rows=await callBookingApi<WaitlistEntry[]>('waitlist',{action,salonId:target.salonId,dateIso:target.dateIso});
      if(request.current===id)setItems(rows);
      window.dispatchEvent(new Event(waitlistChangeEvent));
    } catch {if(request.current===id)setError(true);}
    finally {if(request.current===id){mutating.current=false;setBusy(false);}}
  }

  if(selection){
    const watched=items?.find(row=>row.salonId===selection.salonId&&row.dateIso===selection.dateIso);
    const href=watched&&waitlistBookingHref(watched);
    return <div className="sk-white-panel tirmo-waitlist">
      <h3>{tx('bookingExtras.waitlistPanel')}</h3>
      <p>{formatIsoDateAz(selection.dateIso).longLabel}</p>
      {!uid?<Button variant="secondary" iconLeft={Bell} onClick={()=>onNavigate?.({name:'login'})}>{tx('bookingExtras.waitlistSignIn')}</Button>
        :<Button variant="secondary" iconLeft={Bell} disabled={busy} loading={busy}
          onClick={()=>void update(watched?'leave':'join',selection)}>{tx(watched?'bookingExtras.waitlistLeave':'bookingExtras.waitlistJoin')}</Button>}
      {watched&&<p role="status">{watched.time
        ?tx('bookingExtras.waitlistOpen',{time:formatClock(watched.time),service:watched.serviceName??''})
        :tx('bookingExtras.waitlistSaved')}</p>}
      {href&&<Button as="a" href={href} variant="primary">{tx('bookingExtras.viewTime')}</Button>}
      {error&&<p role="alert">{tx('bookingExtras.waitlistError')}</p>}
    </div>;
  }
  return <section className="sk-white-panel tirmo-waitlist" aria-labelledby="tirmo-waitlist-notifications">
    <h2 id="tirmo-waitlist-notifications">{tx('bookingExtras.waitlistTitle')}</h2>
    {error&&<p role="alert">{tx('bookingExtras.waitlistError')}</p>}
    <ul aria-live="polite">{items?.map(item=><li key={item.salonId+':'+item.dateIso}>
      <strong>{item.salonName}</strong>
      <p>{formatIsoDateAz(item.dateIso).longLabel} · {item.time?
        tx('bookingExtras.waitlistOpen',{time:formatClock(item.time),service:item.serviceName??''}):tx('bookingExtras.waitlistSaved')}</p>
      <div className="flex flex-wrap gap-2">
        {waitlistBookingHref(item)&&<Button as="a" href={waitlistBookingHref(item)!} variant="primary">{tx('bookingExtras.viewTime')}</Button>}
        <Button variant="ghost" disabled={busy} onClick={()=>void update('leave',item)}>{tx('bookingExtras.waitlistLeave')}</Button>
      </div>
    </li>)}</ul>
    {!error&&!items?.length&&<p>{tx(items?'bookingExtras.waitlistEmpty':'bookingExtras.waitlistLoading')}</p>}
  </section>;
}
