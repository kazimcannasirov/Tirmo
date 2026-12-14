import {Button} from './ui/Button.jsx';
import {readMigratedStorage,LEGACY_STORAGE_KEYS} from '../utils/storageMigration';
import {formatClock} from '../i18n/core';
import {systemText} from "../i18n/core";
import { i18n } from '../i18n/core';
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Bell, Trash2, X } from 'lucide-react';
import {customerChangeAllowed} from '../utils/cancellationPolicy';
import {isUpcomingEditableBooking} from './RescheduleBookingControl';
import type { BookingRecord } from '../types/salon';
import { buildBookingNotifications, notificationReadKey, parseNotificationReadIds } from '../utils/bookingNotifications';
import { formatIsoDateAz } from '../utils/availability';
import {waitlistBookingHref,type WaitlistEntry} from './BookingWaitlist';

type Props = {uid:string;scope:'owner'|'customer';bookings:BookingRecord[];loading:boolean;error:string|null;onReschedule?:(bookingId:string)=>void;launcher?:boolean;openSlots?:WaitlistEntry[]};
const noOpenSlots:WaitlistEntry[]=[];
const readUpdateEvent = 'tirmo-booking-notifications-change';
function readDismissed(key:string){
  try{return parseNotificationReadIds(localStorage.getItem(key));}catch{return [];}
}
export function BookingNotificationsPanel({uid,scope,bookings,loading,error,onReschedule,launcher=false,openSlots=noOpenSlots}:Props) {
  useSiteLanguage();
  const key = notificationReadKey(uid,scope);
  const trigger=useRef<HTMLButtonElement>(null);
  const menu=useRef<HTMLDivElement>(null);
  const dialogId=useId();
  const titleId=useId();
  const [open,setOpen]=useState(false);
  const dismissedKey=key+':dismissed';
  const [dismissedIds,setDismissedIds]=useState<string[]>(()=>readDismissed(dismissedKey));
  const [undoIds,setUndoIds]=useState<string[]>([]);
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
      const incoming=parseNotificationReadIds(event.newValue);
      if(event.key===dismissedKey){setDismissedIds(incoming);return;}
      if(event.key!==key)return;
      setReadIds(ids=>[...new Set([...ids,...incoming])].slice(-1000));
    };
    const samePage=(event:Event)=>{
      const detail=(event as CustomEvent<{key:string;ids:string[]}>).detail;
      if(detail?.key===key)setReadIds(ids=>[...new Set([...ids,...detail.ids])].slice(-1000));
      if(detail?.key===dismissedKey)setDismissedIds(detail.ids);
    };
    window.addEventListener('focus',focus);window.addEventListener('storage',storage);window.addEventListener(readUpdateEvent,samePage);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',focus);window.removeEventListener('storage',storage);window.removeEventListener(readUpdateEvent,samePage);};
  },[key,dismissedKey]);
  function positionMenu(){
    const button=trigger.current, panel=menu.current;
    if(!button||!panel)return;
    const {right,bottom}=button.getBoundingClientRect();
    const width=Math.min(380,window.innerWidth-24);
    panel.style.left=Math.max(12,Math.min(right-width,window.innerWidth-width-12))+'px';
    panel.style.top=bottom+8+'px';
    panel.style.maxHeight=Math.max(0,Math.min(520,window.innerHeight-bottom-20))+'px';
  }
  useEffect(()=>{
    if(!open)return;
    window.addEventListener('resize',positionMenu);
    window.addEventListener('scroll',positionMenu,true);
    return ()=>{window.removeEventListener('resize',positionMenu);window.removeEventListener('scroll',positionMenu,true);};
  },[open]);
  const notifications=useMemo(()=>{
    const hidden=new Set(dismissedIds);
    const openings=openSlots.flatMap(slot=>{
      const href=waitlistBookingHref(slot);
      return href&&slot.time?[{id:`waitlist:${slot.salonId}:${slot.dateIso}:${slot.time}:${slot.serviceId}`,bookingId:'',href,title:tx('bookingExtras.waitlistOpen',{
        time:formatClock(slot.time),service:slot.serviceName??'',
      }),summary:slot.salonName,appointmentDate:slot.dateIso,appointmentTime:slot.time,atIso:''}]:[];
    });
    return [...openings,...buildBookingNotifications(bookings,uid,scope,now)].filter(item=>!hidden.has(item.id));
  },[i18n.language,bookings,uid,scope,now,dismissedIds,openSlots]);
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
    window.dispatchEvent(new CustomEvent(readUpdateEvent,{detail:{key,ids:next}}));
  };
  function saveDismissed(ids:string[]){
    const next=[...new Set(ids)].slice(-1000);
    setDismissedIds(next);
    try {localStorage.setItem(dismissedKey,JSON.stringify(next));setTemporary(false);}catch{setTemporary(true);}
    window.dispatchEvent(new CustomEvent(readUpdateEvent,{detail:{key:dismissedKey,ids:next}}));
  }
  function dismissAll(){
    const existing=new Set([...dismissedIds,...readDismissed(dismissedKey)]);
    const newlyDismissed=notifications.map(item=>item.id).filter(id=>!existing.has(id));
    setUndoIds(newlyDismissed);
    saveDismissed([...existing,...newlyDismissed]);
  }
  function undoDismiss(){
    const undo=new Set(undoIds);
    saveDismissed([...dismissedIds,...readDismissed(dismissedKey)].filter(id=>!undo.has(id)));
    setUndoIds([]);
  }
  const actions = <div className="tirmo-notification-actions">
        <Button variant="secondary" type="button" disabled={loading||unread===0} onClick={()=>markRead(notifications.map(item=>item.id))}>{tx("booking.m5366086b8e")}</Button>
        <Button variant="danger-ghost" type="button" iconLeft={Trash2} disabled={loading||notifications.length===0} onClick={dismissAll}>{tx('booking.notificationsClear')}</Button>
      </div>;
  const content = <div className="tirmo-notification-content p-4 sm:p-6 space-y-4">
      <p className="sb-copy text-xs text-[color:var(--sb-muted)]">{tx("booking.m76f3f30152")}</p>
      
      {undoIds.length>0&&<div className="tirmo-notification-undo">
        <p role="status">{tx('booking.notificationsCleared')}</p>
        <Button type="button" variant="ghost" onClick={undoDismiss}>{tx('booking.notificationsUndo')}</Button>
      </div>}
      {temporary && <p role="status" className="text-xs text-[color:var(--sb-accent)]">{tx("booking.mc562f4c35a")}</p>}
      {error && <p role="alert" className="text-xs text-[color:var(--danger)]">{tx("booking.m457459356b")}</p>}
      {loading ? <p role="status" className="text-sm text-[color:var(--sb-muted)]">{tx("booking.m57fb443c5b")}</p> : <>
        {notifications.length===0 ? <p className="sb-copy text-sm text-[color:var(--sb-muted)]">{tx("booking.mcb70d97178")}</p> : <>
          <ul className="space-y-3">{notifications.slice(0,visibleCount).map(item=><li key={item.id} className={`p-3 border rounded-[18px] space-y-2 ${readSet.has(item.id)?'border-[color:var(--sb-border)]':'border-[color:var(--sb-border)] bg-[var(--sb-bg)]'}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="text-sm font-semibold text-[color:var(--sb-ink)]">{systemText(item.title)}</p>
              {readSet.has(item.id)?<span className="text-xs text-[color:var(--sb-muted)]">{tx("booking.m9285c67724")}</span>:<Button variant="secondary" type="button" onClick={()=>markRead([item.id])} aria-label={tx("booking.m49a8a577bc", {v0: item.title})} className="">{tx("booking.m08be2bf1fa")}</Button>}
            </div>
            <p className="text-xs text-[color:var(--sb-muted)] break-words">{item.summary}</p>
            <p className="text-xs text-[color:var(--sb-ink)]">{formatIsoDateAz(item.appointmentDate).longLabel} · {formatClock(item.appointmentTime)} {" " + tx("booking.mdfac46c1dd")}</p>
            {'href' in item&&<Button as="a" href={item.href} variant="secondary" onClick={()=>{
              markRead([item.id]);menu.current?.hidePopover();
            }}>{tx('bookingExtras.viewTime')}</Button>}
            {onReschedule&&editableBookingIds.has(item.bookingId)&&<Button variant="secondary" type="button" onClick={()=>{
              markRead([item.id]);
              onReschedule(item.bookingId);
            }}>{tx('booking.m0d00eda451')}</Button>}
          </li>)}</ul>
          {visibleCount<notifications.length && <Button variant="secondary" type="button" onClick={()=>setVisibleCount(n=>n+20)} className="">{tx("booking.mc8a5304587")}</Button>}
        </>}
      </>}
    </div>;
  const label=tx("booking.m1f9d3f3744");
  const countLabel=tx("booking.m2790ba99d3",{v0:unread});
  if(launcher)return <>
    <Button type="button" surface iconOnly variant="ghost" className="tirmo-notification-bell" aria-label={label+" · "+(loading?tx("booking.me038b02133"):countLabel)} aria-haspopup="dialog" aria-expanded={open} aria-controls={dialogId} ref={trigger} popoverTarget={dialogId} onClick={positionMenu}>
      <Bell size={21} aria-hidden="true"/>
      {unread>0&&<span className="tirmo-notification-badge" aria-hidden="true">{unread>99?"99+":unread}</span>}
    </Button>
    <div id={dialogId} ref={menu} popover="auto" role="dialog" className="tirmo-notification-menu" aria-labelledby={titleId} data-lenis-prevent onToggle={event=>setOpen(event.currentTarget.matches(':popover-open'))}>
      <header className="tirmo-notification-header">
        <div><h2 id={titleId}>{label}</h2><p aria-live="polite">{loading?tx("booking.me038b02133"):countLabel}</p></div>
        <Button type="button" variant="ghost" iconOnly iconLeft={X} aria-label={tx("ownerPanel.closeMenu")} onClick={()=>{menu.current?.hidePopover();trigger.current?.focus();}}/>
      </header>
      {content}
      <footer className="tirmo-notification-footer">{actions}</footer>
    </div>
  </>;
  return <details className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] overflow-hidden sb-panel">
    <summary className="cursor-pointer px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 bg-[var(--sb-soft)] text-[color:var(--sb-ink)]">
      <span className="font-bold inline-flex items-center gap-2"><Bell className="w-5 h-5 text-[color:var(--sb-accent)]" aria-hidden="true"/>{tx("booking.m1f9d3f3744")}</span>
      <span role="status" aria-live="polite" className="text-xs font-semibold">{loading?tx("booking.me038b02133"):tx("booking.m2790ba99d3", {v0: unread})}</span>
    </summary>
    {content}
    <footer className="tirmo-notification-footer">{actions}</footer>
  </details>;
}
