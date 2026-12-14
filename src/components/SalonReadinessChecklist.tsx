import {ArrowRight,CheckCircle2,Circle} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {useSalonPhotos} from '../hooks/useSalonPhotos';
import {validOwnerWorkingHours} from '../utils/ownerDashboard';
import {getPublicActiveServices,getPublicActiveStaff} from '../utils/salonScheduling';
import {tx} from '../i18n/core';
import type {Salon} from '../types/salon';

export type ReadinessSection='photos'|'services'|'staff'|'hours';

export function SalonReadinessChecklist({salon,onOpen}:{salon:Salon;onOpen:(section:ReadinessSection)=>void}){
  const {photos,ready}=useSalonPhotos(salon.id,true);
  const items: Array<{section:ReadinessSection;done:boolean|null}>= [
    {section:'photos',done:ready?Boolean(photos.cover):null},
    {section:'services',done:getPublicActiveServices(salon.services).some(service=>service.priceAzn>0&&service.durationMinutes>0)},
    {section:'staff',done:getPublicActiveStaff(salon.staff).length>0},
    {section:'hours',done:validOwnerWorkingHours(salon.workingHours)},
  ];
  return <section className="sk-white-panel tirmo-readiness" aria-labelledby="tirmo-readiness-title">
    <h2 id="tirmo-readiness-title">{tx('salonReadiness.title')}</h2>
    <p>{tx('salonReadiness.progress',{count:items.filter(item=>item.done).length,total:items.length})}</p>
    <ul>
      {items.map(({section,done})=>{
        const Icon=done?CheckCircle2:Circle;
        return <li key={section} data-complete={done===true}>
          <Icon size={19} aria-hidden="true"/>
          <span>{tx(section==='photos'?'bookingExperience.coverPhoto':'salonReadiness.'+section)}</span>
          <small>{tx(done===null?'salonReadiness.checking':done?'salonReadiness.done':'salonReadiness.missing')}</small>
          {done===false&&<Button variant="secondary" iconRight={ArrowRight} onClick={()=>onOpen(section)}
            aria-label={tx('salonReadiness.edit',{section:tx(section==='photos'?'bookingExperience.coverPhoto':'salonReadiness.'+section)})}>{tx('sketch.edit')}</Button>}
        </li>;
      })}
    </ul>
  </section>;
}
