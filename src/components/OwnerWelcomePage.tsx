import {useEffect,useRef} from 'react';
import {ArrowRight,CalendarDays,Camera,Scissors} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {SalonBookLogo} from './SalonBookLogo';
import {useFirebase} from '../context/FirebaseContext';
import {useSiteLanguage} from '../i18n/react';
import {tx} from '../i18n/core';
import type {AppView} from '../types/salon';
import './owner-welcome.css';

export function OwnerWelcomePage({submission,onNavigate}:{
  submission?:Extract<AppView,{name:'ownerWelcome'}>['submission'];onNavigate:(view:AppView)=>void;
}){
  useSiteLanguage();
  const {user,authReady,customerProfile,ownerSalons,ownerSalonsLoading}=useFirebase();
  const heading=useRef<HTMLHeadingElement>(null);
  const saved=submission?.uid===user?.uid?submission:undefined;
  const owned=ownerSalons.filter(salon=>salon.ownerUid===user?.uid&&!salon.isDemo);
  const salon=(saved?owned.find(item=>item.id===saved.salonId):owned[0]);
  const allowed=Boolean(user&&(saved||salon));
  const pendingLoad=!authReady||Boolean(user&&!allowed&&ownerSalonsLoading);
  useEffect(()=>{
    if(allowed)heading.current?.focus({preventScroll:true});
    else if(!pendingLoad)onNavigate({name:'home'});
  },[allowed,pendingLoad,onNavigate]);
  if(!allowed)return pendingLoad?<p className="sk-page" role="status">{tx('auth.me16c98a61e')}</p>:null;

  const name=(saved?.displayName||(customerProfile?.uid===user?.uid?customerProfile?.displayName:undefined)||user?.displayName)?.trim();
  const status=salon?.approvalStatus??saved?.status??'pending';
  const dashboard=customerProfile?.uid===user?.uid&&customerProfile?.role==='salon_owner';
  return <section className="sk-page tirmo-owner-welcome" aria-labelledby="owner-welcome-title">
    <header>
      <SalonBookLogo size="sm"/>
      <h1 ref={heading} tabIndex={-1} id="owner-welcome-title">{name?tx('ownerWelcome.named',{name}):tx('ownerWelcome.greeting')}</h1>
      <p>{tx('ownerWelcome.intro')}</p>
      <div className="tirmo-owner-welcome-status" aria-live="polite">
        <strong>{salon?.name??saved?.salonName}</strong>
        <span className={'sk-status '+(status==='approved'?'confirmed':status==='rejected'?'cancelled':'pending')}>{tx('ownerWelcome.'+status)}</span>
      </div>
      <p>{tx('ownerWelcome.'+status+'Hint')}</p>
    </header>
    <div className="tirmo-owner-welcome-guide">
      <h2>{tx('ownerWelcome.guide')}</h2>
      <ul>
        {[[Camera,'photos'],[Scissors,'services'],[CalendarDays,'bookings']].map(([icon,key])=>{
          const Icon=icon as typeof Camera;
          return <li key={String(key)}>
            <span><Icon size={21} aria-hidden="true"/></span>
            <h3>{tx('ownerWelcome.'+key)}</h3>
            <p>{tx('ownerWelcome.'+key+'Hint')}</p>
          </li>;
        })}
      </ul>
      <Button flip variant="primary" iconRight={ArrowRight}
        onClick={()=>onNavigate({name:dashboard?'ownerDashboard':'mySalons'})}>{tx('ownerWelcome.continue')}</Button>
    </div>
  </section>;
}
