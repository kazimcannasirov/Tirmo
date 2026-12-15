import {useId, useRef, useState} from 'react';
import {CalendarDays, ChevronDown} from 'lucide-react';
import {activeLanguage, tx} from '../i18n/core';
import {displayCalendarMonth, displayDate, displayDateParts} from '../utils/displayDate';
import {ageFromBirthDate, MAX_REGISTRATION_AGE, MIN_REGISTRATION_AGE} from '../utils/emailRegistration';

const isoDate=(year:number,month:number,day:number)=>`${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
const azWeekdays=['B.e.','Ç.a.','Çər.','C.a.','Cüm.','Şən.','Baz.'];

export function RegistrationBirthDate({value, onChange}:{value:string;onChange:(date:string,age:number)=>void}) {
 const today=new Date();
 const latestYear=today.getFullYear()-MIN_REGISTRATION_AGE;
 const earliestYear=today.getFullYear()-MAX_REGISTRATION_AGE-1;
 const [year,setYear]=useState(latestYear);
 const [month,setMonth]=useState(today.getMonth());
 const [open,setOpen]=useState(false);
 const trigger=useRef<HTMLButtonElement>(null);
 const panelId=useId();
 const language=activeLanguage();
 const format=(date:Date)=>displayDate(date,language,{year:'numeric'});
 const leading=(new Date(Date.UTC(year,month,1)).getUTCDay()+6)%7;
 const days=new Date(Date.UTC(year,month+1,0)).getUTCDate();
 const label=tx('registrationCredentials.birthDate');
 const selected=ageFromBirthDate(value,today)!==undefined?value:'';

 function toggle(){
  if(open){setOpen(false);return;}
  const [selectedYear,selectedMonth]=selected.split('-').map(Number);
  setYear(selectedYear||latestYear);
  setMonth(selectedMonth?selectedMonth-1:today.getMonth());
  setOpen(true);
 }

 function close(){
  setOpen(false);
  trigger.current?.focus({preventScroll:true});
 }

 return <div className="sb-email-field" onKeyDown={event=>{
  if(open&&event.key==='Escape'){event.preventDefault();close();}
 }}>
  <span>{label}</span>
  <button ref={trigger} className="tirmo-birth-trigger" type="button" aria-expanded={open} aria-controls={panelId} onClick={toggle}>
   <CalendarDays size={18} aria-hidden="true"/>
   {selected?format(new Date(`${selected}T00:00:00Z`)):tx('registrationCredentials.selectBirthDate')}
   <ChevronDown className="tirmo-birth-chevron" size={16} aria-hidden="true"/>
  </button>
  <div id={panelId} className="tirmo-birth-calendar" role="group" aria-label={label} hidden={!open}>
   <div className="tirmo-birth-month-year">
    <select aria-label={tx('registrationCredentials.month')} value={month} onChange={event=>setMonth(Number(event.target.value))}>
     {Array.from({length:12},(_,index)=><option key={index} value={index}>{displayCalendarMonth(year,index+1,language).replace(/ \d+$/,'')}</option>)}
    </select>
    <select aria-label={tx('registrationCredentials.year')} value={year} onChange={event=>setYear(Number(event.target.value))}>
     {Array.from({length:latestYear-earliestYear+1},(_,index)=><option key={index} value={latestYear-index}>{latestYear-index}</option>)}
    </select>
   </div>
   <div className="tirmo-birth-days">
    {Array.from({length:7},(_,index)=><span key={index}>{language==='az'?azWeekdays[index]:displayDateParts(new Date(Date.UTC(2024,0,index+1)),language)?.weekdayShort}</span>)}
    {Array.from({length:leading},(_,index)=><span key={`empty-${index}`} aria-hidden="true"/>)}
    {Array.from({length:days},(_,index)=>{
     const day=index+1;
     const date=isoDate(year,month,day);
     const age=ageFromBirthDate(date,today)??-1;
     return <button key={date} type="button" aria-label={format(new Date(Date.UTC(year,month,day)))} aria-pressed={value===date} disabled={age<MIN_REGISTRATION_AGE||age>MAX_REGISTRATION_AGE} onClick={()=>{onChange(date,age);close();}}>{day}</button>;
    })}
   </div>
   <p>{tx('registrationCredentials.minimumAge')}</p>
  </div>
 </div>;
}
