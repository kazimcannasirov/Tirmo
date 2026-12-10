import {Bookmark,CalendarDays,Search,UserRound} from 'lucide-react';
import {useSiteLanguage} from '../i18n/react';
import {tx} from '../i18n/core';
import type {AppView} from '../types/salon';
interface Props{currentView:AppView;onNavigate:(view:AppView)=>void;mobileOnly?:boolean}
export function CustomerNavigation({currentView,onNavigate,mobileOnly=true}:Props){
 useSiteLanguage();const selected=currentView.name==='favorites'?'favorites':currentView.name==='customerProfile'&&currentView.tab==='bookings'?'bookings':['customerProfile','account'].includes(currentView.name)?'profile':['directory','profile'].includes(currentView.name)?'salons':'';
 const entries=[{key:'salons',label:'nav.m89034ad216',Icon:Search,view:{name:'directory'} as AppView},{key:'bookings',label:'account.mfe1e63ffb9',Icon:CalendarDays,view:{name:'customerProfile',tab:'bookings'} as AppView},{key:'favorites',label:'salonBrowse.favorites',Icon:Bookmark,view:{name:'favorites'} as AppView},{key:'profile',label:'common.m6f229e7ae2',Icon:UserRound,view:{name:'customerProfile'} as AppView}];
 return <nav className={mobileOnly?'sb-customer-bottom-nav':'sb-customer-desktop-nav'} aria-label={tx('forest.customerNavigation')}>{entries.map(({key,label,Icon,view})=><button key={key} type="button" aria-current={selected===key?'page':undefined} onClick={()=>onNavigate(view)}><Icon size={20} strokeWidth={1.7} aria-hidden="true"/><span>{tx(label)}</span></button>)}</nav>;
}
