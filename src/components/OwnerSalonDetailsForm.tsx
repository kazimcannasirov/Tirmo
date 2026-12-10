import {useState,type FormEvent} from 'react';
import {Button} from './ui/Button.jsx';
import {SalonPhotoManager} from './SalonPhotoManager';
import {SalonCategorySelector} from './SalonCategorySelector';
import {TimeRangeFields} from './TimeRangeFields';
import {tx,systemText} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';
import {validOwnerWorkingHours} from '../utils/ownerDashboard';
import {updateOwnerSalonInFirestore} from '../services/salonService';
import {DEFAULT_WORKING_HOURS,validateSalonRegistrationAll,type SalonEditInput} from '../utils/salonRegistration';
import type {Salon} from '../types/salon';

export function OwnerSalonDetailsForm({salon,onSaved}:{salon:Salon;onSaved:()=>Promise<void>}){
 useSiteLanguage();
 const [name,setName]=useState(salon.name),[address,setAddress]=useState(salon.address),[phone,setPhone]=useState(salon.phone);
 const [categories,setCategories]=useState([...salon.categories]),[unisex,setUnisex]=useState(Boolean(salon.unisex));
 const [hours,setHours]=useState(()=>(salon.workingHours.length?salon.workingHours:DEFAULT_WORKING_HOURS).map(day=>({...day})));
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState(false);
 async function save(event:FormEvent){event.preventDefault();setError('');setSuccess(false);
  if(!validOwnerWorkingHours(hours)){setError(tx('ownerPanel.invalidHours'));return;}
  const input:SalonEditInput={name,categories,unisex,salonType:salon.salonType??(salon.category==='barber'?'barber':'beauty'),tagline:salon.tagline,description:salon.description,city:salon.city,district:salon.district,address,businessPhone:phone,instagramHandle:salon.instagramHandle,coverImageKey:salon.coverImageKey,isOpenNow:salon.isOpenNow,workingHours:hours,services:salon.services.map(s=>({...s}))};
  const validation=validateSalonRegistrationAll(input);
  if(!validation.isValid){setError(Object.values(validation.errors).filter(Boolean).join(' '));return;}
  setBusy(true);try{await updateOwnerSalonInFirestore(salon.id,input);setSuccess(true);await onSaved();}catch(cause){setError(cause instanceof Error?systemText(cause.message):tx('ownerPanel.saveError'));}finally{setBusy(false);}
 }
 return <form className="sk-salon-info-form" noValidate onSubmit={save}><fieldset disabled={busy}><section className="sk-salon-info-main"><header><h2>{tx('design.basicSalonInfo')}</h2><p>{tx('design.basicSalonInfoHint')}</p></header><label>{tx('ownerPanel.salonName')}<input required maxLength={100} value={name} onChange={event=>{setName(event.target.value);setSuccess(false);}}/></label><label>{tx('ownerPanel.address')}<input required maxLength={180} value={address} onChange={event=>{setAddress(event.target.value);setSuccess(false);}}/></label><label>{tx('ownerPanel.phone')}<input required type="tel" maxLength={30} value={phone} onChange={event=>{setPhone(event.target.value);setSuccess(false);}}/></label><details className="sk-category-select"><summary>{tx('emailAccount.category')} · {categories.length}</summary><SalonCategorySelector categories={categories} unisex={unisex} onChange={value=>{setCategories(value.categories);setUnisex(value.unisex);setSuccess(false);}}/></details></section><div className="sk-salon-info-media"><section id="owner-salon-photos" tabIndex={-1} className="sk-salon-media-section"><header><h2>{tx('design.salonPhotos')}</h2><p>{tx('design.salonPhotosHint')}</p></header><SalonPhotoManager salon={salon} initialOpen compact/></section><section id="owner-salon-hours" tabIndex={-1} className="sk-salon-hours-section"><header><h2>{tx('ownerPanel.hours')}</h2><p>{tx('design.salonHoursHint')}</p></header><div className="sk-opening-hours">{hours.map((day,index)=><div key={day.dayLabel} data-closed={Boolean(day.isClosed)}><span>{systemText(day.dayLabel)}</span><TimeRangeFields label={systemText(day.dayLabel)} disabled={busy||day.isClosed} value={day.hours} onChange={value=>{setHours(previous=>previous.map((d,i)=>i===index?{...d,hours:value}:d));setSuccess(false);}}/><label><input type="checkbox" checked={Boolean(day.isClosed)} onChange={event=>{setHours(previous=>previous.map((d,i)=>i===index?{...d,isClosed:event.target.checked}:d));setSuccess(false);}}/>{tx('ownerPanel.closed')}</label></div>)}</div></section></div></fieldset>{error&&<p className="sk-alert" role="alert">{error}</p>}{success&&<p className="sk-success-note" role="status">{tx('ownerPanel.saved')}</p>}<Button variant="primary" type="submit" loading={busy} disabled={busy}>{tx('ownerPanel.save')}</Button></form>;
}
