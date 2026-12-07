import {Button} from './ui/Button.jsx';
import {displayLegacyProfileName} from '../config/brand';
import {formatClock} from '../i18n/core';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import { Reveal } from './Reveal';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { BookingRecord, Salon } from '../types/salon';
import { callBookingApi } from '../services/bookingApi';
import { formatIsoDateAz, getBakuClock } from '../utils/availability';
import { formatDurationAz, formatPriceAzn } from '../utils/salonFilters';

type Quote = {slots:string[];totalPriceAzn:number;totalDurationMinutes:number;serviceNames:string[]};
export function ManualBookingPanel({salons,initialOpen=false}: {salons:Salon[];initialOpen?:boolean}) {
  useSiteLanguage();
  const id=useId();
  const eligible=salons.filter(s=>s.approvalStatus==='approved');
  const [open,setOpen]=useState(initialOpen);
  const [salonId,setSalonId]=useState('');
  const salon=eligible.find(s=>s.id===salonId)??eligible[0];
  const [staffId,setStaffId]=useState('');
  const [serviceIds,setServiceIds]=useState<string[]>([]);
  const [date,setDate]=useState(()=>getBakuClock().dateIso);
  const [time,setTime]=useState('');
  const [name,setName]=useState('');
  const [phone,setPhone]=useState('');
  const [note,setNote]=useState('');
  const [quote,setQuote]=useState<Quote|null>(null);
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState<BookingRecord|null>(null);
  const request=useRef<{signature:string;id:string}|null>(null);
  const servicesKey=JSON.stringify([...serviceIds].sort());
  useEffect(()=>{
    setTime('');setQuote(null);setError('');
    if(!open || success || !salon || !staffId || !serviceIds.length || !date) {setLoading(false);return;}
    let active=true;setLoading(true);
    callBookingApi<Quote>('manual-options',{salonId:salon.id,staffId,serviceIds:JSON.parse(servicesKey),appointmentDate:date})
      .then(result=>{if(active)setQuote(result);})
      .catch(e=>{if(active)setError(e instanceof Error?e.message:tx("booking.m6f7955b47c"));})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[open,success,salon?.id,staffId,servicesKey,date,refresh]);
  const submit=async(e:FormEvent)=>{
    e.preventDefault();if(!salon||!quote||!time||!quote.slots.includes(time)||saving||loading)return;
    if(name.trim().length<2 || phone.trim().length<9){setError(tx("booking.mf1c0bdf266"));return;}
    const data={salonId:salon.id,staffId,serviceIds:JSON.parse(servicesKey),appointmentDate:date,appointmentTime:time,customerName:name.trim(),customerPhone:phone.trim(),note:note.trim(),expectedPriceAzn:quote.totalPriceAzn,expectedDurationMinutes:quote.totalDurationMinutes};
    const signature=JSON.stringify(data);
    if(request.current?.signature!==signature)request.current={signature,id:crypto.randomUUID()};
    setSaving(true);setError('');
    try{setSuccess(await callBookingApi<BookingRecord>('manual-create',{...data,requestId:request.current.id}));}
    catch(e){setError(e instanceof Error?e.message:tx("booking.mea5ed2616c"));}
    finally{setSaving(false);}
  };
  if(!salon)return null;
  const input='block w-full min-w-0 mt-1 p-2 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]';
  return <section aria-label={tx("booking.m850235d4f5")} className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 sm:p-6 space-y-4 sb-panel">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><Reveal as="h2" className="text-lg font-bold text-[color:var(--sb-ink)] sb-heading">{tx("booking.m2bc6419d34")}</Reveal><p className="sb-copy text-xs text-[color:var(--sb-muted)] mt-1">{tx("booking.m571acf6a6c")}</p></div>
      <Button variant="primary" type="button" disabled={saving} onClick={()=>setOpen(v=>!v)} className="disabled:opacity-50">{open?tx("booking.m7c598dce4f"):tx("booking.mb2ecec6803")}</Button>
    </div>
    {open && (success?<div role="status" className="p-4 border border-[#2D6A4F]/30 rounded-[18px] space-y-2">
      <p className="font-semibold text-[color:var(--success)]">{tx("booking.m06e74ca52e")}</p>
      <p className="text-sm text-[color:var(--sb-ink)]">{displayLegacyProfileName(success.customerName)} · {success.salonName} · {success.staffName}</p>
      <p className="text-sm text-[color:var(--sb-muted)]">{formatIsoDateAz(success.appointmentDate).longLabel}, {formatClock(success.appointmentTime)} {" " + tx("booking.m40b01fff60") + " "}{formatPriceAzn(success.totalPriceAzn)}</p>
      <Button variant="secondary" type="button" onClick={()=>{request.current=null;setSuccess(null);setName('');setPhone('');setNote('');setServiceIds([]);setStaffId('');setTime('');setQuote(null);}} className="">{tx("booking.m12bc242011")}</Button>
    </div>:<form onSubmit={e=>void submit(e)} className="space-y-4">
      <fieldset disabled={saving} className="space-y-4 min-w-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label htmlFor={id+'salon'} className="text-xs text-[color:var(--sb-ink)]">{tx("booking.m4e353fada1")}<select aria-label={tx("booking.m4e353fada1")} id={id+'salon'} value={salon.id} onChange={e=>{setSalonId(e.target.value);setStaffId('');setServiceIds([]);}} className={input}>{eligible.map(s=><option key={s.id} value={s.id}><span className="sb-name">{s.name}</span></option>)}</select></label>
          <label htmlFor={id+'staff'} className="text-xs text-[color:var(--sb-ink)]">{tx("booking.m3bb258c8d7")}<select aria-label={tx("booking.m3bb258c8d7")} id={id+'staff'} value={staffId} onChange={e=>setStaffId(e.target.value)} required className={input}><option value="">{tx("booking.m58903d082c")}</option>{salon.staff.filter(m=>m.isActive!==false).map(m=><option key={m.id} value={m.id}>{m.fullName}</option>)}</select></label>
          <label htmlFor={id+'name'} className="text-xs text-[color:var(--sb-ink)]">{tx("booking.m873d57e663")}<input id={id+'name'} value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={80} required className={input}/></label>
          <label htmlFor={id+'phone'} className="text-xs text-[color:var(--sb-ink)]">{tx("booking.m807affe5e5")}<input id={id+'phone'} type="tel" value={phone} onChange={e=>setPhone(e.target.value)} minLength={9} maxLength={30} required className={input}/></label>
        </div>
        <fieldset className="space-y-2 min-w-0"><legend className="text-xs font-semibold text-[color:var(--sb-ink)] mb-2">{tx("booking.mb7bd7bab1e")}</legend>
          {salon.services.filter(s=>s.isActive!==false).map(s=><label key={s.id} className="flex items-start gap-2 text-sm text-[color:var(--sb-ink)]"><input type="checkbox" checked={serviceIds.includes(s.id)} disabled={!serviceIds.includes(s.id)&&serviceIds.length>=10} onChange={e=>setServiceIds(ids=>e.target.checked?[...ids,s.id]:ids.filter(id=>id!==s.id))} className="mt-1 accent-[#392B26]"/><span className="sb-name">{s.name}</span></label>)}
        </fieldset>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label htmlFor={id+'date'} className="text-xs text-[color:var(--sb-ink)]">{tx("booking.m3083ee62eb")}<input id={id+'date'} type="date" min={getBakuClock().dateIso} value={date} required onChange={e=>setDate(e.target.value)} className={input}/></label>
          <label htmlFor={id+'time'} className="text-xs text-[color:var(--sb-ink)]">{tx("booking.mef28dacf99")}<select aria-label={tx("booking.mef28dacf99")} id={id+'time'} value={time} required disabled={loading||!quote?.slots.length} onChange={e=>setTime(e.target.value)} className={input}><option value="">{loading?tx("booking.me038b02133"):tx("booking.mf8c13ae75c")}</option>{quote?.slots.map(t=><option key={t} value={t}>{t}</option>)}</select></label>
        </div>
        {quote && <p className="text-sm font-semibold text-[color:var(--sb-ink)]">{formatPriceAzn(quote.totalPriceAzn)} · {formatDurationAz(quote.totalDurationMinutes)}</p>}
        {quote?.slots.length===0 && <p className="sb-copy text-xs text-[color:var(--sb-muted)]">{tx("booking.m598ea1a273")}</p>}
        <label htmlFor={id+'note'} className="block text-xs text-[color:var(--sb-ink)]">{tx("booking.mece36cd667")}<textarea id={id+'note'} value={note} onChange={e=>setNote(e.target.value)} maxLength={300} className={input}/></label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-[color:var(--danger)]">{systemText(error)}</p>}
      <div data-button-group className="flex flex-wrap gap-3">
        <Button variant="secondary" loading={saving} type="button" disabled={saving||loading||!staffId||!serviceIds.length} onClick={()=>setRefresh(n=>n+1)} className="disabled:opacity-50">{tx("booking.m6b8d594bfb")}</Button>
        <Button variant="primary" loading={saving} type="submit" disabled={saving||loading||!quote||!time} className="disabled:opacity-50">{saving?tx("booking.m0b13029714"):tx("booking.m22ab19ab7d")}</Button>
      </div>
    </form>)}
  </section>;
}
