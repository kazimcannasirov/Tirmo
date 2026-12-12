import {ScoreBadge} from './RatingControls';
import {reputationScore} from '../utils/reputation';
import {SalonFavoriteButton} from './SalonFavoriteButton';
import {memo,useEffect,useRef,useState} from 'react';
import {ArrowRight,MapPin,Star,Clock,Check,ImageOff} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {Reveal} from './Reveal';
import {SalonCoverImage} from './SalonCoverImage';
import {ImageWithFallback} from './ImageWithFallback';
import {useSalonPhotos} from '../hooks/useSalonPhotos';
import {MOTION_CARD_STAGGER} from '../config/motion';
import {formatClock,formatNumber,systemText,tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';
import {formatPriceAzn} from '../utils/salonFilters';
import {salonCategoryLabel} from '../utils/salonCategories';
import {appViewToHash} from '../utils/customerProfile';
import {localizeDemoSalon} from '../data/demoTranslations';
import type {Salon} from '../types/salon';
interface NextSlot{day:'today'|'tomorrow';time:string;serviceName:string;serviceId?:string;dateIso:string}
interface Props{nextSlot?:NextSlot;salon:Salon;index?:number;staticView?:boolean;showServices?:boolean;discoveryCard?:boolean;onOpenSalon:(slug:string)=>void;}

function DiscoveryCard({salon,onOpenSalon,nextSlot}:Pick<Props,'salon'|'onOpenSalon'|'nextSlot'>) {
 const card=useRef<HTMLElement>(null);
 const [nearViewport,setNearViewport]=useState(false);
 useEffect(()=>{
  if(!('IntersectionObserver' in window)){setNearViewport(true);return;}
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){setNearViewport(true);observer.disconnect();}
  },{rootMargin:'250px'});
  if(card.current)observer.observe(card.current);
  return ()=>observer.disconnect();
 },[]);
 const {photos,ready}=useSalonPhotos(salon.id,true,nearViewport);
 const photo=photos.cover || [1,2,3,4].map(index=>photos['gallery-'+index]).find(Boolean);
 const service=salon.services.find(item=>item.isActive!==false);
 const nextSlotHref=nextSlot?.serviceId&&nextSlot.dateIso?appViewToHash({
  name:'profile',salonSlug:salon.slug,initialServiceId:nextSlot.serviceId,initialDateIso:nextSlot.dateIso,
 }):null;
 const nextSlotContent=nextSlot&&<><Clock size={15} aria-hidden="true"/>
  <span><strong>{tx('nextAvailability.'+nextSlot.day)} {formatClock(nextSlot.time)}</strong>{nextSlot.serviceName&&<> · {nextSlot.serviceName}</>}</span>
 </>;
 return <article ref={card} className="tirmo-discovery-card">
  {photo&&<div className="tirmo-discovery-photo"><ImageWithFallback src={photo} alt={salon.name} width={960} height={720} loading="lazy" className="sk-cover-image"/><div className="tirmo-photo-favorite"><SalonFavoriteButton salonId={salon.id} salonName={salon.name}/></div></div>}
  <div className="tirmo-discovery-card-body">
   <div className="tirmo-discovery-card-top">
    <span>{salon.categories.slice(0,2).map(salonCategoryLabel).join(' · ')}</span>
    {!salon.isDemo&&<span><ScoreBadge score={reputationScore(salon.reviewCount>0?salon.rating:undefined)}/> ({formatNumber(salon.reviewCount)})</span>}
   </div>
   <h2><a href={appViewToHash({name:'profile',salonSlug:salon.slug})} onClick={event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    onOpenSalon(salon.slug);
   }}>{salon.name}</a></h2>
   <p>{[systemText(salon.city),salon.district].filter(Boolean).join(' · ')}</p>
   {(service||salon.startingPriceAzn>0)&&<div className="tirmo-discovery-card-service">
    {service&&<span>{service.name}</span>}
    {salon.startingPriceAzn>0&&<strong>{tx('salon.cardStartingPrice',{price:formatPriceAzn(salon.startingPriceAzn)})}</strong>}
   </div>}
   {ready&&!photo&&<p className="tirmo-card-no-photo"><ImageOff size={15} aria-hidden="true"/>{tx('salonPhotoMissing')}</p>}
   {nextSlotHref?<a className="tirmo-card-next-slot" href={nextSlotHref}>{nextSlotContent}</a>
     :nextSlotContent&&<p className="tirmo-card-next-slot">{nextSlotContent}</p>}
   <footer>{!photo&&<SalonFavoriteButton salonId={salon.id} salonName={salon.name}/>}<Button className="tirmo-card-view" variant="secondary" aria-label={tx('salon.mb4f2f1dcea',{v0:salon.name})} onClick={()=>onOpenSalon(salon.slug)}>{tx('discoveryRefresh.viewSalon')}</Button></footer>
  </div>
 </article>;
}
export const SalonCard=memo(function SalonCard({salon,index=0,staticView=false,showServices=false,discoveryCard=false,onOpenSalon,nextSlot}:Props){
 useSiteLanguage();salon=localizeDemoSalon(salon);const approved=!salon.isDemo&&salon.approvalStatus==='approved';
 if(discoveryCard)return <DiscoveryCard salon={salon} onOpenSalon={onOpenSalon} nextSlot={nextSlot}/>;
 return <Reveal as="article" still={staticView} delay={(index%3)*MOTION_CARD_STAGGER} className="sk-salon-card" onClick={event=>{if(event.target instanceof Element&&event.target.closest('button,a,input'))return;onOpenSalon(salon.slug);}}>
 <Button surface className="sk-card-cover" aria-label={tx('salon.mb4f2f1dcea',{v0:salon.name})} onClick={()=>onOpenSalon(salon.slug)}><SalonCoverImage salonId={salon.id} src={salon.coverImage} alt={salon.name} animateImage={!staticView} className="sk-cover-image"/>{(approved||salon.isDemo)&&<span className={'sk-card-verification'+(salon.isDemo?' is-demo':'')}>{approved&&<Check size={14} aria-hidden="true"/>}{tx(approved?'salon.mb6a53e5068':'salon.mf9e3acee59')}</span>}</Button>
 <div className="sk-card-content"><h2 title={salon.name}>{salon.name}</h2><div className="sk-card-place"><span><MapPin size={13}/>{salon.district}, {systemText(salon.city)}</span><span className="sk-card-rating"><Star size={13}/>{salon.reviewCount>0?formatNumber(salon.rating,{minimumFractionDigits:1,maximumFractionDigits:1}):tx('salon.m5f2b1c3edd')}{salon.reviewCount>0&&<small>({formatNumber(salon.reviewCount)})</small>}</span></div><div className="sk-card-categories">{salon.categories.slice(0,2).map(category=><span key={category}>{salonCategoryLabel(category)}</span>)}{salon.unisex&&<span>{tx('salon.m5a18af6b5d')}</span>}</div>{showServices&&<p className="sk-card-service-list">{salon.services.filter(service=>service.isActive!==false).slice(0,2).map(s=>s.name).join(' · ')}</p>}<div className="sk-card-meta"><span>{tx('salon.cardStartingPrice',{price:formatPriceAzn(salon.startingPriceAzn)})}</span><span><Clock size={12}/>{tx(salon.isOpenNow?'salon.m7056bb8c65':'salon.m208993833f')}</span></div><Button flip variant="primary" iconRight={ArrowRight} className="sk-card-book" aria-label={tx('salon.m296644a9e7',{v0:salon.name})} onClick={()=>onOpenSalon(salon.slug)}><span>{tx('salon.mf08cd23e06')}</span></Button></div></Reveal>;
});
