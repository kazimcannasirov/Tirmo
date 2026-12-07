import {useEffect,useState} from 'react';
import {ArrowRight,Search,UserRound,LogOut} from 'lucide-react';
import {Button} from './ui/Button.jsx';
import {useFirebase} from '../context/FirebaseContext';
import {useSiteLanguage} from '../i18n/react';
import {tx,systemText} from '../i18n/core';
import {displayLegacyProfileName} from '../config/brand';
import {getProfileInitials,sanitizePhotoUrl} from '../utils/customerProfile';
import {canShowAdminNavButton} from '../utils/adminDashboard';
import {subscribeProfilePhoto} from '../services/profilePhotoService';
import type {AppView} from '../types/salon';
/** Presentation and existing navigation only; never assigns a role or grants access. */
export function WelcomeAccountCard({onNavigate}:{onNavigate:(view:AppView)=>void}){
 useSiteLanguage();
 const {user,customerProfile,authReady,profileLoading,profileError,isAdmin,adminCheckLoading,authActionLoading,authError,signOut}=useFirebase();
 const [photo,setPhoto]=useState<string|null>(null),[failed,setFailed]=useState(false);
 const uid=user?.uid;
 useEffect(()=>{setPhoto(null);if(!uid)return;return subscribeProfilePhoto(uid,setPhoto,()=>setPhoto(null));},[uid]);
 const matches=Boolean(uid&&customerProfile?.uid===uid);
 const known=Boolean(authReady&&matches&&!profileLoading&&!profileError);
 const owner=known&&customerProfile?.role==='salon_owner';
 const admin=canShowAdminNavButton({authReady,isAuthenticated:Boolean(user),isAdmin,adminCheckLoading});
 const role=!authReady||adminCheckLoading?null:admin?'admin':known?customerProfile?.role:null;
 const name=displayLegacyProfileName((matches?customerProfile?.displayName:null)||user?.displayName||'').trim();
 const shortName=name.split(/\s+/u)[0];
 const src=photo??sanitizePhotoUrl((matches?customerProfile?.photoURL:null)||user?.photoURL||'');
 useEffect(()=>setFailed(false),[src]);
 if(!user)return null;
 const browse=()=>onNavigate({name:'directory'});
 return <div className="sk-welcome-account"><header><div className="sk-welcome-avatar">{src&&!failed?<img src={src} alt={name} width={64} height={64} onError={()=>setFailed(true)}/>:getProfileInitials(name)}</div><div><h2>{shortName?tx('welcomeAccount.greeting',{name:shortName}):tx('forest.welcome')}</h2>{role?<span className="sk-welcome-role">{tx('accountRole.'+role)}</span>:<span className="sk-welcome-checking" role="status">{tx('auth.me16c98a61e')}</span>}</div></header><p className="sk-welcome-description">{tx('welcomeAccount.description')}</p><div className="sk-welcome-actions"><Button variant="primary" fullWidth iconRight={ArrowRight} disabled={authActionLoading||!authReady} onClick={()=>owner?onNavigate({name:'ownerDashboard'}):browse()}>{tx(owner?'welcomeAccount.ownerPanel':'welcomeAccount.browse')}</Button>{owner&&<Button variant="secondary" fullWidth iconLeft={Search} className="sk-welcome-browse" disabled={authActionLoading} onClick={browse}>{tx('welcomeAccount.browse')}</Button>}</div><div className="sk-welcome-links"><Button variant="ghost" iconLeft={UserRound} disabled={authActionLoading} onClick={()=>onNavigate({name:'customerProfile'})}>{tx('common.m6f229e7ae2')}</Button><Button variant="ghost" iconRight={LogOut} loading={authActionLoading} onClick={()=>void signOut()}>{tx('account.m778a7ba29f')}</Button></div>{(authError||profileError)&&<p className="sk-alert" role="alert">{systemText(authError||profileError||'')}</p>}</div>;
}
