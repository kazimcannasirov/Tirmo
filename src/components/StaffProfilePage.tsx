import {ArrowLeft,ArrowRight} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {ShareSheet} from './ShareSheet';
import {useSalonPhotos} from '../hooks/useSalonPhotos';
import {useSiteLanguage} from '../i18n/react';
import {systemText,tx} from '../i18n/core';
import {getPublicActiveServices,getPublicActiveStaff} from '../utils/salonScheduling';
import {getQualifiedStaffForServices} from '../utils/availability';
import {appViewToHash,getProfileInitials} from '../utils/customerProfile';
import {formatDurationAz,formatPriceAzn} from '../utils/salonFilters';
import type {AppView,Salon,StaffMember} from '../types/salon';

function StaffAvatar({member,photo}:{member:StaffMember;photo?:string}) {
  return <span className="tirmo-staff-avatar" aria-hidden="true">{photo
    ? <img src={photo} alt="" loading="lazy"/>
    : getProfileInitials(member.fullName).slice(0,1)}</span>;
}

export function StaffProfileLinks({salon,photos}:{salon:Salon;photos:Record<string,string>}) {
  const staff=getPublicActiveStaff(salon.staff);
  if(!staff.length)return null;
  return <section className="sk-white-panel tirmo-staff-list" aria-labelledby="public-staff-title">
    <h2 id="public-staff-title">{tx('staffPublic.team')}</h2>
    <ul>{staff.map(member=><li key={member.id}>
      <a href={appViewToHash({name:'staffProfile',salonSlug:salon.slug,staffId:member.id})}>
        <StaffAvatar member={member} photo={photos['staff-'+member.id]}/>
        <span>{member.fullName}</span><ArrowRight size={16} aria-hidden="true"/>
      </a>
    </li>)}</ul>
  </section>;
}

export function StaffProfilePage({salon,staffId,onNavigate}:{salon:Salon;staffId:string;onNavigate:(view:AppView)=>void}) {
  useSiteLanguage();
  const member=getPublicActiveStaff(salon.staff).find(staff=>staff.id===staffId);
  const {photos}=useSalonPhotos(salon.id,true,Boolean(member));
  const back={name:'profile',salonSlug:salon.slug} as const;
  const services=member?getPublicActiveServices(salon.services).filter(service=>
    getQualifiedStaffForServices(salon,[service]).some(staff=>staff.id===staffId)):[];

  return <div className="sk-page tirmo-staff-profile">
    <Button variant="ghost" iconLeft={ArrowLeft} onClick={()=>onNavigate(back)}>{salon.name}</Button>
    {!member?<h1>{tx('staffPublic.missing')}</h1>:<>
      <header className="sk-white-panel tirmo-staff-header">
        <StaffAvatar member={member} photo={photos['staff-'+member.id]}/>
        <div>
          <h1>{member.fullName}</h1>
          {member.role&&<p>{systemText(member.role)} · {salon.name}</p>}
          {member.bio&&<p className="tirmo-staff-bio">{member.bio}</p>}
        </div>
      </header>
      <section className="sk-white-panel">
        <h2>{tx('staffPublic.services')}</h2>
        {services.length?<ul className="tirmo-staff-services">{services.map(service=><li key={service.id}>
          <span>{service.name}<small>{formatDurationAz(service.durationMinutes)}</small></span>
          <strong>{formatPriceAzn(service.priceAzn)}</strong>
        </li>)}</ul>:<p>{tx('salon.mc3ba5b2edd')}</p>}
        <div className="tirmo-staff-actions">
          <Button variant="primary" iconRight={ArrowRight} disabled={!services.length}
            onClick={()=>onNavigate({...back,initialStaffId:staffId})}>{tx('staffPublic.book',{name:member.fullName})}</Button>
          <ShareSheet url={new URL(appViewToHash({name:'staffProfile',salonSlug:salon.slug,staffId}),window.location.href.split(/[?#]/)[0]).href} title={member.fullName}/>
        </div>
      </section>
    </>}
  </div>;
}
