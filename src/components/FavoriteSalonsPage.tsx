import {Bookmark} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {SalonCard} from './SalonCard';
import {SalonPagination,useSalonPage} from './SalonPagination';
import {useSalonFavorites} from '../hooks/useSalonFavorites';
import {useSiteLanguage} from '../i18n/react';
import {systemText,tx} from '../i18n/core';
import type {Salon} from '../types/salon';

export function FavoriteSalonsPage({salons,loading,error,onOpenSalon,onBrowse}:{
  salons:Salon[];loading:boolean;error:string|null;onOpenSalon:(slug:string)=>void;onBrowse:()=>void;
}){
  useSiteLanguage();
  const {favoriteIds}=useSalonFavorites();
  const byId=new Map(salons.filter(s=>!s.isDemo&&s.approvalStatus==='approved').map(s=>[s.id,s]));
  const favorites=favoriteIds.flatMap(id=>{const salon=byId.get(id);return salon?[salon]:[];});
  const pagination=useSalonPage(favorites.length,9);
  return <section id="favorite-salons" className="sk-page tirmo-discovery-directory" tabIndex={-1} aria-labelledby="favorite-salons-title">
    <h1 id="favorite-salons-title">{tx('salonBrowse.favorites')}</h1>
    {loading?<p role="status">{tx('directory.md6521ca9e2')}</p>:error?<p role="alert">{systemText(error)}</p>
      :favorites.length?<>
        <div className="sk-salon-grid">{favorites.slice(pagination.offset,pagination.offset+9).map(salon=>
          <SalonCard key={salon.id} salon={salon} discoveryCard onOpenSalon={onOpenSalon}/>)}</div>
        <SalonPagination {...pagination} onPage={next=>{pagination.setPage(next);document.getElementById('favorite-salons')?.focus();}}/>
      </>:<div className="sk-empty"><Bookmark size={28} aria-hidden="true"/><p>{tx('salonBrowse.empty')}</p>
        <Button variant="secondary" onClick={onBrowse}>{tx('sketch.showSalons')}</Button></div>}
  </section>;
}
