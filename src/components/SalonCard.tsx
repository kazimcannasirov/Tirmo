import {ScoreBadge} from './RatingControls';
import {reputationScore} from '../utils/reputation';
import {SalonFavoriteButton} from './SalonFavoriteButton';
import {memo,useEffect,useRef,useState} from 'react';
import {ArrowRight,MapPin,Star,Clock,Check,Store} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {Reveal} from './Reveal';
import {SalonCoverImage} from './SalonCoverImage';
import {ImageWithFallback} from './ImageWithFallback';
import {useSalonBookingStatus} from '../hooks/useSalonBookingStatus';
import {useSalonPhotos} from '../hooks/useSalonPhotos';
import {MOTION_CARD_STAGGER} from '../config/motion';
import {formatClock,formatNumber,systemText,tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';
import {formatPriceAzn} from '../utils/salonFilters';
import {salonCategoryLabel} from '../utils/salonCategories';
import {appViewToHash} from '../utils/customerProfile';
import {localizeDemoSalon} from '../data/demoTranslations';
import type {Salon} from '../types/salon';
import type {CatalogSlot} from '../hooks/useCatalogAvailability';
interface Props{nextSlot?:CatalogSlot;salon:Salon;index?:number;staticView?:boolean;showServices?:boolean;discoveryCard?:boolean;backdropOnly?:boolean;onOpenSalon:(slug:string)=>void;}

function DiscoveryCard({salon,onOpenSalon,nextSlot,backdropOnly}:Pick<Props,'salon'|'onOpenSalon'|'nextSlot'|'backdropOnly'>) {
 const card=useRef<HTMLElement>(null);
 const [nearViewport,setNearViewport]=useState(false);
 useEffect(()=>{
  if(backdropOnly)return;
  if(!('IntersectionObserver' in window)){setNearViewport(true);return;}
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){setNearViewport(true);observer.disconnect();}
  },{rootMargin:'250px'});
  if(card.current)observer.observe(card.current);
  return ()=>observer.disconnect();
 },[backdropOnly]);
 const loadCardData=nearViewport&&!backdropOnly;
 const cover=useSalonPhotos(salon.id,false,loadCardData);
 const useGalleryFallback=loadCardData&&(cover.ready||Boolean(cover.error))&&!cover.photos.cover;
 const gallery=useSalonPhotos(salon.id,true,useGalleryFallback);
 const photo=cover.photos.cover||gallery.photos.cover||[1,2,3,4].map(index=>gallery.photos['gallery-'+index]).find(Boolean);
 const ready=Boolean(cover.photos.cover)||gallery.ready;
 const accepting=useSalonBookingStatus(salon.id,loadCardData&&!salon.isDemo&&salon.approvalStatus==='approved');
 const profileHref=appViewToHash({name:'profile',salonSlug:salon.slug});
 const service=salon.services.find(item=>item.isActive!==false);
 const slotService=nextSlot?.serviceId
  ? salon.services.find(item=>item.id===nextSlot.serviceId&&item.isActive!==false)
  : undefined;
 const nextSlotHref=nextSlot?.serviceId&&nextSlot.dateIso&&slotService?appViewToHash({
  name:'profile',salonSlug:salon.slug,initialServiceId:nextSlot.serviceId,initialDateIso:nextSlot.dateIso,initialTime:nextSlot.time,
 }):null;
 const nextSlotContent=nextSlot&&<><Clock size={15} aria-hidden="true"/>
  <span><strong>{tx('nextAvailability.'+nextSlot.day)} {formatClock(nextSlot.time)}</strong>
   {(slotService||nextSlot.serviceName)&&<small>
    {slotService?.name||nextSlot.serviceName}
    {slotService&&Number.isFinite(slotService.priceAzn)&&<> · {formatPriceAzn(slotService.priceAzn)}</>}
   </small>}
  </span>
 </>;
 return <article ref={card} className="tirmo-discovery-card" onClick={event=>{
  if(event.target instanceof Element&&event.target.closest('a,button,input,select,textarea'))return;
  onOpenSalon(salon.slug);
 }}>
  {(photo||ready)&&<div className="tirmo-discovery-photo">{photo?<ImageWithFallback src={photo} alt={salon.name} width={960} height={720} loading="lazy" className="sk-cover-image"/>:<div className="tirmo-salon-photo-placeholder" aria-hidden="true"><Store size={36}/></div>}<div className="tirmo-photo-favorite"><SalonFavoriteButton salonId={salon.id} salonName={salon.name}/></div></div>}
  <div className="tirmo-discovery-card-body">
   <div className="tirmo-discovery-card-top">
    <span>{salon.categories.slice(0,2).map(salonCategoryLabel).join(' · ')}</span>
    {!salon.isDemo&&<span>{salon.reviewCount>0?<><ScoreBadge score={reputationScore(salon.rating)}/> ({formatNumber(salon.reviewCount)})</>:tx('bookingExperience.noReviews')}</span>}
   </div>
   <h2><a href={profileHref}>{salon.name}</a></h2>
   <p>{[...new Set([systemText(salon.city),salon.district].map(part=>part.trim()).filter(Boolean))].join(' · ')}</p>
   {(!nextSlotHref||accepting===false)&&(service||salon.startingPriceAzn>0)&&<div className="tirmo-discovery-card-service">
    {service&&<span>{service.name}</span>}
    {salon.startingPriceAzn>0&&<strong>{tx('salon.cardStartingPrice',{price:formatPriceAzn(salon.startingPriceAzn)})}</strong>}
   </div>}
   {accepting===false&&<p className="tirmo-card-no-photo">{tx('bookingExperience.phoneOnly')}</p>}
   {accepting!==false&&(nextSlotHref?<a className="tirmo-card-next-slot" href={nextSlotHref}>{nextSlotContent}<ArrowRight size={16} aria-hidden="true"/></a>
     :nextSlotContent&&<p className="tirmo-card-next-slot">{nextSlotContent}</p>)}
   <footer>{!photo&&!ready&&<SalonFavoriteButton salonId={salon.id} salonName={salon.name}/>}<Button as="a" href={profileHref} className="tirmo-card-view" variant="secondary" aria-label={tx('salon.mb4f2f1dcea',{v0:salon.name})}>{tx('discoveryRefresh.viewSalon')}</Button></footer>
  </div>
 </article>;
}
export const SalonCard=memo(function SalonCard({salon,index=0,staticView=false,showServices=false,discoveryCard=false,backdropOnly=false,onOpenSalon,nextSlot}:Props){
 useSiteLanguage();salon=localizeDemoSalon(salon);const approved=!salon.isDemo&&salon.approvalStatus==='approved';
 if(discoveryCard)return <DiscoveryCard salon={salon} onOpenSalon={onOpenSalon} nextSlot={nextSlot} backdropOnly={backdropOnly}/>;
 return <Reveal as="article" still={staticView} delay={(index%3)*MOTION_CARD_STAGGER} className="sk-salon-card" onClick={event=>{if(event.target instanceof Element&&event.target.closest('button,a,input'))return;onOpenSalon(salon.slug);}}>
 <Button surface className="sk-card-cover" aria-label={tx('salon.mb4f2f1dcea',{v0:salon.name})} onClick={()=>onOpenSalon(salon.slug)}><SalonCoverImage salonId={salon.id} src={salon.coverImage} alt={salon.name} animateImage={!staticView} className="sk-cover-image"/>{(approved||salon.isDemo)&&<span className={'sk-card-verification'+(salon.isDemo?' is-demo':'')}>{approved&&<Check size={14} aria-hidden="true"/>}{tx(approved?'salon.mb6a53e5068':'salon.mf9e3acee59')}</span>}</Button>
 <div className="sk-card-content"><h2 title={salon.name}>{salon.name}</h2><div className="sk-card-place"><span><MapPin size={13}/>{salon.district}, {systemText(salon.city)}</span><span className="sk-card-rating"><Star size={13}/>{salon.reviewCount>0?formatNumber(salon.rating,{minimumFractionDigits:1,maximumFractionDigits:1}):tx('salon.m5f2b1c3edd')}{salon.reviewCount>0&&<small>({formatNumber(salon.reviewCount)})</small>}</span></div><div className="sk-card-categories">{salon.categories.slice(0,2).map(category=><span key={category}>{salonCategoryLabel(category)}</span>)}{salon.unisex&&<span>{tx('salon.m5a18af6b5d')}</span>}</div>{showServices&&<p className="sk-card-service-list">{salon.services.filter(service=>service.isActive!==false).slice(0,2).map(s=>s.name).join(' · ')}</p>}<div className="sk-card-meta"><span>{tx('salon.cardStartingPrice',{price:formatPriceAzn(salon.startingPriceAzn)})}</span><span><Clock size={12}/>{tx(salon.isOpenNow?'salon.m7056bb8c65':'salon.m208993833f')}</span></div><Button flip variant="primary" iconRight={ArrowRight} className="sk-card-book" aria-label={tx('salon.m296644a9e7',{v0:salon.name})} onClick={()=>onOpenSalon(salon.slug)}><span>{tx('salon.mf08cd23e06')}</span></Button></div></Reveal>;
});
