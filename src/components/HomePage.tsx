import {SalonPagination,useSalonPage} from './SalonPagination';
import {useState,type FormEvent} from 'react';
import {Search,MapPin,ChevronDown} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {SalonCard} from './SalonCard';
import {useCatalogAvailability} from '../hooks/useCatalogAvailability';
import {WelcomeAccountCard} from './WelcomeAccountCard';
import {useFirebase} from '../context/FirebaseContext';
import {useSiteLanguage} from '../i18n/react';
import {tx,systemText} from '../i18n/core';
import {SALON_CATEGORY_ICONS} from './SalonCategoryIcons';
import {SALON_CATEGORY_OPTIONS} from '../utils/salonCategories';
import type {AppView,Salon} from '../types/salon';

interface Props{showOwner?:boolean;approvedSalons:Salon[];approvedSalonsLoading:boolean;approvedSalonsError:string|null;locationOptions:string[];onNavigate:(view:AppView)=>void;onOpenSalon:(slug:string)=>void;onLoginSuccess?:()=>void;}
/** Public discovery UI only. Navigation uses the existing directory filters and auth routes. */
export function HomePage({showOwner=false,approvedSalons,approvedSalonsLoading,approvedSalonsError,locationOptions,onNavigate,onOpenSalon}:Props){
 useSiteLanguage();
 const {user}=useFirebase();
 const [query,setQuery]=useState(''),[location,setLocation]=useState('all');
 const featured=approvedSalons.filter(salon=>!salon.isDemo&&salon.approvalStatus==='approved');
 const pagination=useSalonPage(featured.length,3);
 const pageSalons=featured.slice(pagination.offset,pagination.offset+3);
 const slots=useCatalogAvailability(pageSalons.map(salon=>salon.id),approvedSalonsLoading||approvedSalonsError?null:'next');
 function search(event:FormEvent){event.preventDefault();onNavigate({name:'directory',initialQuery:query.trim(),initialLocation:location,initialCategory:'all'});}
 return <div className="sk-home tirmo-discovery-home">
  <section className="sk-home-hero" aria-labelledby="home-title">
   <div className="sk-home-intro"><p className="sk-home-eyebrow">{tx('discoveryRefresh.eyebrow')}</p><h1 id="home-title">
     {tx('discoveryRefresh.headlineSalon')}
     <span className="sr-only"> {tx('discoveryRefresh.headlineTime')}</span>
     <span className="tirmo-rotating-headline" aria-hidden="true">
       <span>{tx('discoveryRefresh.headlineTime')}</span>
       <span>{tx('discoveryRefresh.headlineChooseTime')}</span>
       <span>{tx('discoveryRefresh.headlineBook')}</span>
     </span>
   </h1><p className="sk-home-lead">{tx('design.homeDescription')}</p></div>
  </section>
  <form className="sk-home-search" onSubmit={search} aria-label={tx('directory.m4ccea163e7')}>
   <label><span>{tx('design.serviceOrSalon')}</span><div><Search size={20} aria-hidden="true"/><input type="search" value={query} maxLength={160} onChange={event=>setQuery(event.target.value)} placeholder={tx('design.searchPlaceholder')}/></div></label>
   <label><span>{tx('directory.m7a9012f6e1')}</span><div><MapPin size={20} aria-hidden="true"/><select value={location} onChange={event=>setLocation(event.target.value)}><option value="all">{tx('directory.ma727a8d7ee')}</option>{Array.from(new Set(locationOptions)).filter(value=>value!=='all').map(value=><option key={value} value={value}>{systemText(value)}</option>)}</select><ChevronDown size={16} className="sk-home-select-arrow" aria-hidden="true"/></div></label>
   <Button variant="primary" type="submit" iconLeft={Search}>{tx('sketch.search')}</Button>
   <p className="tirmo-discovery-guest">{tx('discoveryRefresh.guest')}</p>
  </form>
  <section className="tirmo-discovery-section" aria-labelledby="home-categories-title">
   <h2 id="home-categories-title">{tx('discovery.title')}</h2>
   <div className="tirmo-discovery-categories">{SALON_CATEGORY_OPTIONS.map(category=><Button variant="secondary" key={category.value} iconLeft={SALON_CATEGORY_ICONS[category.value]} onClick={()=>onNavigate({name:'directory',initialCategory:category.value,initialQuery:'',initialLocation:'all'})}>{category.label}</Button>)}</div>
  </section>
  <section id="featured-salons" className="tirmo-discovery-section" aria-labelledby="featured-title" aria-busy={approvedSalonsLoading}>
   <header className="tirmo-discovery-section-heading"><h2 id="featured-title">{tx('discoveryRefresh.featured')}</h2><Button variant="secondary" onClick={()=>onNavigate({name:'directory'})}>{tx('sketch.showSalons')}</Button></header>
   {approvedSalonsError?<p role="alert">{systemText(approvedSalonsError)}</p>:approvedSalonsLoading?<div className="sk-salon-grid" role="status" aria-label={tx('directory.md6521ca9e2')}>{[0,1,2].map(i=><div className="sk-card-skeleton" key={i} aria-hidden="true"><div className="sb-skeleton"/><span className="sb-skeleton"/></div>)}</div>:featured.length?<div className="sk-salon-grid">{pageSalons.map(salon=><SalonCard key={salon.id} salon={salon} nextSlot={slots?.get(salon.id)} onOpenSalon={onOpenSalon} discoveryCard/>)}</div>:<p className="sk-empty">{tx('directory.m3644b42cb6')}</p>}
  {!approvedSalonsLoading&&!approvedSalonsError&&<SalonPagination {...pagination} onPage={pagination.setPage}/>}
  </section>
  <section className="tirmo-discovery-section" aria-labelledby="discovery-steps"><h2 id="discovery-steps">{tx('navHero.how')}</h2><ol className="tirmo-discovery-steps">{[0,1,2].map(i=><li key={i}><span aria-hidden="true">0{i+1}</span><h3>{tx('landing.step'+i)}</h3><p>{tx('landing.stepText'+i)}</p></li>)}</ol></section>
  {showOwner&&<section className="sk-home-owner" aria-labelledby="home-owner-title"><div><h2 id="home-owner-title">{tx('design.ownerTitle')}</h2><p>{tx('design.ownerDescription')}</p></div><Button variant="secondary" onClick={()=>onNavigate({name:'registerSalon'})}>{tx('directory.m776d1595ef')}</Button></section>}
  {user&&<section className="sk-home-account" aria-label={tx('common.m6f229e7ae2')}><WelcomeAccountCard onNavigate={onNavigate}/></section>}
 </div>;
}
