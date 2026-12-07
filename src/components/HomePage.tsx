import {useState,type FormEvent} from 'react';
import {ArrowRight,Search,MapPin,ChevronDown,Check,Scissors,Hand,Eye,Flower2,Brush,ScanFace} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {AccessPreview} from './AccessPreview';
import {WelcomeAccountCard} from './WelcomeAccountCard';
import {useFirebase} from '../context/FirebaseContext';
import {useSiteLanguage} from '../i18n/react';
import {tx,systemText} from '../i18n/core';
import {SALON_CATEGORY_OPTIONS} from '../utils/salonCategories';
import type {AppView,Salon} from '../types/salon';
interface Props{approvedSalons:Salon[];approvedSalonsLoading:boolean;approvedSalonsError:string|null;locationOptions:string[];onNavigate:(view:AppView)=>void;onOpenSalon:(slug:string)=>void;onLoginSuccess?:()=>void;}
const categoryIcons=[Scissors,Scissors,Hand,Eye,ScanFace,Brush,ScanFace,Flower2];
/** Public discovery UI only. Navigation uses the existing directory filters and auth routes. */
export function HomePage({locationOptions,onNavigate}:Props){
 useSiteLanguage();
 const {user}=useFirebase();
 const [query,setQuery]=useState(''),[location,setLocation]=useState('all');
 function search(event:FormEvent){event.preventDefault();onNavigate({name:'directory',initialQuery:query.trim(),initialLocation:location,initialCategory:'all'});}
 return <div className="sk-home">
  <section className="sk-home-hero" aria-labelledby="home-title">
   <div className="sk-home-intro"><p className="sk-home-eyebrow">{tx('design.homeEyebrow')}</p><h1 id="home-title">{tx('clickHeadline.start')}<br/><span>{tx('clickHeadline.emphasis')}</span></h1><p className="sk-home-lead">{tx('design.homeDescription')}</p><div className="sk-home-actions"><Button variant="primary" iconRight={ArrowRight} onClick={()=>onNavigate({name:'directory'})}>{tx('sketch.showSalons')}</Button><Button variant="ghost" onClick={()=>onNavigate({name:'registerSalon'})}>{tx('emailAccount.imOwner')}</Button></div><div className="sk-home-trust"><span><Check size={16}/>{tx('design.freeRegistration')}</span><span><Check size={16}/>{tx('design.fourLanguages')}</span></div></div>
   <AccessPreview wide/>
  </section>
  <form className="sk-home-search" onSubmit={search} aria-label={tx('directory.m4ccea163e7')}>
   <label><span>{tx('design.serviceOrSalon')}</span><div><Search size={20} aria-hidden="true"/><input type="search" value={query} maxLength={160} onChange={event=>setQuery(event.target.value)} placeholder={tx('design.searchPlaceholder')}/></div></label>
   <label><span>{tx('directory.m7a9012f6e1')}</span><div><MapPin size={20} aria-hidden="true"/><select value={location} onChange={event=>setLocation(event.target.value)}><option value="all">{tx('directory.ma727a8d7ee')}</option>{Array.from(new Set(locationOptions)).filter(value=>value!=='all').map(value=><option key={value} value={value}>{systemText(value)}</option>)}</select><ChevronDown size={16} className="sk-home-select-arrow" aria-hidden="true"/></div></label>
   <Button variant="primary" type="submit" iconLeft={Search}>{tx('sketch.search')}</Button>
  </form>
  <section className="sk-home-categories" aria-labelledby="home-categories-title"><header><h2 id="home-categories-title">{tx('discovery.title')}</h2><p>{tx('design.categoriesDescription')}</p></header><div>{SALON_CATEGORY_OPTIONS.map((category,index)=>{const Icon=categoryIcons[index];return <Button surface type="button" key={category.value} onClick={()=>onNavigate({name:'directory',initialCategory:category.value,initialQuery:'',initialLocation:'all'})}><span><Icon size={20} strokeWidth={1.6} aria-hidden="true"/>{category.label}</span><ArrowRight size={18} strokeWidth={1.6} aria-hidden="true"/></Button>;})}</div></section>
  <section className="sk-home-owner" aria-labelledby="home-owner-title"><div><h2 id="home-owner-title">{tx('design.ownerTitle')}</h2><p>{tx('design.ownerDescription')}</p></div><Button variant="secondary" iconRight={ArrowRight} onClick={()=>onNavigate({name:'registerSalon'})}>{tx('directory.m776d1595ef')}</Button></section>
  {user&&<section className="sk-home-account" aria-label={tx('common.m6f229e7ae2')}><WelcomeAccountCard onNavigate={onNavigate}/></section>}
 </div>;
}
