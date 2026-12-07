import {MOTION_CARD_STAGGER} from '../config/motion';
import {Reveal} from './Reveal';
import {ArrowRight,Scissors,Sparkles,Hand,HeartHandshake,Flower2,Brush,Store,CalendarDays,Check} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {useSiteLanguage} from '../i18n/react';
import {tx} from '../i18n/core';
import type {AppView,SalonCategory} from '../types/salon';
const categories:{key:string;category:SalonCategory;query?:string;icon:typeof Scissors}[]=[
 {key:'barber',category:'barber',icon:Scissors},
 {key:'beauty',category:'womens-hair',icon:Sparkles},
 {key:'nails',category:'nails',icon:Hand},
 {key:'massage',category:'spa',query:'masaj',icon:HeartHandshake},
 {key:'spa',category:'spa',icon:Flower2},
 {key:'makeup',category:'makeup-bridal',icon:Brush},
];
const stepIcons=[Store,CalendarDays,Check];
/** Display-only home sections. Existing directory route and canonical categories stay unchanged. */
export function HomeDiscovery({onNavigate}:{onNavigate:(view:AppView)=>void}){
 useSiteLanguage();
 return <div className="sb-static-discovery">
  <section className="sb-container sb-landing-section" aria-labelledby="category-title">
   <div className="sb-section-heading"><p className="sb-eyebrow">{tx('discovery.eyebrow')}</p><Reveal as="h2" id="category-title">{tx('discovery.title')}</Reveal></div>
   <div className="sb-discovery-grid">{categories.map(({key,category,query,icon:Icon},i)=><Reveal key={key} delay={(i%6)*MOTION_CARD_STAGGER}><Button surface type="button" className="sb-discovery-card" onClick={()=>onNavigate({name:'directory',initialCategory:category,initialQuery:query??''})}><span className="sb-discovery-icon"><Icon size={26} strokeWidth={1.7} aria-hidden="true"/></span><span>{tx('discovery.'+key)}</span><ArrowRight className="sb-category-arrow" size={20} aria-hidden="true"/></Button></Reveal>)}</div>
  </section>
  <section id="how-it-works" className="sb-discovery-how" aria-labelledby="how-it-works-heading"><div className="sb-container sb-landing-section">
   <div className="sb-section-heading"><Reveal as="h2" id="how-it-works-heading">{tx('discovery.howTitle')}</Reveal></div>
   <ol className="sb-discovery-steps">{stepIcons.map((Icon,i)=><Reveal as="li" key={i} delay={i*MOTION_CARD_STAGGER}><div className="sb-discovery-step-top"><span className="sb-step-badge">{'0'+(i+1)}</span><Icon size={28} strokeWidth={1.6} aria-hidden="true"/></div><h3>{tx('discovery.step'+i)}</h3><p>{tx('landing.stepText'+i)}</p></Reveal>)}</ol>
  </div></section>
 </div>;
}
