import {WelcomeAccountCard} from './WelcomeAccountCard';
import {ClickHeadline} from './ClickHeadline';
import {useRef,useState,type FormEvent} from 'react';
import {Button} from './ui/Button.jsx';
import {ArrowLeft,ArrowRight,Eye,EyeOff,CalendarDays,CheckCircle2,Mail,LockKeyhole,UserRound,Store} from 'lucide-react';
import {useFirebase} from '../context/FirebaseContext';
import {AccessPreview} from './AccessPreview';
import {EmailRegistrationForm,storedRegistrationOwner} from './EmailRegistrationForm';
import {loginWithEmail,resetAccountPassword,hasRegisteredEmailProfile} from '../services/emailAccountService';
import {emailAccountError} from '../utils/emailRegistration';
import {useSiteLanguage} from '../i18n/react';
import {tx,systemText} from '../i18n/core';
import {BRAND_NAME} from '../config/brand';
import type {AppView} from '../types/salon';
export function LoginPage({onNavigate,onLoginSuccess,landing=false}:{landing?:boolean;onNavigate:(view:AppView)=>void;onLoginSuccess:()=>void}){
 useSiteLanguage();const {user,authReady,authActionLoading,authError,customerProfile,profileLoading,signIn,signOut}=useFirebase();
 const [mode,setMode]=useState<'login'|'choose'|'customer'|'owner'>('login');const [showPassword,setShowPassword]=useState(false);const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [busy,setBusy]=useState(false);const guard=useRef(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const incomplete=Boolean(user&&!profileLoading&&!customerProfile&&user.providerData.some(p=>p.providerId==='password'));
 const owner=mode==='owner'||(mode==='login'&&incomplete&&storedRegistrationOwner());
 async function login(event:FormEvent){event.preventDefault();if(guard.current||authActionLoading)return;guard.current=true;setBusy(true);setError('');setNotice('');try{const result=await loginWithEmail(email,password);setPassword('');if(result.emailVerified&&await hasRegisteredEmailProfile(result))onLoginSuccess();}catch(e){setError(emailAccountError(e));}finally{guard.current=false;setBusy(false);}}
 async function google(){if(guard.current||authActionLoading)return;guard.current=true;setBusy(true);setError('');try{if(await signIn())onLoginSuccess();}finally{guard.current=false;setBusy(false);}}
 async function reset(){if(guard.current)return;if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){setError(tx('emailAccount.invalidEmail'));return;}guard.current=true;setBusy(true);setError('');try{await resetAccountPassword(email);setNotice(tx('emailAccount.resetSent'));}catch(e){setError(emailAccountError(e));}finally{guard.current=false;setBusy(false);}}
 const done=()=>{setMode('login');onLoginSuccess();};
 return <div className={'sk-page sk-auth-page'+(owner&&mode!=='login'?' is-owner-register':'')}>
 {!landing&&<Button variant="ghost" iconLeft={ArrowLeft} onClick={()=>onNavigate({name:'home'})}>{tx('auth.md4b90a55c0')}</Button>}
 {owner&&mode!=='login'||owner&&incomplete?<EmailRegistrationForm key="owner" owner onBusyChange={setBusy} onDone={done} onCancel={()=>{setMode('login');if(user&&!customerProfile)void signOut();}}/>:
 <div className={'sk-access-grid'+(mode==='customer'?' is-registration':'')}>
 <section className="sk-access-message"><div className="sk-registration-symbol"><CalendarDays size={34}/></div>{mode==='customer'?<h1>{tx('sketch.customerBenefits')}</h1>:<ClickHeadline/>}<p>{tx(mode==='customer'?'emailAccount.chooseAccount':'sketch.accessDescription')}</p><ul>{[0,1,2].map(i=><li key={i}><CheckCircle2 size={20}/><span>{tx((mode==='customer'?'sketch.customerBenefit':'sketch.accessBenefit')+i)}</span></li>)}</ul>{mode!=='customer'&&<Button variant="primary" iconRight={ArrowRight} onClick={()=>onNavigate({name:'directory'})}>{tx('sketch.showSalons')}</Button>}</section>
 {mode==='login'&&!incomplete&&<AccessPreview/>}
 <section className="sk-auth-card" aria-busy={!authReady||busy}>
 {!authReady&&<p role="status">{tx('auth.me16c98a61e')}</p>}
 {mode==='customer'||incomplete?<><EmailRegistrationForm key="customer" owner={false} onBusyChange={setBusy} onDone={done} onCancel={()=>{setMode('login');if(user&&!customerProfile)void signOut();}}/>{!user&&<Button variant="secondary" onClick={()=>void google()} disabled={busy||authActionLoading}>{tx('auth.m38b749c6be')}</Button>}</>:user?<WelcomeAccountCard key={user.uid} onNavigate={onNavigate}/>:<>
 <h2>{tx('forest.welcome')}</h2><p className="sk-muted">{tx('forest.loginDescription')}</p><div className="sk-auth-tabs" role="group" aria-label={tx('emailAccount.chooseAccount')}><button type="button" aria-pressed={mode==='login'} disabled={busy||!authReady} onClick={()=>setMode('login')}>{tx('emailAccount.login')}</button><button type="button" aria-pressed={mode!=='login'} disabled={busy||!authReady} onClick={()=>setMode('choose')}>{tx('forest.registration')}</button></div>
 {mode==='choose'?<div className="sk-account-choices"><Button variant="secondary" onClick={()=>setMode('customer')}>{tx('emailAccount.imCustomer')}</Button><Button variant="secondary" onClick={()=>setMode('owner')}>{tx('emailAccount.imOwner')}</Button></div>:<><form onSubmit={event=>void login(event)} className="sk-login-form"><fieldset disabled={busy||authActionLoading||!authReady}><label><span>{tx('emailAccount.email')}</span><div><Mail size={17}/><input type="email" required maxLength={160} placeholder={tx('sketch.emailPlaceholder')} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></div></label><label><span>{tx('emailAccount.password')}</span><div><LockKeyhole size={17}/><input type={showPassword?'text':'password'} required placeholder={tx('sketch.passwordPlaceholder')} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="sk-password-eye" aria-label={tx(showPassword?'forest.hidePassword':'forest.showPassword')} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label></fieldset><button type="button" className="sk-forgot-password" disabled={busy} onClick={()=>void reset()}>{tx('emailAccount.forgot')}</button>{(error||authError)&&<p className="sk-alert" role="alert">{error||systemText(authError??'')}</p>}{notice&&<p role="status">{notice}</p>}<Button variant="primary" fullWidth loading={busy} type="submit" disabled={busy||authActionLoading||!authReady}>{tx('emailAccount.login')}</Button></form><div className="sk-or"><span>{tx('sketch.or')}</span></div><Button variant="secondary" fullWidth loading={authActionLoading} disabled={busy||authActionLoading||!authReady} onClick={()=>void google()}><span className="sk-google">G</span>{tx('auth.m38b749c6be')}</Button><div className="sk-account-choices"><Button variant="secondary" disabled={busy} onClick={()=>setMode('customer')}><UserRound size={20}/><span>{tx('emailAccount.imCustomer')}<small>{tx('sketch.customerChoice')}</small></span></Button><Button variant="secondary" disabled={busy} onClick={()=>setMode('owner')}><Store size={20}/><span>{tx('emailAccount.imOwner')}<small>{tx('sketch.ownerChoice')}</small></span></Button></div></>}
 <button type="button" className="sk-guest-link" onClick={()=>onNavigate({name:'directory'})}>{tx('forest.guestBrowse')} →</button></>}
 </section></div>}
 </div>;
}
