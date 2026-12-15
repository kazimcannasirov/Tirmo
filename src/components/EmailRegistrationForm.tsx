import {useEffect,useId,useMemo,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,Check,Circle,Eye,EyeOff,MailCheck,RotateCcw} from 'lucide-react';
import {auth} from '../firebase';
import {Button} from './ui/Button.jsx';
import {CategoryChoices} from './CategoryChoices';
import {Flag} from './LanguageSwitcher';
import {RegistrationBirthDate} from './RegistrationBirthDate';
import {OwnerPlanPicker} from './OwnerPlanPicker';
import {isOwnerPlan,type OwnerPlan} from '../utils/subscriptionPolicy';
import {CITY_OPTIONS} from '../utils/salonRegistration';
import {BRAND_STORAGE_PREFIX} from '../config/brand';
import {tx,systemText} from '../i18n/core';
import {createEmailAccount,sendAccountVerification,completeEmailRegistration} from '../services/emailAccountService';
import {emailAccountError,validateEmailRegistration,registrationPhoneDigits,REGISTRATION_EMAIL_DOMAINS,REGISTRATION_PASSWORD_RULES,type EmailRegistrationInput} from '../utils/emailRegistration';
import type {CityName} from '../types/salon';
const storageKey=()=>BRAND_STORAGE_PREFIX+'-registration:'+auth.currentUser?.uid;
function initial(owner:boolean):EmailRegistrationInput{
 const blank:EmailRegistrationInput={displayName:auth.currentUser?.displayName??'',email:auth.currentUser?.email??'',phone:'',age:'',password:'',salonName:'',city:'Bakı',district:'',address:'',categories:[],businessPhone:'',description:'',serviceName:'',servicePrice:'',serviceDuration:'45'};
 try{const raw=sessionStorage.getItem(storageKey());if(raw){const saved=JSON.parse(raw);if(saved.owner===owner&&saved.uid===auth.currentUser?.uid){const phone=registrationPhoneDigits(saved.input.phone??'');return {...blank,...saved.input,phone:phone?'+994'+phone:'',password:''};}}}catch{/* Optional draft storage. */}return blank;
}
export function storedRegistrationOwner(){try{return JSON.parse(sessionStorage.getItem(storageKey())??'{}').owner===true;}catch{return false;}}
export function EmailRegistrationForm({owner,embedded=false,initialPlan,onDone,onCancel,onBusyChange}:{owner:boolean;embedded?:boolean;initialPlan?:OwnerPlan;onDone:(input:EmailRegistrationInput)=>void;onCancel:()=>void;onBusyChange:(busy:boolean)=>void}){
 const [input,setInput]=useState(()=>{const saved=initial(owner);return {...saved,requestedPlan:saved.requestedPlan??initialPlan};});const [categoryStage,setCategoryStage]=useState(false);const [created,setCreated]=useState(Boolean(auth.currentUser));const [busy,setBusy]=useState(false);const guard=useRef(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const dialog=useRef<HTMLDialogElement>(null);
 const titleId=useId();
 const instructionsId=useId();
 const passwordId=useId();
 const passwordRulesId=useId();
 const [showPassword,setShowPassword]=useState(false);
 const [estimateStrength,setEstimateStrength]=useState<typeof import('zxcvbn').default>();
 useEffect(()=>{
  if(created)return;
  let cancelled=false;
  void import('zxcvbn').then(({default:estimate})=>{
   if(!cancelled)setEstimateStrength(()=>estimate);
  }).catch(()=>{/* Registration validation is independent of the estimator. */});
  return ()=>{cancelled=true;};
 },[created]);
 const passwordChecks=Object.entries(REGISTRATION_PASSWORD_RULES).map(([rule,check])=>({rule,passed:check(input.password)}));
 const passwordScore=useMemo(()=>input.password&&estimateStrength?estimateStrength(input.password,[input.displayName,input.email.split('@')[0],'Tirmo'].filter(Boolean)).score:undefined,[estimateStrength,input.password,input.displayName,input.email]);
 const strengthLevel=passwordScore===undefined?0:passwordScore+1;
 const strengthLabel=tx(`registrationPasswordLevels.${strengthLevel}`);
 const [reviewingDetails,setReviewingDetails]=useState(false);
 const verificationOpen=created&&!reviewingDetails&&(!owner||isOwnerPlan(input.requestedPlan));
 useEffect(()=>{
  const panel=dialog.current;
  if(!panel||!verificationOpen)return;
  panel.showModal();
  return ()=>panel.close();
 },[verificationOpen]);
 function reviewDetails(){setReviewingDetails(true);setError('');setNotice('');}
 useEffect(()=>{onBusyChange(busy);return()=>onBusyChange(false);},[busy,onBusyChange]);
 const save=(values:EmailRegistrationInput)=>{try{if(auth.currentUser)sessionStorage.setItem(storageKey(),JSON.stringify({uid:auth.currentUser.uid,owner,input:{...values,password:''}}));}catch{/* Verification remains available without storage. */}};
 const set=(key:keyof EmailRegistrationInput,value:string)=>{setInput(previous=>{const next={...previous,[key]:value};if(created)save(next);return next;});};
 const [savedFirstName,...savedLastName]=input.displayName.trim().split(/\s+/);
 const firstName=input.firstName??savedFirstName;
 const lastName=input.lastName??savedLastName.join(' ');
 function setName(key:'firstName'|'lastName',value:string){
  const next={...input,firstName,lastName,[key]:value};
  next.displayName=[next.firstName.trim(),next.lastName.trim()].filter(Boolean).join(' ');
  setInput(next);
  if(created)save(next);
 }
 const [emailLocal,emailDomain='']=input.email.trim().split('@');
 const domains=!created&&emailLocal&&!/\s/.test(emailLocal)&&input.email.split('@').length<=2&&!REGISTRATION_EMAIL_DOMAINS.some(domain=>domain===emailDomain.toLowerCase())
  ?REGISTRATION_EMAIL_DOMAINS.filter(domain=>domain.startsWith(emailDomain.toLowerCase())):[];
 async function submit(event:FormEvent){event.preventDefault();if(guard.current)return;if(owner&&!created&&!categoryStage){const firstCheck=validateEmailRegistration({...input,categories:input.categories.length?input.categories:['barber']},true);if(firstCheck){setError(firstCheck);return;}setError('');setCategoryStage(true);return;}const invalid=validateEmailRegistration(created?{...input,password:'verified-account'}:input,owner,created);if(invalid){if(created)setReviewingDetails(true);setError(invalid);return;}if(created&&reviewingDetails){setError('');setNotice('');setReviewingDetails(false);return;}guard.current=true;setBusy(true);setError('');setNotice('');
 try{if(!created){await createEmailAccount(input,owner);setCreated(true);save(input);setInput(previous=>({...previous,password:''}));await sendAccountVerification();setNotice(tx('emailAccount.verificationSent'));}
 else{await completeEmailRegistration(input,owner);try{sessionStorage.removeItem(storageKey());}catch{/* Optional draft. */}onDone(input);}}
 catch(e){setError(e instanceof Error&&!('code'in e)?e.message:emailAccountError(e));}finally{guard.current=false;setBusy(false);}}
 async function resend(){if(guard.current)return;guard.current=true;setBusy(true);setError('');try{await sendAccountVerification();setNotice(tx('emailAccount.verificationSent'));}catch(e){setError(emailAccountError(e));}finally{guard.current=false;setBusy(false);}}
 const field=(key:keyof EmailRegistrationInput,type='text',maxLength=160)=><label className="sb-email-field" key={key}><span>{tx('emailAccount.'+key)}</span><input name={key} type={type} required maxLength={maxLength} value={String(input[key])} readOnly={created&&key==='email'} autoComplete={key==='displayName'?'name':key==='email'?'email':key==='phone'?'tel':key==='password'?'new-password':'off'} minLength={key==='password'?8:undefined} onChange={event=>set(key,event.target.value)}/></label>;
 if(owner&&!isOwnerPlan(input.requestedPlan))return <OwnerPlanPicker onBack={onCancel} onSelect={requestedPlan=>{const next={...input,requestedPlan};setInput(next);if(created)save(next);}}/>;
 const Heading=embedded?'h2':'h1';
 return <form className={'sk-registration-form'+(owner?' is-owner':'')} onSubmit={event=>void submit(event)} aria-busy={busy}><Heading className="sk-registration-title">{tx(categoryStage&&!created?'sketch.chooseCategory':owner?'emailAccount.ownerRegister':'emailAccount.customerRegister')}</Heading><p className="sk-muted">{tx(categoryStage&&!created?'sketch.chooseCategoryDescription':owner?'emailAccount.pendingHint':'sketch.customerRegistrationDescription')}</p>
 {categoryStage&&!created?<><CategoryChoices categories={input.categories} onChange={categories=>setInput(previous=>({...previous,categories}))}/></>:<fieldset disabled={busy} className={owner?'sk-owner-registration-fields':'sk-customer-registration-fields'}><section>
  <h2>{owner?'1. ':''}{tx(owner?'sketch.accountDetails':'emailAccount.customerRegister')}</h2>
  <div className="tirmo-registration-names">
   <label className="sb-email-field"><span>{tx('registrationDetails.firstName')}</span><input name="firstName" autoComplete="given-name" required maxLength={40} value={firstName} onChange={event=>setName('firstName',event.target.value)}/></label>
   <label className="sb-email-field"><span>{tx('registrationDetails.lastName')}</span><input name="lastName" autoComplete="family-name" required maxLength={40} value={lastName} onChange={event=>setName('lastName',event.target.value)}/></label>
  </div>
  <div className="tirmo-registration-email">
   {field('email','email')}
   {domains.length>0&&<div className="tirmo-registration-domains" role="group" aria-label={tx('registrationDetails.domains')}>
    {domains.map(domain=><button key={domain} type="button" onClick={()=>set('email',`${emailLocal}@${domain}`)}>{emailLocal}@<strong>{domain}</strong></button>)}
   </div>}
  </div>
  <label className="sb-email-field"><span>{tx('emailAccount.phone')}</span><span className="tirmo-registration-phone">
   <span className="tirmo-registration-prefix"><Flag lang="az"/>+994</span>
   <input name="phone" type="tel" autoComplete="tel-national" inputMode="numeric" required pattern="[0-9]{9}" placeholder="50 123 45 67" value={registrationPhoneDigits(input.phone)} onChange={event=>set('phone','+994'+registrationPhoneDigits(event.target.value))}/>
  </span></label>
  {!owner&&<RegistrationBirthDate value={input.birthDate??''} onChange={(birthDate,age)=>{
   const next={...input,birthDate,age:String(age)};
   setInput(next);
   if(created)save(next);
  }}/>}
  {!created&&<div className="sb-email-field tirmo-registration-password" data-filled={Boolean(input.password)}>
   <label htmlFor={passwordId}>{tx('emailAccount.password')}</label>
   <div className="tirmo-password-control">
    <input id={passwordId} name="password" type={showPassword?'text':'password'} autoComplete="new-password" required maxLength={128} aria-describedby={passwordRulesId} value={input.password} onChange={event=>set('password',event.target.value)}/>
    <button className="tirmo-registration-icon tirmo-password-eye" type="button" aria-label={tx(showPassword?'registrationCredentials.hidePassword':'registrationCredentials.showPassword')} aria-pressed={showPassword} onPointerDown={event=>{if(event.button===0)event.preventDefault();}} onClick={()=>setShowPassword(value=>!value)}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button>
   </div>
   <div className="tirmo-password-rules" id={passwordRulesId}>
    <div className="tirmo-password-summary" data-strength={strengthLevel}><p>{tx('registrationPasswordStrength')}</p><span>{strengthLabel}</span></div>
    <div className="tirmo-password-meter" role="meter" aria-label={tx('registrationPasswordStrength')} aria-valuemin={0} aria-valuemax={5} aria-valuenow={strengthLevel} aria-valuetext={strengthLabel} data-strength={strengthLevel}>
     {Array.from({length:5},(_,index)=><span key={index} data-active={index<strengthLevel}/>)}
    </div>
    <ul>{passwordChecks.map(({rule,passed})=><li key={rule} data-passed={passed}>{passed?<Check size={15} aria-hidden="true"/>:<Circle size={12} aria-hidden="true"/>}<span>{tx('registrationCredentials.passwordRules.'+rule)}<span className="sr-only"> — {tx(passed?'registrationCredentials.done':'registrationCredentials.pending')}</span></span></li>)}</ul>
   </div>
  </div>}
 </section>
 {owner&&<section><h2>2. {tx('emailAccount.salonDetails')}</h2><div className="sk-owner-input-grid">{field('salonName','text',100)}<label className="sb-email-field"><span>{tx('emailAccount.city')}</span><select value={input.city} onChange={event=>set('city',event.target.value as CityName)}>{CITY_OPTIONS.map(city=><option key={city} value={city}>{systemText(city)}</option>)}</select></label>{field('district','text',80)}{field('address','text',180)}{field('businessPhone','tel',30)}</div><details className="sk-category-select"><summary>{tx('emailAccount.category')} · {input.categories.length}</summary><CategoryChoices categories={input.categories} onChange={categories=>setInput(previous=>{const next={...previous,categories};if(created)save(next);return next;})}/></details><label className="sb-email-field"><span>{tx('emailAccount.description')}</span><textarea required minLength={10} maxLength={1500} value={input.description} onChange={event=>set('description',event.target.value)}/></label><h3>{tx('emailAccount.firstService')}</h3><div className="sk-owner-service-inputs">{field('serviceName','text',100)}{field('servicePrice','number',10)}{field('serviceDuration','number',3)}</div></section>}</fieldset>}
 {!verificationOpen&&error&&<p role="alert" className="sk-alert">{error}</p>}<div className="sk-registration-actions">{!embedded&&<Button type="button" variant="ghost" disabled={busy} onClick={()=>{if(categoryStage&&!created)setCategoryStage(false);else onCancel();}}>{tx('emailAccount.back')}</Button>}<Button type="submit" variant="primary" loading={busy} disabled={busy||(categoryStage&&!created&&input.categories.length===0)}>{tx(created?'emailAccount.verifyTitle':owner&&!categoryStage?'sketch.continue':categoryStage?'sketch.continue':'emailAccount.register')}</Button></div>{!owner&&!created&&<p className="sk-verification-note">{tx('sketch.emailVerificationHint')}</p>}
 <dialog ref={dialog} className="tirmo-verification-dialog" data-lenis-prevent aria-labelledby={titleId} aria-describedby={instructionsId} aria-busy={busy} onCancel={event=>{event.preventDefault();if(!busy)reviewDetails();}}>
  <Button type="button" className="tirmo-verification-back" variant="ghost" iconOnly iconLeft={ArrowLeft} aria-label={tx('emailAccount.back')} disabled={busy} onClick={reviewDetails}/>
  <div className="tirmo-verification-icon"><MailCheck size={28} aria-hidden="true"/></div>
  <h2 id={titleId}>{tx('emailAccount.verifyTitle')}</h2>
  <p id={instructionsId}>{tx('emailAccount.verifyInstructions',{email:input.email})}</p>
  {error&&verificationOpen&&<p className="sk-alert" role="alert">{error}</p>}
  {notice&&<p role="status">{notice}</p>}
  <div className="tirmo-verification-actions">
   <Button type="submit" variant="primary" loading={busy} disabled={busy} fullWidth>{tx('emailAccount.verifiedContinue')}</Button>
   <Button type="button" variant="secondary" iconLeft={RotateCcw} disabled={busy} fullWidth onClick={()=>void resend()}>{tx('emailAccount.resend')}</Button>
  </div>
 </dialog>
 </form>;
}
