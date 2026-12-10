import {MOTION_CARD_STAGGER} from '../config/motion';
import {LayoutGroup,motion} from 'motion/react';
import {useMotionPreference} from '../hooks/useMotionPreference';
import {MOTION_EASE,MOTION_SMALL} from '../config/motion';
import {BRAND_NAME} from '../config/brand';
import {useEffect,useRef,useState,type ReactNode,type KeyboardEvent} from 'react';
import {ChevronDown,CalendarDays,Bell,Star,Globe,ShieldCheck,Gift} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {Reveal} from './Reveal';
import {tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';
const icons=[CalendarDays,Bell,Star,Globe,ShieldCheck,Gift];
export function LandingBenefits(){useSiteLanguage();return <section className="sb-container sb-landing-section sb-static-perks" aria-labelledby="benefits-title"><div className="sb-section-heading"><p className="sb-eyebrow">{tx('landing.benefitsLabel')}</p><Reveal as="h2" id="benefits-title">{tx('popular.whyTitle',{brand:BRAND_NAME})}</Reveal></div><div className="sb-perks-grid">{icons.map((Icon,i)=>i===1?null:<Reveal as="article" className="sb-perk-card" key={i} delay={(i%3)*MOTION_CARD_STAGGER}><span className="sb-feature-icon"><Icon size={24} aria-hidden="true"/></span><h3>{tx('popular.perk'+i)}</h3><p>{tx('popular.perkText'+i)}</p></Reveal>)}</div></section>}
function FaqAnswer({open,id,labelledBy,children}:{open:boolean;id:string;labelledBy:string;children:ReactNode}){
 const reduced=useMotionPreference();const [rendered,setRendered]=useState(open);
 useEffect(()=>{if(open){setRendered(true);return;}if(reduced){setRendered(false);return;}const timer=setTimeout(()=>setRendered(false),MOTION_SMALL*1000);return()=>clearTimeout(timer);},[open,reduced]);
 return <div id={id} role="region" aria-labelledby={labelledBy} aria-hidden={!open}>{rendered&&<div className="sb-faq-answer sb-css-faq-answer" data-open={open}>{children}</div>}</div>;
}
export function LandingFaq({showOwner=false}:{showOwner?:boolean}={}){
 useSiteLanguage();const reduced=useMotionPreference();const [savedTopic,setTopic]=useState<'customer'|'owner'>('customer'),[open,setOpen]=useState<number|null>(0);const tabs=useRef<(HTMLButtonElement|null)[]>([]);
 const topic=showOwner?savedTopic:'customer';
 const topics=showOwner?(['customer','owner'] as const):(['customer'] as const);
 return <section id="faq" className="sb-container sb-landing-section sb-closing-faq" aria-labelledby="faq-title"><div className="sb-section-heading"><p className="sb-eyebrow">{tx('landing.faqLabel')}</p><Reveal as="h2" id="faq-title">{tx('landing.faqTitle')}</Reveal></div>
 {showOwner&&<LayoutGroup id="home-faq-topics"><div className="sb-faq-topics" role="tablist" aria-label={tx('landing.faqLabel')}>{topics.map((t,index)=><Button key={t} ref={el=>{tabs.current[index]=el;}} type="button" role="tab" id={'faq-tab-'+t} aria-selected={topic===t} aria-controls={'faq-panel-'+t} tabIndex={topic===t?0:-1} variant={topic===t?'primary':'secondary'} onClick={()=>{setTopic(t);setOpen(0);}} onKeyDown={(e:KeyboardEvent<HTMLButtonElement>)=>{let next:number|undefined;if(e.key==='ArrowRight'||e.key==='ArrowLeft')next=1-index;else if(e.key==='Home')next=0;else if(e.key==='End')next=1;if(next===undefined)return;e.preventDefault();setTopic(topics[next]);setOpen(0);tabs.current[next]?.focus();}}>{topic===t&&<motion.span aria-hidden="true" className="sb-faq-tab-indicator" layoutId="faq-topic-indicator" transition={{duration:reduced?0:MOTION_SMALL,ease:MOTION_EASE}}/>}<span className="sb-faq-tab-label">{tx('closing.'+t+'Tab')}</span></Button>)}</div></LayoutGroup>}
 <div className="sb-faq-panels">{topics.map(t=><div key={t} className="sb-faq-items" role={showOwner?'tabpanel':undefined} id={'faq-panel-'+t} aria-labelledby={showOwner?'faq-tab-'+t:undefined} hidden={topic!==t}>{[0,1,2,3,4].map(i=>{const button='faq-'+t+'-button-'+i,answer='faq-'+t+'-answer-'+i;return <Reveal as="article" className="sb-faq-item" key={t+i} delay={i*MOTION_CARD_STAGGER}><h3><Button surface type="button" id={button} aria-controls={answer} aria-expanded={topic===t&&open===i} onClick={()=>setOpen(open===i?null:i)} className="sb-faq-trigger">{tx('closing.'+t+'Q'+i)}<ChevronDown size={20} aria-hidden="true" className={open===i?'is-open':''}/></Button></h3><FaqAnswer id={answer} labelledBy={button} open={topic===t&&open===i}>{tx('closing.'+t+'A'+i)}</FaqAnswer></Reveal>})}</div>)}</div></section>;
}
