import {Button} from './ui/Button.jsx';
import {formatClock} from '../i18n/core';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import { customerChangeAllowed } from '../utils/cancellationPolicy';
import { useEffect, useId, useRef, useState } from 'react';
import type { BookingRecord } from '../types/salon';
import { callBookingApi } from '../services/bookingApi';
import { formatIsoDateAz, getBakuClock } from '../utils/availability';

export function isUpcomingEditableBooking(booking: BookingRecord, now = Date.now()) {
  return (booking.status === 'pending' || booking.status === 'confirmed') &&
    Date.parse(`${booking.appointmentDate}T${booking.appointmentTime}:00+04:00`) > now;
}

export function RescheduleBookingControl({ booking, disabled = false, isOwner = false, openRequest }: { booking: BookingRecord; disabled?: boolean; isOwner?: boolean; openRequest?: number }) {
  useSiteLanguage();
  const id = useId();
  const [open,setOpen] = useState(false);
  const [date,setDate] = useState(booking.appointmentDate);
  const [time,setTime] = useState('');
  const [slots,setSlots] = useState<string[]>([]);
  const [loading,setLoading] = useState(false);
  const [refresh,setRefresh] = useState(0);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [success,setSuccess] = useState(false);
  const clock = getBakuClock();
  const future = isUpcomingEditableBooking(booking);
  const allowed = isOwner || (future && customerChangeAllowed(booking));
  const dateInput = useRef<HTMLInputElement>(null);
  const handledRequest = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (openRequest === undefined || handledRequest.current === openRequest || !future || !allowed || disabled) return;
    handledRequest.current = openRequest;
    setDate(booking.appointmentDate);
    setSuccess(false);
    setOpen(true);
    const frame = requestAnimationFrame(() => dateInput.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [openRequest, future, allowed, disabled, booking.appointmentDate]);

  useEffect(() => {
    if (!open || !date) return;
    let active = true;
    setLoading(true);setSlots([]);setTime('');setError('');
    callBookingApi<{slots:string[];version:number}>('reschedule-options',{bookingId:booking.id,appointmentDate:date})
      .then(result => {
        if (!active) return;
        if (result.version !== (booking.rescheduleVersion ?? 0)) throw Error(tx("booking.m733fcb6de3"));
        setSlots(result.slots);
      })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : tx("booking.m6f7955b47c")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  },[open,date,booking.id,booking.rescheduleVersion,refresh]);

  if (!future) return null;
  if (!allowed) return <p className="text-xs text-[color:var(--sb-muted)] max-w-sm">{tx("booking.mf162d9350f")}</p>;
  const unchanged = date === booking.appointmentDate && time === booking.appointmentTime;
  const submit = async () => {
    if (!time || loading || saving || unchanged) return;
    setSaving(true);setError('');
    try {
      await callBookingApi('reschedule',{bookingId:booking.id,appointmentDate:date,appointmentTime:time,expectedVersion:booking.rescheduleVersion ?? 0});
      setOpen(false);setSuccess(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : tx("booking.mbf8e9bd55f"));
    } finally { setSaving(false); }
  };
  return <div className="sb-reschedule-control space-y-2 text-left" data-open={open||undefined}>
    {!open && <Button variant="secondary" type="button" disabled={disabled} onClick={() => {setDate(booking.appointmentDate);setSuccess(false);setOpen(true);}} className="disabled:opacity-50">{tx("booking.m0d00eda451")}</Button>}
    {success && <p role="status" className="text-xs text-[color:var(--success)]">{tx("booking.m432b121971")}</p>}
    {open && <div className="p-4 space-y-3 border border-[color:var(--sb-border)] rounded-[18px] bg-[var(--sb-bg)] sb-panel">
      <p className="text-sm font-semibold text-[color:var(--sb-ink)] sb-heading-small">{tx("booking.m7d0760eedd")}</p>
      <p className="text-xs text-[color:var(--sb-muted)]">{tx("booking.m843d0683f9") + " "}{systemText(formatIsoDateAz(booking.appointmentDate).shortLabel)}, {formatClock(booking.appointmentTime)}{tx("booking.m5664fc9f24")}</p>
      <label className="block text-xs text-[color:var(--sb-ink)]" htmlFor={id+'-date'}>{tx("booking.m1fc3871560")}</label>
      <input ref={dateInput} id={id+'-date'} type="date" min={clock.dateIso} value={date} disabled={saving} onChange={e => {if(e.target.value && e.target.validity.valid) setDate(e.target.value);}} className="w-full min-w-0 border border-[color:var(--sb-border)] rounded-[18px] p-2 bg-[var(--sb-card)] text-sm" />
      {loading ? <p role="status" className="text-xs">{tx("booking.m01e948bf4b")}</p> : (slots.length > 0 || !error) && <>
        <label className="block text-xs text-[color:var(--sb-ink)]" htmlFor={id+'-time'}>{tx("booking.me7f38d38f3")}</label>
        <select id={id+'-time'} value={time} disabled={saving || slots.length===0} onChange={e=>setTime(e.target.value)} className="w-full border border-[color:var(--sb-border)] rounded-[18px] p-2 bg-[var(--sb-card)] text-sm">
          <option value="">{slots.length ? tx("booking.m3f4e81d308") : tx("booking.m4987558c53")}</option>
          {slots.map(slot=><option key={slot} value={slot}>{slot}{date===booking.appointmentDate && slot===booking.appointmentTime ? tx("booking.m74cd5bf222") : ''}</option>)}
        </select>
      </>}
      {error && <p role="alert" className="text-xs text-[color:var(--danger)]">{systemText(error)}</p>}
      <Button variant="secondary" loading={saving} type="button" disabled={saving || loading} onClick={()=>setRefresh(n=>n+1)} className="underline disabled:opacity-50">{tx("booking.m8b1819dda5")}</Button>
      <div data-button-group className="flex flex-wrap gap-2">
        <Button variant="primary" loading={saving} type="button" disabled={disabled || saving || loading || !time || unchanged} onClick={()=>void submit()} className="disabled:opacity-50">{saving ? tx("booking.m0b13029714") : tx("booking.m5b4f03abce")}</Button>
        <Button variant="ghost" type="button" disabled={saving} onClick={()=>setOpen(false)} className="disabled:opacity-50">{tx("booking.mc1cf914661")}</Button>
      </div>
      <p className="sb-copy text-xs text-[color:var(--sb-muted)]">{tx("booking.m4a25a5d051")}</p>
    </div>}
  </div>;
}
