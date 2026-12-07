import {Button} from './ui/Button.jsx';
import {displayLegacyProfileName} from '../config/brand';
import {formatClock} from '../i18n/core';
import {systemText} from "../i18n/core";
import { i18n } from '../i18n/core';
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import { useId, useMemo, useState } from 'react';
import type { BookingRecord, StaffMember, StaffTimeOff } from '../types/salon';
import { bookingsAffectedByTimeOff, staffTimeOffOverlaps, validateStaffTimeOff, validTimeOffDate } from '../utils/staffTimeOff';
import { formatIsoDateAz, getBakuClock } from '../utils/availability';

type Props = {
  salonId: string; member: StaffMember; bookings: BookingRecord[];
  bookingsLoading: boolean; bookingsError: string | null; disabled?: boolean;
  onChange: (entries: StaffTimeOff[]) => void;
};
export function StaffTimeOffEditor({salonId,member,bookings,bookingsLoading,bookingsError,disabled,onChange}: Props) {
  useSiteLanguage();
  const id = useId();
  const today = getBakuClock().dateIso;
  const [date,setDate] = useState(today);
  const [allDay,setAllDay] = useState(true);
  const [startTime,setStartTime] = useState('09:00');
  const [endTime,setEndTime] = useState('10:00');
  const [error,setError] = useState('');
  const entries = member.timeOff ?? [];
  const validationError = validateStaffTimeOff(entries);
  const affected = useMemo(() => validationError ? [] : bookingsAffectedByTimeOff(bookings,salonId,member.id,entries).filter(b => b.appointmentDate >= today),[i18n.language, bookings,salonId,member.id,entries,today,validationError]);
  const add = () => {
    setError('');
    if (!validTimeOffDate(date) || date < today) {setError(tx("mySalons.md529a4ab76"));return;}
    const entry: StaffTimeOff = {id:'off-'+crypto.randomUUID(),date,allDay,startTime:allDay?'00:00':startTime,endTime:allDay?'23:59':endTime};
    const next=[...entries,entry];
    const message=validateStaffTimeOff(next);
    if(message){setError(message);return;}
    const start=allDay?0:Number(startTime.slice(0,2))*60+Number(startTime.slice(3));
    const end=allDay?1440:Number(endTime.slice(0,2))*60+Number(endTime.slice(3));
    if(staffTimeOffOverlaps(member,date,start,end)){setError(tx("mySalons.m6c8f39ff05"));return;}
    onChange(next);
  };
  return <section aria-label={tx("mySalons.m5ba98195e5", {v0: member.fullName})} className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-3.5 space-y-3 sb-panel">
    <h5 className="text-sm font-bold text-[color:var(--sb-ink)]">{tx("mySalons.m3ada5c4f6d")}</h5>
    <p className="text-xs text-[color:var(--sb-muted)]">{member.fullName} {" " + tx("mySalons.m20830d1b05")}</p>
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-0 text-xs text-[color:var(--sb-ink)]" htmlFor={id+'date'}>{tx("mySalons.m6838ac8633")}<input id={id+'date'} type="date" min={today} value={date} disabled={disabled} onChange={e=>setDate(e.target.value)} className="block mt-1 w-full min-w-0 p-2 text-sm border border-[color:var(--sb-border)] rounded-[18px] bg-[var(--sb-card)]" />
      </label>
      <label className="inline-flex items-center gap-2 text-xs py-2 text-[color:var(--sb-ink)]"><input type="checkbox" checked={allDay} disabled={disabled} onChange={e=>setAllDay(e.target.checked)} className="accent-[#392B26]" />{tx("mySalons.mf592ac417f")}</label>
      {!allDay && <div className="flex flex-wrap gap-2">
        <label htmlFor={id+'start'} className="text-xs">{tx("mySalons.mcf0f0804fc")}<input id={id+'start'} type="time" value={startTime} disabled={disabled} onChange={e=>setStartTime(e.target.value)} className="block mt-1 p-2 border border-[color:var(--sb-border)] rounded-[18px] bg-[var(--sb-card)]" /></label>
        <label htmlFor={id+'end'} className="text-xs">{tx("mySalons.mb649bea15b")}<input id={id+'end'} type="time" value={endTime} disabled={disabled} onChange={e=>setEndTime(e.target.value)} className="block mt-1 p-2 border border-[color:var(--sb-border)] rounded-[18px] bg-[var(--sb-card)]" /></label>
      </div>}
      <Button variant="primary" type="button" disabled={disabled || !!validationError} onClick={add} className="disabled:opacity-50">{tx("mySalons.mb3584cff2e")}</Button>
    </div>
    {(error || validationError) && <p role="alert" className="text-xs text-[color:var(--danger)]">{error || validationError}</p>}
    {!validationError && (entries.length ? <ul className="space-y-2">{[...entries].sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime)).map(entry=><li key={entry.id} className="flex flex-wrap gap-2 items-center justify-between p-2 border border-[color:var(--sb-border)] rounded-[18px] text-xs text-[color:var(--sb-ink)]">
      <span>{formatIsoDateAz(entry.date).longLabel} · {entry.allDay?tx("mySalons.mf592ac417f"):`${entry.startTime}–${entry.endTime}`}</span>
      <Button variant="danger-ghost" type="button" disabled={disabled} aria-label={tx("mySalons.mbeff5b2626", {v0: entry.date, v1: entry.allDay?tx("mySalons.mdd3f467ffa"):entry.startTime})} onClick={()=>{setError('');onChange(entries.filter(e=>e.id!==entry.id));}} className="disabled:opacity-50">{tx("mySalons.mf698e9b40f")}</Button>
    </li>)}</ul> : <p className="text-xs text-[color:var(--sb-muted)]">{tx("mySalons.me802929958")}</p>)}
    {bookingsLoading && <p role="status" className="text-xs">{tx("mySalons.m8f054687aa")}</p>}
    {bookingsError && <p role="alert" className="sb-copy text-xs text-[color:var(--danger)]">{tx("mySalons.m134301b3fc")}</p>}
    {affected.length>0 && <div role="alert" className="p-3 border border-[color:var(--sb-border)] rounded-[18px] space-y-2 text-xs text-[color:var(--sb-muted)]">
      <p className="font-semibold text-[color:var(--sb-ink)]">{tx("mySalons.m8e301e0194") + " "}{affected.length} {" " + tx("mySalons.m27311cfae1")}</p>
      <ul className="space-y-1">{affected.map(b=><li key={b.id}>{systemText(formatIsoDateAz(b.appointmentDate).shortLabel)}, {formatClock(b.appointmentTime)} · {displayLegacyProfileName(b.customerName)}{b.staffId==='any'?tx("mySalons.m7354c282aa"):''}</li>)}</ul>
      <p>{tx("mySalons.mf1d26b98a0")}</p>
    </div>}
    <p className="sb-copy text-xs text-[color:var(--sb-muted)]">{tx("mySalons.m3f647c55c9")}</p>
  </section>;
}
