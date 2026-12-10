import {useEffect,useRef,useState} from 'react';
import {CalendarPlus,CheckCircle2,Clock,Info,MapPin} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {RescheduleBookingControl} from './RescheduleBookingControl';
import {subscribeToCustomerBookings} from '../services/salonService';
import {bookingCalendarEvent} from '../utils/bookingCalendar';
import {BOOKING_STATUS_META} from '../utils/bookingEngine';
import {formatIsoDateAz} from '../utils/availability';
import {formatPriceAzn} from '../utils/salonFilters';
import {formatClock,systemText,tx} from '../i18n/core';
import type {BookingRecord,Salon} from '../types/salon';

export function BookingResultCard({initialBooking,salon,customerUid,onBookings,onReturn}:{
  initialBooking:BookingRecord;salon:Salon;customerUid?:string;onBookings?:()=>void;onReturn:()=>void;
}){
  const [booking,setBooking]=useState(initialBooking);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[]);
  useEffect(()=>{
    if(!customerUid||initialBooking.customerUid!==customerUid)return;
    return subscribeToCustomerBookings(customerUid,rows=>{
      const current=rows.find(row=>row.id===initialBooking.id);
      if(current)setBooking(current);
    });
  },[customerUid,initialBooking.id,initialBooking.customerUid]);
  const pending=booking.status==='pending';
  const StatusIcon=pending?Clock:booking.status==='confirmed'?CheckCircle2:Info;
  const address=[systemText(salon.city),salon.district,salon.address].filter(Boolean).join(', ');
  const calendar=bookingCalendarEvent(booking,address);
  const mapUrl=salon.address?.trim()?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(salon.name+' '+address):null;

  function downloadCalendar(){
    if(!calendar)return;
    const url=URL.createObjectURL(new Blob([calendar],{type:'text/calendar;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='tirmo-randevu.ics';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  return <div className="sk-page sk-confirmed">
    <section className="sk-confirmed-card" aria-labelledby="tirmo-booking-result">
      <div className="sk-confirmed-check" aria-hidden="true"><StatusIcon size={34}/></div>
      <h1 ref={heading} tabIndex={-1} id="tirmo-booking-result" aria-live="polite">
        {pending?tx('bookingFinish.pending'):booking.status==='confirmed'?tx('bookingFinish.confirmed'):systemText(BOOKING_STATUS_META[booking.status].label)}
      </h1>
      {pending&&<p>{tx('bookingFinish.pendingHint')}</p>}
      <dl>
        <div><dt>{tx('sketch.salon')}</dt><dd>{booking.salonName}</dd></div>
        {salon.address&&<div><dt>{tx('ownerPanel.address')}</dt><dd>{address}</dd></div>}
        <div><dt>{tx('sketch.date')}</dt><dd>{formatIsoDateAz(booking.appointmentDate).longLabel}</dd></div>
        <div><dt>{tx('sketch.time')}</dt><dd>{formatClock(booking.appointmentTime)}{booking.endTime&&'–'+formatClock(booking.endTime)}</dd></div>
        <div><dt>{tx('sketch.service')}</dt><dd>{booking.serviceNames.join(' · ')}</dd></div>
        <div><dt>{tx('sketch.specialist')}</dt><dd>{booking.staffName}</dd></div>
        <div><dt>{tx('sketch.price')}</dt><dd>{formatPriceAzn(booking.totalPriceAzn)}</dd></div>
      </dl>
      {onBookings&&<Button variant="primary" fullWidth onClick={onBookings}>{tx('salon.m420c5a78c8')}</Button>}
      <div className="tirmo-booking-result-actions">
        {calendar&&<Button variant="secondary" iconLeft={CalendarPlus} onClick={downloadCalendar}>{tx('bookingFinish.calendar')}</Button>}
        {mapUrl&&<Button as="a" variant="secondary" iconLeft={MapPin} href={mapUrl} target="_blank" rel="noopener noreferrer">{tx('bookingFinish.map')}</Button>}
      </div>
      {customerUid===booking.customerUid&&<RescheduleBookingControl booking={booking}/>}
      <Button variant="ghost" onClick={onReturn}>{tx('salon.m0d17dc0308')}</Button>
    </section>
  </div>;
}
