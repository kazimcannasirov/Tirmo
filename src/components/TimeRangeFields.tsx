import { Clock, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';

const parts = (count: number) => Array.from({length: count}, (_, i) => String(i).padStart(2, '0'));
const hours = parts(24);
const minutes = parts(60);

function TimePicker({caption, label, value, disabled, onChange}: {
 caption: string; label: string; value: string; disabled: boolean; onChange: (value: string) => void;
}) {
 const [open, setOpen] = useState(false);
 const [hour, setHour] = useState('00');
 const root = useRef<HTMLDivElement>(null);
 const trigger = useRef<HTMLButtonElement>(null);
 useEffect(() => {
  if (!open) return;
  const close = (event: PointerEvent) => {
   if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
  };
  document.addEventListener('pointerdown', close);
  return () => document.removeEventListener('pointerdown', close);
 }, [open]);
 return <div className="sb-time-picker" ref={root} onKeyDown={event => {
  if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); trigger.current?.focus(); }
 }}>
  <span>{caption}</span>
  <button ref={trigger} type="button" disabled={disabled} aria-label={`${label} — ${caption} ${value}`}
   aria-expanded={open && !disabled} onClick={() => { setHour(value.slice(0, 2) || '00'); setOpen(!open); }}>
   <Clock size={15} aria-hidden="true"/><span>{value || '––:––'}</span><ChevronDown size={14} aria-hidden="true"/>
  </button>
  {open && !disabled && <div className="sb-work-time-popover" role="group" aria-label={caption}>
   <div role="group" aria-label={tx('common.schedule.start') + ' · HH'}>
    {hours.map(item => <button key={item} type="button" aria-label={item + ':––'} aria-pressed={item === hour} onClick={() => setHour(item)}>{item}</button>)}
   </div>
   <div role="group" aria-label={caption + ' · MM'}>
    {minutes.map(item => <button key={item} type="button" aria-label={hour + ':' + item} aria-pressed={value === hour + ':' + item}
     onClick={() => { onChange(hour + ':' + item); setOpen(false); trigger.current?.focus(); }}>{item}</button>)}
   </div>
  </div>}
 </div>;
}
export function TimeRangeFields({value,onChange,disabled=false,label}:{value:string;onChange:(value:string)=>void;disabled?:boolean;label:string}) {
 useSiteLanguage();
 const times=value.split(/[–—-]/).map(part=>part.trim());
 const valid=(time:string|undefined)=>time&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)?time:'';
 const start=valid(times[0]),end=valid(times[1]);
 return <div className="sb-time-range" data-disabled={disabled||undefined}>
  <TimePicker caption={tx('common.schedule.start')} label={label} value={start} disabled={disabled} onChange={time=>onChange(`${time}–${end}`)}/>
  <TimePicker caption={tx('common.schedule.end')} label={label} value={end} disabled={disabled} onChange={time=>onChange(`${start}–${time}`)}/>
 </div>;
}
