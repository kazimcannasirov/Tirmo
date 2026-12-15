import {useEffect,useId,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,MailCheck,RotateCcw} from 'lucide-react';
import {auth} from '../firebase';
import {Button} from './ui/Button.jsx';
import {CategoryChoices} from './CategoryChoices';
import {OwnerPlanPicker} from './OwnerPlanPicker';
import {isOwnerPlan,type OwnerPlan} from '../utils/subscriptionPolicy';
import {CITY_OPTIONS} from '../utils/salonRegistration';
import {BRAND_STORAGE_PREFIX} from '../config/brand';
import {tx,systemText} from '../i18n/core';
import {createEmailAccount,sendAccountVerification,completeEmailRegistration} from '../services/emailAccountService';
import {emailAccountError,validateEmailRegistration,type EmailRegistrationInput} from '../utils/emailRegistration';
import type {CityName} from '../types/salon';
const storageKey=()=>BRAND_STORAGE_PREFIX+'-registration:'+auth.currentUser?.uid;
function initial(owner:boolean):EmailRegistrationInput{
 const blank:EmailRegistrationInput={displayName:auth.currentUser?.displayName??'',email:auth.currentUser?.email??'',phone:'',age:'',password:'',salonName:'',city:'Bakı',district:'',address:'',categories:[],businessPhone:'',description:'',serviceName:'',servicePrice:'',serviceDuration:'45'};
 try{const raw=sessionStorage.getItem(storageKey());if(raw){const saved=JSON.parse(raw);if(saved.owner===owner&&saved.uid===auth.currentUser?.uid)return {...blank,...saved.input,password:''};}}catch{/* Optional draft storage. */}return blank;
}
export function storedRegistrationOwner(){try{return JSON.parse(sessionStorage.getItem(storageKey())??'{}').owner===true;}catch{return false;}}
export function EmailRegistrationForm({owner,embedded=false,initialPlan,onDone,onCancel,onBusyChange}:{owner:boolean;embedded?:boolean;initialPlan?:OwnerPlan;onDone:(input:EmailRegistrationInput)=>void;onCancel:()=>void;onBusyChange:(busy:boolean)=>void}){
 const [input,setInput]=useState(()=>{const saved=initial(owner);return {...saved,requestedPlan:saved.requestedPlan??initialPlan};});const [categoryStage,setCategoryStage]=useState(false);const [created,setCreated]=useState(Boolean(auth.currentUser));const [busy,setBusy]=useState(false);const guard=useRef(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const dialog=useRef<HTMLDialogElement>(null);
 const titleId=useId();
 const instructionsId=useId();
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
 async function submit(event:FormEvent){event.preventDefault();if(guard.current)return;if(owner&&!created&&!categoryStage){const firstCheck=validateEmailRegistration({...input,categories:input.categories.length?input.categories:['barber']},true);if(firstCheck){setError(firstCheck);return;}setError('');setCategoryStage(true);return;}const invalid=validateEmailRegistration(created?{...input,password:'verified-account'}:input,owner);if(invalid){if(created)setReviewingDetails(true);setError(invalid);return;}if(created&&reviewingDetails){setError('');setNotice('');setReviewingDetails(false);return;}guard.current=true;setBusy(true);setError('');setNotice('');
 try{if(!created){await createEmailAccount(input,owner);setCreated(true);save(input);setInput(previous=>({...previous,password:''}));await sendAccountVerification();setNotice(tx('emailAccount.verificationSent'));}
 else{await completeEmailRegistration(input,owner);try{sessionStorage.removeItem(storageKey());}catch{/* Optional draft. */}onDone(input);}}
 catch(e){setError(e instanceof Error&&!('code'in e)?e.message:emailAccountError(e));}finally{guard.current=false;setBusy(false);}}
 async function resend(){if(guard.current)return;guard.current=true;setBusy(true);setError('');try{await sendAccountVerification();setNotice(tx('emailAccount.verificationSent'));}catch(e){setError(emailAccountError(e));}finally{guard.current=false;setBusy(false);}}
 const field=(key:keyof EmailRegistrationInput,type='text',maxLength=160)=><label className="sb-email-field" key={key}><span>{tx('emailAccount.'+key)}</span><input name={key} type={type} required maxLength={maxLength} value={String(input[key])} readOnly={created&&key==='email'} autoComplete={key==='displayName'?'name':key==='email'?'email':key==='phone'?'tel':key==='password'?'new-password':'off'} minLength={key==='password'?8:undefined} onChange={event=>set(key,event.target.value)}/></label>;
 if(owner&&!isOwnerPlan(input.requestedPlan))return <OwnerPlanPicker onBack={onCancel} onSelect={requestedPlan=>{const next={...input,requestedPlan};setInput(next);if(created)save(next);}}/>;
 const Heading=embedded?'h2':'h1';
 return <form className={'sk-registration-form'+(owner?' is-owner':'')} onSubmit={event=>void submit(event)} aria-busy={busy}><Heading className="sk-registration-title">{tx(categoryStage&&!created?'sketch.chooseCategory':owner?'emailAccount.ownerRegister':'emailAccount.customerRegister')}</Heading><p className="sk-muted">{tx(categoryStage&&!created?'sketch.chooseCategoryDescription':owner?'emailAccount.pendingHint':'sketch.customerRegistrationDescription')}</p>
 {categoryStage&&!created?<><CategoryChoices categories={input.categories} onChange={categories=>setInput(previous=>({...previous,categories}))}/></>:<fieldset disabled={busy} className={owner?'sk-owner-registration-fields':'sk-customer-registration-fields'}><section><h2>{owner?'1. ':''}{tx(owner?'sketch.accountDetails':'emailAccount.customerRegister')}</h2>{field('displayName','text',80)}{field('email','email')}{field('phone','tel',30)}{!owner&&<label className="sb-email-field"><span>{tx('reputation.age')}</span><input name="age" inputMode="numeric" pattern="[0-9]+" required value={input.age??''} onChange={event=>set('age',event.target.value)}/></label>}{!created&&field('password','password',128)}</section>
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
