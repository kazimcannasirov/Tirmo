import {MOTION_CARD_STAGGER} from '../config/motion';
import {Reveal} from './Reveal';
import {CountUp} from './CountUp';
import {ArrowRight,CalendarDays,Users,Bell,Globe,Star,Check} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {BRAND_NAME} from '../config/brand';
import {HOME_COMMUNITY,HOME_SAMPLE_STATS,HOME_SAMPLE_REVIEWS} from '../config/homeCommunity';
import {computeCatalogStats} from '../utils/catalogStats';
import {useSiteLanguage} from '../i18n/react';
import {tx} from '../i18n/core';
import type {AppView,Salon} from '../types/salon';
export function OwnerPromotion({onNavigate}:{onNavigate:(view:AppView)=>void}){
 useSiteLanguage();const icons=[Users,CalendarDays,Bell,Globe];
 return <section id="salon-owners" className="sb-container sb-landing-section sb-static-owner" aria-labelledby="owner-promo-title"><Reveal className="sb-owner-block"><div><p className="sb-eyebrow">{tx('landing.ownerLabel')}</p><h2 id="owner-promo-title">{tx('landing.ownerTitle',{brand:BRAND_NAME})}</h2><ul className="sb-owner-benefits">{icons.map((Icon,i)=><li key={i}><Icon size={22} aria-hidden="true"/><span>{tx('ownerBlocks.benefit'+i)}{i===2&&<small>{tx('popular.comingSoon')}</small>}</span></li>)}</ul><div className="sb-owner-actions"><Button inverse variant="primary" size="lg" iconRight={ArrowRight} onClick={()=>onNavigate({name:'registerSalon'})}>{tx('ownerBlocks.register')}</Button><Button inverse variant="secondary" iconRight={ArrowRight} onClick={()=>onNavigate({name:'ownerDashboard'})}>{tx('home.m883088182d')}</Button></div></div>
 <div className="sb-owner-calendar" aria-label={tx('ownerBlocks.preview')}><div className="sb-owner-calendar-heading"><div><p className="sb-eyebrow">{tx('ownerBlocks.preview')}</p><h3>{tx('ownerBlocks.calendar')}</h3></div><CalendarDays size={24} aria-hidden="true"/></div><div className="sb-owner-calendar-days" aria-hidden="true">{[0,1,2,3,4].map(i=><span className={i===2?'is-selected':''} key={i}>{tx('ownerBlocks.day'+i)}<strong>{18+i}</strong></span>)}</div><ol className="sb-owner-preview-rows">{['10:00','11:30','14:00'].map((time,i)=><li key={time}><time>{time}</time><div><strong>{tx('ownerBlocks.service'+i)}</strong><span><Check size={12} aria-hidden="true"/>{tx('navHero.confirmed')}</span></div></li>)}</ol></div>
 </Reveal></section>;
}
export function HomeCommunity({salons,ready}:{salons:Salon[];ready:boolean}){
 useSiteLanguage();const sample=HOME_COMMUNITY.dataSource==='sample';
 const approved=salons.filter(s=>!s.isDemo&&s.approvalStatus==='approved');const live=computeCatalogStats(approved);
 const stats=sample?HOME_SAMPLE_STATS:[{key:'salons',value:live.salons},{key:'cities',value:live.cities},{key:'services',value:live.services},{key:'staff',value:live.staff}];
 const reviews=sample?HOME_SAMPLE_REVIEWS.map(r=>({id:r.id,rating:r.rating,name:tx(r.nameKey),text:tx(r.textKey)})):approved.flatMap(s=>s.reviews.map(r=>({id:s.id+':'+r.id,rating:r.rating,name:r.authorName,text:r.comment}))).filter(r=>r.text.trim()).slice(0,3);
 const showStats=HOME_COMMUNITY.showStatistics&&(sample||ready),showReviews=HOME_COMMUNITY.showReviews&&(sample||ready)&&reviews.length>0;
 if(!showStats&&!showReviews)return null;
 return <div className="sb-static-community">{showStats&&<section className="sb-container sb-landing-section" aria-labelledby="community-stats-title"><div className="sb-section-heading"><p className="sb-eyebrow">{tx('landing.communityLabel')}</p><Reveal as="h2" id="community-stats-title">{tx('ownerBlocks.statsTitle')}</Reveal>{sample&&<p className="sb-sample-notice">{tx('ownerBlocks.sampleNotice')}</p>}</div><dl className="sb-community-stats">{stats.map((s,i)=><Reveal key={s.key} delay={i*MOTION_CARD_STAGGER}><dt>{tx('ownerBlocks.'+s.key)}</dt><dd><CountUp value={s.value}/></dd></Reveal>)}</dl></section>}
 {showReviews&&<section className="sb-container sb-landing-section" aria-labelledby="community-reviews-title"><div className="sb-section-heading"><Reveal as="h2" id="community-reviews-title">{tx('landing.reviewsTitle')}</Reveal>{sample&&<p className="sb-sample-notice">{tx('ownerBlocks.sampleReviewsNotice')}</p>}</div><div className="sb-community-reviews">{reviews.map((r,i)=><Reveal as="figure" key={r.id} delay={i*MOTION_CARD_STAGGER}><div className="sb-review-stars" aria-label={tx('ownerBlocks.rating',{value:r.rating})}>{[0,1,2,3,4].map(i=><Star size={18} key={i} fill={i<Math.round(r.rating)?'currentColor':'none'} aria-hidden="true"/>)}</div><blockquote>{r.text}</blockquote><figcaption>{r.name}</figcaption></Reveal>)}</div></section>}</div>;
}
