import {useEffect,useState} from 'react';
import {MoreHorizontal} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {RescheduleBookingControl} from './RescheduleBookingControl';
import {BOOKING_STATUS_META} from '../utils/bookingEngine';
import {canMarkBookingNoShow} from '../utils/bookingNoShow';
import {formatPriceAzn} from '../utils/salonFilters';
import {tx,systemText,formatClock,formatDate} from '../i18n/core';
import type {BookingRecord,BookingStatus} from '../types/salon';
export function SketchOwnerBookings({rows,updating,onStatus,showDate=false}:{rows:BookingRecord[];updating:string|null;onStatus:(booking:BookingRecord,status:BookingStatus)=>Promise<void>;showDate?:boolean}){
 const [noShow,setNoShow]=useState<string|null>(null);
 useEffect(()=>{const close=(event:PointerEvent)=>{if(event.target instanceof Element&&!event.target.closest('.sk-row-actions'))document.querySelectorAll<HTMLDetailsElement>('.sk-row-actions[open]').forEach(item=>item.open=false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[]);
 return <div className="sk-owner-booking-table"><table><thead><tr>{['time','customer','service','specialist','status','price','actions'].map(key=><th scope="col" key={key}>{tx('sketch.'+key)}</th>)}</tr></thead><tbody>{rows.map(booking=><tr key={booking.id} className={'sk-agenda-row is-'+booking.status}>
  <td className="sk-agenda-time" data-label={tx('sketch.time')}><time>{formatClock(booking.appointmentTime)}</time>{booking.endTime&&<small>{formatClock(booking.endTime)}</small>}{showDate&&<small>{formatDate(new Date(booking.appointmentDate+'T12:00:00+04:00'),{day:'numeric',month:'short'})}</small>}</td>
  <td className="sk-agenda-client" data-label={tx('sketch.customer')}><strong>{booking.customerName}</strong><a className="sk-table-phone" href={'tel:'+booking.customerPhone.replace(/[^+\d]/g,'')}>{booking.customerPhone}</a></td>
  <td className="sk-agenda-service" data-label={tx('sketch.service')}>{booking.serviceNames.join(' · ')}</td>
  <td className="sk-agenda-staff" data-label={tx('sketch.specialist')}>{booking.staffName}</td>
  <td className="sk-agenda-status" data-label={tx('sketch.status')}><span className={'sk-status '+booking.status}>{systemText(BOOKING_STATUS_META[booking.status].label)}</span></td>
  <td className="tirmo-agenda-price" data-label={tx('sketch.price')}>{formatPriceAzn(booking.totalPriceAzn)}</td>
  <td className="sk-agenda-actions" data-label={tx('sketch.actions')}><div className="sk-booking-actions">
   {booking.status==='pending'&&<Button variant="primary" disabled={updating!==null} loading={updating===booking.id} onClick={()=>void onStatus(booking,'confirmed')}>{tx('booking.m66c7d89c60')}</Button>}
   {booking.status==='confirmed'&&<Button variant="primary" disabled={updating!==null} loading={updating===booking.id} onClick={()=>void onStatus(booking,'completed')}>{tx('design.complete')}</Button>}
   <details className="sk-row-actions" onToggle={event=>{if(event.currentTarget.open)document.querySelectorAll<HTMLDetailsElement>('.sk-row-actions[open]').forEach(item=>{if(item!==event.currentTarget)item.open=false;});}} onKeyDown={event=>{if(event.key==='Escape'){event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();event.stopPropagation();}}}><summary aria-label={tx('design.moreActions')+' · '+booking.customerName}><MoreHorizontal size={20} aria-hidden="true"/></summary><div>
    <RescheduleBookingControl booking={booking} disabled={updating!==null}/>
    {(booking.status==='pending'||booking.status==='confirmed')&&<Button variant="danger-ghost" disabled={updating!==null} loading={updating===booking.id} onClick={()=>void onStatus(booking,'cancelled')}>{tx('common.m94727eacbd')}</Button>}
    {canMarkBookingNoShow(booking,Date.now())&&(noShow===booking.id?<><p>{tx('booking.m20c8c02462')}</p><Button variant="danger" disabled={updating!==null} loading={updating===booking.id} onClick={()=>{setNoShow(null);void onStatus(booking,'no_show');}}>{tx('booking.m20c8c02462')}</Button><Button variant="ghost" onClick={()=>setNoShow(null)}>{tx('emailAccount.back')}</Button></>:<Button variant="secondary" disabled={updating!==null} onClick={()=>setNoShow(booking.id)}>{systemText(BOOKING_STATUS_META.no_show.label)}</Button>)}
    {!['pending','confirmed'].includes(booking.status)&&<p className="sk-muted">{systemText(BOOKING_STATUS_META[booking.status].label)}</p>}
   </div></details>
  </div></td>
 </tr>)}</tbody></table></div>;
}
