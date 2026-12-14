import {useRef,useState,type FormEvent} from 'react';
import {CalendarOff,X} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {BookingApiError,callBookingApi} from '../services/bookingApi';
import {addDaysToIsoDate,getBakuClock} from '../utils/availability';
import {tx} from '../i18n/core';
import type {Salon} from '../types/salon';

export function OwnerTimeBlock({salon,date,onSaved}:{salon:Salon;date:string;onSaved:()=>Promise<void>}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const request=useRef<{key:string;id:string}|undefined>(undefined);
  const busyRef=useRef(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const staff=salon.staff.filter(member=>member.isActive!==false);
  const today=getBakuClock().dateIso;
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busyRef.current)return;
    const data=Object.fromEntries(new FormData(event.currentTarget));
    if(String(data.startTime)>=String(data.endTime)){
      setError(tx('quickBooking.invalidRange'));return;
    }
    const key=JSON.stringify(data);
    if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
    busyRef.current=true;setBusy(true);setError('');
    try{
      await callBookingApi('block-time',{...data,salonId:salon.id,requestId:request.current.id});
      request.current=undefined;
      dialog.current?.close();
      setMessage(tx('quickBooking.blocked'));
      void onSaved().catch(()=>{});
    }catch(cause){
      const conflict=cause instanceof BookingApiError&&cause.code==='booking/failed-precondition';
      setError(tx(conflict?'quickBooking.conflict':'quickBooking.blockError'));
    }finally{
      busyRef.current=false;setBusy(false);
    }
  }
  return <div>
    <Button variant="secondary" iconLeft={CalendarOff} disabled={!staff.length} onClick={()=>{
      setError('');setMessage('');dialog.current?.showModal();
    }}>{tx('quickBooking.block')}</Button>
    {message&&<p role="status" className="text-sm mt-2">{message}</p>}
    <dialog ref={dialog} className="sk-legal-dialog" aria-label={tx('quickBooking.block')}
      onCancel={event=>{if(busyRef.current)event.preventDefault();}}>
      <div><h2>{tx('quickBooking.block')}</h2>
        <Button iconOnly iconLeft={X} variant="ghost" aria-label={tx('ownerPanel.closeMenu')}
          disabled={busy} onClick={()=>dialog.current?.close()}/>
      </div>
      <form className="grid gap-3 mt-4" onSubmit={submit} key={date}>
        <label className="grid gap-1">{tx('sketch.specialist')}
          <select name="staffId" className="border rounded-lg p-2" required defaultValue={staff[0]?.id}>
            {staff.map(member=><option key={member.id} value={member.id}>{member.fullName}</option>)}
          </select>
        </label>
        <label className="grid gap-1">{tx('sketch.date')}
          <input name="date" type="date" min={today} max={addDaysToIsoDate(today,365)} defaultValue={date>=today?date:today} className="border rounded-lg p-2" required/>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid gap-1 min-w-0">{tx('mySalons.mcf0f0804fc')}<input name="startTime" className="min-w-0 border rounded-lg p-2" type="time" required/></label>
          <label className="grid gap-1 min-w-0">{tx('mySalons.mb649bea15b')}<input name="endTime" className="min-w-0 border rounded-lg p-2" type="time" required/></label>
        </div>
        {error&&<p role="alert">{error}</p>}
        <Button type="submit" variant="primary" loading={busy} disabled={busy}>{tx('quickBooking.block')}</Button>
      </form>
    </dialog>
  </div>;
}
