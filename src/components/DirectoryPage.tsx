import {SalonPagination,useSalonPage} from './SalonPagination';
import {useDeferredValue,useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {Bookmark,Search,MapPin,RotateCcw,Store,ChevronDown,X} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {DirectorySortDropdown} from './DirectorySortDropdown';
import {SalonCard} from './SalonCard';
import {CATEGORY_OPTIONS,filterAndSortSalons} from '../utils/salonFilters';
import {useSiteLanguage} from '../i18n/react';
import {tx,systemText,formatNumber} from '../i18n/core';
import type {AppView,Salon,SalonFilterState} from '../types/salon';
interface Props{approvedSalons:Salon[];approvedSalonsLoading:boolean;approvedSalonsError:string|null;locationOptions:string[];filters:SalonFilterState;onFiltersChange:(next:SalonFilterState)=>void;onResetFilters:()=>void;onOpenSalon:(slug:string)=>void;onNavigate:(view:AppView)=>void;}
export function DirectoryPage({approvedSalons,approvedSalonsLoading,approvedSalonsError,locationOptions,filters,onFiltersChange,onResetFilters,onOpenSalon,onNavigate}:Props){
 useSiteLanguage();const deferred=useDeferredValue(filters);const real=useMemo(()=>approvedSalons.filter(s=>!s.isDemo&&s.approvalStatus==='approved'),[approvedSalons]);const rows=useMemo(()=>filterAndSortSalons(real,deferred),[real,deferred]);
 const categories=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const strip=categories.current;
  const selected=strip?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
  if(!strip||!selected)return;
  const bounds=strip.getBoundingClientRect(), item=selected.getBoundingClientRect();
  if(item.left<bounds.left||item.right>bounds.right)strip.scrollBy({left:item.left-bounds.left});
 },[filters.category]);
 const [day,setDay]=useState<'today'|'tomorrow'|null>(null);
 const [retry,setRetry]=useState(0);
 const [availability,setAvailability]=useState<{
  key:string;
  slots:Map<string,{time:string;serviceName:string;serviceId?:string;dateIso:string}>|null;
 }|null>(null);
 const ids=useMemo(()=>rows.map(salon=>salon.id),[rows]);
 const requestKey=JSON.stringify([day,ids,retry]);

 useEffect(()=>{
  if(!day||!ids.length)return;
  const controller=new AbortController();
  let loading=false;
  async function load(){
   if(loading)return;
   loading=true;
   const entries:Array<[string,{time:string;serviceName:string;serviceId?:string;dateIso:string}]>=[];
   try {
    for(let start=0;start<ids.length;start+=8){
     const response=await fetch('/api/catalog/availability',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({day,salonIds:ids.slice(start,start+8)}),signal:controller.signal,
     });
     if(!response.ok)throw Error('Availability unavailable');
     const result=await response.json() as {dateIso:string;slots:Array<{salonId:string;time:string;serviceName:string;serviceId?:string}>};
     for(const slot of result.slots)entries.push([slot.salonId,{...slot,dateIso:result.dateIso}]);
    }
    if(!controller.signal.aborted)setAvailability({key:requestKey,slots:new Map(entries)});
   } catch {
    if(!controller.signal.aborted)setAvailability({key:requestKey,slots:null});
   } finally {loading=false;}
  }
  const debounce=window.setTimeout(()=>void load(),200);
  const refresh=window.setInterval(()=>{if(!document.hidden)void load();},60000);
  return ()=>{controller.abort();window.clearTimeout(debounce);window.clearInterval(refresh);};
 },[day,ids,requestKey]);

 const result=availability?.key===requestKey?availability:null;
 const checking=!!day&&!!ids.length&&!result;
 const failed=!!day&&!!result&&!result.slots;
 const slots=result?.slots;
 const visibleRows=day?rows.filter(salon=>slots?.has(salon.id)):rows;
 if(day&&slots&&deferred.sortBy==='recommended'){
  visibleRows.sort((a,b)=>slots.get(a.id)!.time.localeCompare(slots.get(b.id)!.time));
 }
 const pagination=useSalonPage(visibleRows.length,9,requestKey+JSON.stringify(deferred));
 const showCount=!approvedSalonsLoading&&!approvedSalonsError&&deferred===filters&&visibleRows.length>0;
 const active=day||filters.query.trim()||filters.category!=='all'||filters.location!=='all'||filters.unisexOnly||filters.onlyOpenNow||filters.sortBy!=='recommended';
 function resetFilters(){setDay(null);onResetFilters();}
 function search(event:FormEvent){event.preventDefault();document.getElementById('sk-catalog-results')?.focus({preventScroll:true});}
 return <div className="sk-page sk-directory tirmo-discovery-directory"><header className="tirmo-directory-heading"><p>{tx('discoveryRefresh.catalog')}</p><h1>{tx('discoveryRefresh.catalogTitle')}</h1><div>{tx('discoveryRefresh.catalogDescription')}</div></header>
 <form className="sk-search" onSubmit={search} aria-label={tx('directory.m4ccea163e7')}><label><span>{tx('directory.me782dd4268')}</span><div><Search size={19} aria-hidden="true"/><input id="directory-search" type="search" value={filters.query} onChange={event=>onFiltersChange({...filters,query:event.target.value})} placeholder={tx('directory.m2786fe8876')}/>{filters.query&&<button type="button" className="sk-directory-clear" aria-label={tx('design.clearSearch')} onClick={()=>onFiltersChange({...filters,query:''})}><X size={18} aria-hidden="true"/></button>}</div></label><label><span>{tx('directory.m7a9012f6e1')}</span><div><MapPin size={19} aria-hidden="true"/><select id="directory-location" value={filters.location} onChange={event=>onFiltersChange({...filters,location:event.target.value})}><option value="all">{tx('directory.ma727a8d7ee')}</option>{Array.from(new Set([...locationOptions,filters.location])).filter(v=>v!=='all').map(v=><option key={v} value={v}>{systemText(v)}</option>)}</select><ChevronDown size={18} className="sk-directory-select-arrow" aria-hidden="true"/></div></label><Button variant="primary" type="submit" iconLeft={Search}>{tx('sketch.search')}</Button></form>
 <div className="tirmo-category-scroll"><div ref={categories} className="sk-category-strip" role="group" aria-label={tx('directory.m86632d0545')}>{CATEGORY_OPTIONS.map(option=><button type="button" key={option.value} aria-pressed={filters.category===option.value} onClick={()=>onFiltersChange({...filters,category:option.value})}>{systemText(option.label)}</button>)}</div>
 <Button variant="secondary" iconOnly iconLeft={ChevronDown} className="tirmo-category-more" aria-label={tx('discoveryRefresh.moreCategories')} onClick={()=>{
  const strip=categories.current;if(!strip)return;
  strip.scrollBy({left:strip.scrollWidth-strip.clientWidth-strip.scrollLeft<=2?-strip.scrollWidth:Math.round(strip.clientWidth*.7)});
 }}/></div>
 <div className="tirmo-availability-filter" role="group" aria-label={tx('nextAvailability.title')}>
  <span>{tx('nextAvailability.title')}</span>
  {(['today','tomorrow'] as const).map(option=><Button key={option} variant={day===option?'primary':'secondary'}
   aria-pressed={day===option} onClick={()=>setDay(current=>current===option?null:option)}>{tx('nextAvailability.'+option)}</Button>)}
  <Button variant="secondary" iconLeft={Bookmark} onClick={()=>onNavigate({name:'favorites'})}>{tx('salonBrowse.favorites')}</Button>
 </div>
 <div className="sk-catalog-controls"><div><label><input type="checkbox" checked={Boolean(filters.unisexOnly)} onChange={event=>onFiltersChange({...filters,unisexOnly:event.target.checked})}/>{tx('directory.m5a18af6b5d')}</label><label><input type="checkbox" checked={filters.onlyOpenNow} onChange={event=>onFiltersChange({...filters,onlyOpenNow:event.target.checked})}/>{tx('directory.mdf0c947f98')}</label>{active&&<Button variant="ghost" iconOnly iconLeft={RotateCcw} aria-label={tx('directory.md4433092e1')} onClick={resetFilters}/>}</div><div className="sk-catalog-sort"><label id="directory-sort-label" htmlFor="directory-sort">{tx('directory.m544ecff7c3')}</label><DirectorySortDropdown value={filters.sortBy} onChange={sortBy=>onFiltersChange({...filters,sortBy})}/></div></div>
 <section id="sk-catalog-results" tabIndex={-1} aria-label={tx('directory.m02af8d4431')} aria-busy={approvedSalonsLoading||deferred!==filters||checking}>
 <div className="tirmo-directory-results-heading">{showCount&&<span aria-live="polite">{tx('directory.found',{count:visibleRows.length})}</span>}<small>{tx('discoveryRefresh.approvedOnly')}</small></div>
 {approvedSalonsError?<div className="sk-alert" role="alert">{systemText(approvedSalonsError)}</div>:approvedSalonsLoading?<div className="sk-salon-grid" role="status" aria-label={tx('directory.md6521ca9e2')}>{[0,1,2,3,4,5].map(i=><div className="sk-card-skeleton" key={i} aria-hidden="true"><div className="sb-skeleton"/><span className="sb-skeleton"/><span className="sb-skeleton"/></div>)}</div>:checking?<p role="status">{tx('nextAvailability.checking')}</p>:failed?<div className="sk-empty" role="alert"><p>{tx('nextAvailability.unavailable')}</p><Button variant="secondary" onClick={()=>setRetry(n=>n+1)}>{tx('nextAvailability.retry')}</Button></div>:visibleRows.length?<div className="sk-salon-grid" data-testid="approved-salon-directory-grid">{visibleRows.slice(pagination.offset,pagination.offset+9).map((salon,index)=>{const nextSlot=slots?.get(salon.id);return <SalonCard key={salon.id} salon={salon} index={index} discoveryCard nextSlot={day&&nextSlot?{...nextSlot,day}:undefined} onOpenSalon={onOpenSalon}/>;})}</div>:<div className="sk-empty"><Store size={32}/><h2>{tx(day&&rows.length?'nextAvailability.empty':real.length?'directory.m698ed93e22':'directory.m3644b42cb6')}</h2>{active&&<Button variant="secondary" onClick={resetFilters}>{tx('directory.md4433092e1')}</Button>}</div>}
 {!approvedSalonsLoading&&!approvedSalonsError&&!checking&&!failed&&<SalonPagination {...pagination} onPage={next=>{pagination.setPage(next);document.getElementById('sk-catalog-results')?.focus();}}/>}
 </section><div className="sk-catalog-owner"><span>{tx('discoveryRefresh.guest')}</span></div></div>;
}
