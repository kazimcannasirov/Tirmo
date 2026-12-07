import {memo,useEffect,useRef,useState} from 'react';
import {ArrowRight,MapPin,Star,Clock,Check} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {Reveal} from './Reveal';
import {SalonCoverImage} from './SalonCoverImage';
import {ImageWithFallback} from './ImageWithFallback';
import {useSalonPhotos} from '../hooks/useSalonPhotos';
import {MOTION_CARD_STAGGER} from '../config/motion';
import {formatNumber,systemText,tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';
import {formatPriceAzn} from '../utils/salonFilters';
import {salonCategoryLabel} from '../utils/salonCategories';
import {localizeDemoSalon} from '../data/demoTranslations';
import type {Salon} from '../types/salon';
interface Props{salon:Salon;index?:number;staticView?:boolean;showServices?:boolean;discoveryCard?:boolean;onOpenSalon:(slug:string)=>void;}

function DiscoveryCard({salon,onOpenSalon}:{salon:Salon;onOpenSalon:Props['onOpenSalon']}) {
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
 return <article ref={card} className="tirmo-discovery-card">
  {photo&&<div className="tirmo-discovery-photo"><ImageWithFallback src={photo} alt={salon.name} width={960} height={720} loading="lazy" className="sk-cover-image"/></div>}
  <div className="tirmo-discovery-card-body">
   <div className="tirmo-discovery-card-top">
    <span>{salon.categories.slice(0,2).map(salonCategoryLabel).join(' · ')}</span>
    {salon.reviewCount>0&&<span><Star size={13} aria-hidden="true"/> {formatNumber(salon.rating,{maximumFractionDigits:1})} ({formatNumber(salon.reviewCount)})</span>}
   </div>
   <h2>{salon.name}</h2>
   <p>{[systemText(salon.city),salon.district].filter(Boolean).join(' · ')}</p>
   {service&&<div className="tirmo-discovery-card-service"><span>{service.name}</span><strong>{formatPriceAzn(service.priceAzn)}</strong></div>}
   {ready&&!photo&&<p>{tx('salonPhotoMissing')}</p>}
   <footer><Button variant="secondary" aria-label={tx('salon.mb4f2f1dcea',{v0:salon.name})} onClick={()=>onOpenSalon(salon.slug)}>{tx('discoveryRefresh.viewSalon')}</Button></footer>
  </div>
 </article>;
}
export const SalonCard=memo(function SalonCard({salon,index=0,staticView=false,showServices=false,discoveryCard=false,onOpenSalon}:Props){
 useSiteLanguage();salon=localizeDemoSalon(salon);const approved=!salon.isDemo&&salon.approvalStatus==='approved';
 if(discoveryCard)return <DiscoveryCard salon={salon} onOpenSalon={onOpenSalon}/>;
 return <Reveal as="article" still={staticView} delay={(index%3)*MOTION_CARD_STAGGER} className="sk-salon-card" onClick={event=>{if(event.target instanceof Element&&event.target.closest('button,a,input'))return;onOpenSalon(salon.slug);}}>
 <Button surface className="sk-card-cover" aria-label={tx('salon.mb4f2f1dcea',{v0:salon.name})} onClick={()=>onOpenSalon(salon.slug)}><SalonCoverImage salonId={salon.id} src={salon.coverImage} alt={salon.name} animateImage={!staticView} className="sk-cover-image"/>{(approved||salon.isDemo)&&<span className={'sk-card-verification'+(salon.isDemo?' is-demo':'')}>{approved&&<Check size={14} aria-hidden="true"/>}{tx(approved?'salon.mb6a53e5068':'salon.mf9e3acee59')}</span>}</Button>
 <div className="sk-card-content"><h2 title={salon.name}>{salon.name}</h2><div className="sk-card-place"><span><MapPin size={13}/>{salon.district}, {systemText(salon.city)}</span><span className="sk-card-rating"><Star size={13}/>{salon.reviewCount>0?formatNumber(salon.rating,{minimumFractionDigits:1,maximumFractionDigits:1}):tx('salon.m5f2b1c3edd')}{salon.reviewCount>0&&<small>({formatNumber(salon.reviewCount)})</small>}</span></div><div className="sk-card-categories">{salon.categories.slice(0,2).map(category=><span key={category}>{salonCategoryLabel(category)}</span>)}{salon.unisex&&<span>{tx('salon.m5a18af6b5d')}</span>}</div>{showServices&&<p className="sk-card-service-list">{salon.services.filter(service=>service.isActive!==false).slice(0,2).map(s=>s.name).join(' · ')}</p>}<div className="sk-card-meta"><span>{tx('salon.cardStartingPrice',{price:formatPriceAzn(salon.startingPriceAzn)})}</span><span><Clock size={12}/>{tx(salon.isOpenNow?'salon.m7056bb8c65':'salon.m208993833f')}</span></div><Button variant="primary" iconRight={ArrowRight} className="sk-card-book" aria-label={tx('salon.m296644a9e7',{v0:salon.name})} onClick={()=>onOpenSalon(salon.slug)}><span>{tx('salon.mf08cd23e06')}</span></Button></div></Reveal>;
});
