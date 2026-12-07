import {MOTION_HERO,MOTION_SMALL,MOTION_HERO_STAGGER} from '../config/motion';
import {BRAND_NAME} from '../config/brand';
import {Badge} from './ui/Primitives';
import {Button} from './ui/Button.jsx';
import {i18n} from '../i18n/core';
import {Trans} from 'react-i18next';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import {useMotionPreference} from '../hooks/useMotionPreference';
import {scrollPageTo} from '../utils/scrollController';
import { memo, useRef, useState, type FormEvent, type ReactNode, type CSSProperties } from 'react';
import { ChevronDown, ArrowRight, MapPin, Search, Tag, X } from 'lucide-react';
import { IMAGE_SIZES, SALON_IMAGES } from '../data/salonImages';
import type { SalonCategory } from '../types/salon';
import { CATEGORY_OPTIONS } from '../utils/salonFilters';
import { ImageWithFallback } from './ImageWithFallback';

interface HeroSectionProps {
  locationOptions: string[];
  onQuickSearch: (params: {
    query: string;
    category: SalonCategory | 'all';
    location: string;
  }) => void;
}

export function HeroAccent({children}:{children?:ReactNode}) {
 return <span className="hero-accent">{children}<svg className="hero-accent-stroke" viewBox="0 0 200 10" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M2 6 Q38 1 75 5 T140 5 Q171 2 198 6" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke"/></svg></span>;
}
export const HeroSection = memo(function HeroSection({
  locationOptions,
  onQuickSearch,
}: HeroSectionProps) {
  useSiteLanguage();
  const reduced=useMotionPreference();
  const entrance=(index:number,small=false)=>({'data-sb-hero-enter':true,style:{'--sb-hero-delay':(reduced?0:index*MOTION_HERO_STAGGER)+'s','--sb-hero-duration':(reduced?0:small?MOTION_SMALL:MOTION_HERO)+'s'} as CSSProperties});
  const [query, setQuery] = useState('');
  const queryInput=useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<SalonCategory | 'all'>('all');
  const [location, setLocation] = useState('all');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onQuickSearch({ query, category, location });
  };

  return (
    <section data-sb-hero className="sb-static-hero sb-paper border-b border-[color:var(--sb-border)]">
      <div className="sb-container pt-12 sm:pt-[72px] lg:pt-24 pb-[60px] sm:pb-[84px]">
        <div className="grid lg:grid-cols-12 gap-9 lg:gap-14 items-center">
          <div className="lg:col-span-6 xl:col-span-7 py-2 lg:py-8">
            <p className="sb-eyebrow">{tx("navHero.eyebrow")}</p>
            <h1 {...entrance(0)} data-sb-motion-owner="hero" className="sb-display sb-hero-title text-[clamp(3.1rem,6.2vw,6.4rem)] leading-[0.94] tracking-[-0.04em] text-[color:var(--sb-ink)] max-w-3xl">
              {[0,1].map(line=><span className="sb-hero-title-line" key={line}><Trans i18n={i18n} i18nKey={"hero.titleLine"+line} components={{accent:<HeroAccent/>}}/></span>)}</h1>
            <p {...entrance(1)} data-sb-motion-owner="hero" className="sb-hero-description mt-7 sm:mt-9 max-w-md leading-relaxed">
              {tx("hero.m24d4d7bb89")}</p>
            <div {...entrance(2,true)} data-sb-motion-owner="hero" className="sb-hero-actions mt-8 sm:mt-10">
              
              <Button variant="primary" size="lg" iconRight={ArrowRight} type="button" className="sb-button-primary sb-hero-primary" onClick={()=>onQuickSearch({query,category,location})}><span>{tx("hero.m92046ee14d")}</span></Button>
              <Button as={"a"} variant="secondary" size="lg" iconRight={ChevronDown} href="#how-it-works" className="sb-hero-secondary" onClick={(event: import('react').MouseEvent<HTMLElement>)=>{
                const target=document.getElementById('how-it-works');if(!target)return;
                event.preventDefault();
                const header=document.querySelector<HTMLElement>('.sb-app-shell > header');
                const headerHeight=header?.getBoundingClientRect().height??72;
                target.style.scrollMarginTop=`${headerHeight}px`;
                const top=Math.max(0,target.getBoundingClientRect().top+window.scrollY-headerHeight);
                target.setAttribute('tabindex','-1');target.focus({preventScroll:true});scrollPageTo(top,!reduced);
              }}><span>{tx("hero.me8d0bd9727")}</span></Button>
            </div>

          </div>
          <div data-sb-motion-owner="hero-preview" className="lg:col-span-6 xl:col-span-5 relative pb-7 pl-0 sm:pl-5 lg:pl-0">
            <div data-sb-hero-part="image" className="aspect-[5/4] sm:aspect-[5/4] lg:aspect-[4/5] max-h-[620px] overflow-hidden rounded-tl-[100px] sm:rounded-tl-[170px] rounded-br-[3px] bg-[var(--sb-soft)]">
              <ImageWithFallback animateImage={false} width={1376} height={768} loading="eager" fetchPriority="high" sizes={IMAGE_SIZES.hero} src={SALON_IMAGES.heroAtelier} alt={tx("hero.m99e55273ee")} fallbackTitle={tx("hero.m0659d83481")} className="w-full h-full object-cover object-[48%_center]"/>
            </div>
            <div {...entrance(3)} className="sb-hero-preview-position"><div className="sb-hero-booking-preview"><span className="sb-eyebrow">{tx("showcase.example")}</span><strong>{BRAND_NAME}</strong><p>{tx("navHero.previewTime")}</p><p>{tx("navHero.previewService")}</p><span className="sb-confirmation-badge">{tx("navHero.confirmed")}</span></div></div>
          </div>
        </div>
        <div className="mt-10 sm:mt-14 lg:mt-16 border-t border-[color:var(--sb-border)] pt-6 sm:pt-8 grid lg:grid-cols-1 gap-5 lg:gap-10">
          
            <form {...entrance(2)} data-sb-motion-owner="hero-search" onSubmit={handleSubmit} aria-label={tx('hero.m8153ac9270')} className="sb-search-panel sb-home-search">
              <div className="sb-home-search-field">
                <label htmlFor="hero-search-query">{tx('hero.m6ba29e82ff')}</label>
                <div className="sb-home-search-control">
                  <Search className="sb-search-left-icon" aria-hidden="true"/>
                  <input ref={queryInput} id="hero-search-query" type="text" value={query} onChange={event=>setQuery(event.target.value)} placeholder={tx('hero.mdcead3a1b0')} className="sb-search-input"/>
                  {query&&<Button surface type="button" className="sb-search-clear" aria-label={tx('hero.clearSearch')} onClick={()=>{setQuery('');queryInput.current?.focus();}}><X size={18} aria-hidden="true"/></Button>}
                </div>
              </div>
              <div className="sb-home-search-field">
                <label htmlFor="hero-search-category">{tx('hero.m4eb06d7718')}</label>
                <div className="sb-home-search-control">
                  <Tag className="sb-search-left-icon" aria-hidden="true"/>
                  <select id="hero-search-category" value={category} onChange={event=>setCategory(event.target.value as SalonCategory|'all')}>
                    {CATEGORY_OPTIONS.map(option=><option key={option.value} value={option.value}>{systemText(option.label)}</option>)}
                  </select>
                  <ChevronDown className="sb-search-select-arrow" aria-hidden="true"/>
                </div>
              </div>
              <div className="sb-home-search-field">
                <label htmlFor="hero-search-location">{tx('hero.m891df902a6')}</label>
                <div className="sb-home-search-control">
                  <MapPin className="sb-search-left-icon" aria-hidden="true"/>
                  <select id="hero-search-location" value={location} onChange={event=>setLocation(event.target.value)}>
                    <option value="all">{tx('hero.m09fd09690f')}</option>
                    {locationOptions.filter(item=>item!=='all').map(item=><option key={item} value={item}>{item}</option>)}
                  </select>
                  <ChevronDown className="sb-search-select-arrow" aria-hidden="true"/>
                </div>
              </div>
              <Button variant="primary" size="lg" type="submit" fullWidth iconLeft={Search} className="sb-button-primary sb-search-submit"><span>{tx('navHero.search')}</span></Button>
            </form>
            <div className="sb-hero-trust"><Badge>{tx("navHero.free")}</Badge><Badge>{tx("navHero.clicks")}</Badge><Badge>{tx("navHero.languages")}</Badge></div>
        </div>
      </div>
    </section>
  );
});
