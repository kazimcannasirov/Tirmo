import {CalendarDays,Users,ChartNoAxesCombined,QrCode,Clock,CalendarClock,UserRoundCheck,Download,Globe,Check,ArrowRight,Phone} from 'lucide-react';
import type {AppView} from '../types/salon';
import {tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';
import {BRAND_NAME} from '../config/brand';
import {Reveal} from './Reveal';
import {TiltCard} from './TiltCard';
import {Button} from './ui/Button.jsx';
const features=[['calendar',CalendarDays],['history',Users],['overview',ChartNoAxesCombined],['share',QrCode],['hours',Clock],['change',CalendarClock],['status',UserRoundCheck],['export',Download],['languages',Globe],['mobile',Phone]] as const;
export function ProductShowcase({onNavigate}:{onNavigate:(view:AppView)=>void}){
 useSiteLanguage();
 return <section className="sb-product-showcase sb-container" aria-labelledby="product-showcase-title">
 <Reveal><p className="sb-eyebrow">{tx('showcase.eyebrow')}</p><h2 id="product-showcase-title" className="sb-display">{tx('showcase.title')}</h2><p className="sb-showcase-intro">{tx('showcase.intro')}</p></Reveal>
 <div className="sb-showcase-lead">
 <Reveal className="sb-showcase-copy"><h3 className="sb-display">{tx('showcase.linkTitle')}</h3><p>{tx('showcase.linkText')}</p><Button variant="secondary" iconRight={ArrowRight} onClick={()=>onNavigate({name:'mySalons'})}>{tx('showcase.openPanel')}</Button></Reveal>
 <Reveal><TiltCard className="sb-showcase-preview" testId="preview"><div className="sb-preview-bar" aria-hidden="true"><i/><i/><i/></div><div className="sb-phone-demo"><p className="sb-demo-label">{tx('showcase.example')}</p><div className="sb-demo-brand sb-display">{BRAND_NAME}</div><h3>{tx('showcase.demoSalon')}</h3><p>{tx('showcase.demoService')}</p><div className="sb-demo-times" aria-hidden="true"><span>10:00</span><span>11:30</span><span>14:00</span><span>15:30</span></div><div className="sb-demo-choice"><Check size={16} aria-hidden="true"/>{tx('showcase.demoChoice')}</div></div></TiltCard></Reveal>
 </div>
 <div className="sb-showcase-grid">{features.map(([key,Icon],i)=><Reveal key={key} delay={(i%3)*.06}><TiltCard className="sb-showcase-feature" testId={key}><span className="sb-feature-icon"><Icon size={22} strokeWidth={1.7} aria-hidden="true"/></span><div><h3>{tx('showcase.'+key+'Title')}</h3><p>{tx('showcase.'+key+'Text')}</p></div></TiltCard></Reveal>)}</div>
 <div className="sb-showcase-compare"><Reveal><TiltCard className="sb-compare-card"><h3 className="sb-display">{tx('showcase.before')}</h3><ul>{['before1','before2','before3'].map(k=><li key={k}><span aria-hidden="true">—</span>{tx('showcase.'+k)}</li>)}</ul></TiltCard></Reveal><Reveal delay={.08}><TiltCard className="sb-compare-card sb-compare-dark"><h3 className="sb-display">{tx('showcase.withBrand',{brand:BRAND_NAME})}</h3><ul>{['after1','after2','after3'].map(k=><li key={k}><Check size={18} aria-hidden="true"/>{tx('showcase.'+k)}</li>)}</ul><Button inverse variant="secondary" iconRight={ArrowRight} onClick={()=>onNavigate({name:'registerSalon'})}>{tx('showcase.start')}</Button></TiltCard></Reveal></div>
 </section>;
}
