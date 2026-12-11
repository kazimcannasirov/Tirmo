import {Button} from './ui/Button.jsx';
import {readMigratedStorage,LEGACY_STORAGE_KEYS} from '../utils/storageMigration';
import {formatClock} from '../i18n/core';
import {systemText} from "../i18n/core";
import { i18n } from '../i18n/core';
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import { useEffect, useMemo, useState } from 'react';
import { Bell } from 'lucide-react';
import {customerChangeAllowed} from '../utils/cancellationPolicy';
import {isUpcomingEditableBooking} from './RescheduleBookingControl';
import type { BookingRecord } from '../types/salon';
import { buildBookingNotifications, notificationReadKey, parseNotificationReadIds } from '../utils/bookingNotifications';
import { formatIsoDateAz } from '../utils/availability';

type Props = {uid:string;scope:'owner'|'customer';bookings:BookingRecord[];loading:boolean;error:string|null;onReschedule?:(bookingId:string)=>void};
export function BookingNotificationsPanel({uid,scope,bookings,loading,error,onReschedule}:Props) {
  useSiteLanguage();
  const key = notificationReadKey(uid,scope);
  const [now,setNow] = useState(Date.now);
  const [visibleCount,setVisibleCount] = useState(20);
  const [temporary,setTemporary] = useState(false);
  const [readIds,setReadIds] = useState<string[]>(()=>{
    try {return parseNotificationReadIds(readMigratedStorage('local',key,LEGACY_STORAGE_KEYS.notifications(uid,scope)));}catch{return [];}
  });
  useEffect(()=>{
    const tick=()=>setNow(Date.now());
    const timer=window.setInterval(tick,30_000);
    const focus=()=>tick();
    const storage=(event:StorageEvent)=>{
      if(event.key!==key) return;
      const incoming=parseNotificationReadIds(event.newValue);
      setReadIds(ids=>[...new Set([...ids,...incoming])].slice(-1000));
    };
    window.addEventListener('focus',focus);window.addEventListener('storage',storage);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',focus);window.removeEventListener('storage',storage);};
  },[key]);
  const notifications=useMemo(()=>buildBookingNotifications(bookings,uid,scope,now),[i18n.language, bookings,uid,scope,now]);
  const readSet=useMemo(()=>new Set(readIds),[i18n.language, readIds]);
  const editableBookingIds=useMemo(()=>new Set(onReschedule?bookings.filter(booking=>
    booking.customerUid===uid&&isUpcomingEditableBooking(booking,now)&&customerChangeAllowed(booking,now)
  ).map(booking=>booking.id):[]),[bookings,now,onReschedule,uid]);
  const unread=notifications.filter(item=>!readSet.has(item.id)).length;
  const markRead=(ids:string[])=>{
    let stored:string[]=[];
    try {stored=parseNotificationReadIds(readMigratedStorage('local',key,LEGACY_STORAGE_KEYS.notifications(uid,scope)));}catch{}
    const next=[...new Set([...stored,...readIds,...ids])].slice(-1000);
    setReadIds(next);
    try {localStorage.setItem(key,JSON.stringify(next));setTemporary(false);}catch{setTemporary(true);}
  };
  return <details className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] overflow-hidden sb-panel">
    <summary className="cursor-pointer px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 bg-[var(--sb-soft)] text-[color:var(--sb-ink)]">
      <span className="font-bold inline-flex items-center gap-2"><Bell className="w-5 h-5 text-[color:var(--sb-accent)]" aria-hidden="true"/>{tx("booking.m1f9d3f3744")}</span>
      <span role="status" aria-live="polite" className="text-xs font-semibold">{loading?tx("booking.me038b02133"):tx("booking.m2790ba99d3", {v0: unread})}</span>
    </summary>
    <div className="p-4 sm:p-6 space-y-4">
      <p className="sb-copy text-xs text-[color:var(--sb-muted)]">{tx("booking.m76f3f30152")}</p>
      
      {temporary && <p role="status" className="text-xs text-[color:var(--sb-accent)]">{tx("booking.mc562f4c35a")}</p>}
      {error && <p role="alert" className="text-xs text-[color:var(--danger)]">{tx("booking.m457459356b")}</p>}
      {loading ? <p role="status" className="text-sm text-[color:var(--sb-muted)]">{tx("booking.m57fb443c5b")}</p> : <>
        {notifications.length===0 ? <p className="sb-copy text-sm text-[color:var(--sb-muted)]">{tx("booking.mcb70d97178")}</p> : <>
          <Button variant="secondary" type="button" disabled={unread===0} onClick={()=>markRead(notifications.map(item=>item.id))} className="disabled:opacity-50">{tx("booking.m5366086b8e")}</Button>
          <ul className="space-y-3">{notifications.slice(0,visibleCount).map(item=><li key={item.id} className={`p-3 border rounded-[18px] space-y-2 ${readSet.has(item.id)?'border-[color:var(--sb-border)]':'border-[color:var(--sb-border)] bg-[var(--sb-bg)]'}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="text-sm font-semibold text-[color:var(--sb-ink)]">{systemText(item.title)}</p>
              {readSet.has(item.id)?<span className="text-xs text-[color:var(--sb-muted)]">{tx("booking.m9285c67724")}</span>:<Button variant="secondary" type="button" onClick={()=>markRead([item.id])} aria-label={tx("booking.m49a8a577bc", {v0: item.title})} className="">{tx("booking.m08be2bf1fa")}</Button>}
            </div>
            <p className="text-xs text-[color:var(--sb-muted)] break-words">{item.summary}</p>
            <p className="text-xs text-[color:var(--sb-ink)]">{formatIsoDateAz(item.appointmentDate).longLabel} · {formatClock(item.appointmentTime)} {" " + tx("booking.mdfac46c1dd")}</p>
            {onReschedule&&editableBookingIds.has(item.bookingId)&&<Button variant="secondary" type="button" onClick={()=>{
              markRead([item.id]);
              onReschedule(item.bookingId);
            }}>{tx('booking.m0d00eda451')}</Button>}
          </li>)}</ul>
          {visibleCount<notifications.length && <Button variant="secondary" type="button" onClick={()=>setVisibleCount(n=>n+20)} className="">{tx("booking.mc8a5304587")}</Button>}
        </>}
      </>}
    </div>
  </details>;
}
