import {useEffect,useState} from 'react';
import {BookingNotificationsPanel} from './BookingNotificationsPanel';
import {subscribeToCustomerBookings,subscribeToOwnerBookings} from '../services/salonService';
import type {BookingRecord} from '../types/salon';
import {callBookingApi} from '../services/bookingApi';
import {waitlistChangeEvent,type WaitlistEntry} from './BookingWaitlist';

type Props={uid:string;scope:'customer'|'owner'};

export function BookingNotificationBell({uid,scope}:Props) {
 const [state,setState]=useState<{bookings:BookingRecord[];loading:boolean;error:string|null}>({
  bookings:[],loading:true,error:null,
 });
 const [openSlots,setOpenSlots]=useState<WaitlistEntry[]>([]);
 useEffect(()=>{
  if(scope!=='customer')return;
  let revision=0;
  async function refresh(){
   if(document.hidden)return;
   const current=++revision;
   try{
    const items=await callBookingApi<WaitlistEntry[]>('waitlist',{action:'list'});
    if(current===revision)setOpenSlots(items.filter(item=>item.time&&item.serviceId));
   }catch{/* Booking notifications remain available independently. */}
  }
  void refresh();
  const timer=window.setInterval(refresh,60000);
  window.addEventListener('focus',refresh);
  window.addEventListener(waitlistChangeEvent,refresh);
  return()=>{
   revision++;
   window.clearInterval(timer);
   window.removeEventListener('focus',refresh);
   window.removeEventListener(waitlistChangeEvent,refresh);
  };
 },[scope,uid]);
 useEffect(()=>{
  let live=true;
  const subscribe=scope==='owner'?subscribeToOwnerBookings:subscribeToCustomerBookings;
  const unsubscribe=subscribe(uid,bookings=>{
   if(live)setState({bookings,loading:false,error:null});
  },()=>{
   if(live)setState(previous=>({...previous,loading:false,error:'unavailable'}));
  });
  return ()=>{live=false;unsubscribe();};
 },[scope,uid]);

 return <BookingNotificationsPanel uid={uid} scope={scope} launcher {...state} openSlots={openSlots}/>;
}
