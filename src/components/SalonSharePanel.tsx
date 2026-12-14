import {Button} from './ui/Button.jsx';
import {useEffect,useId,useRef,useState} from 'react';
import {Check,Copy,Download,Link as LinkIcon,Share2,X} from 'lucide-react';
import type {Salon} from '../types/salon';
import {tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';
import {canShareSalon,salonShareUrl,shareAddressKind,salonQrFilename} from '../utils/salonSharing';
interface Props {salon:Pick<Salon,'name'|'slug'|'isDemo'|'approvalStatus'|'staff'|'services'>}
export function SalonSharePanel({salon}:Props){
 useSiteLanguage();const id=useId(),[open,setOpen]=useState(false),[copied,setCopied]=useState(false),[qr,setQr]=useState(''),[qrFailed,setQrFailed]=useState(false),[error,setError]=useState<'copyError'|'qrError'|'shareError'|null>(null),[sharing,setSharing]=useState(false),[retry,setRetry]=useState(0);
 const input=useRef<HTMLInputElement>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),generation=useRef(0);
 const [target,setTarget]=useState('');
 const staff=salon.staff.filter(member=>member.isActive!==false);
 const services=salon.services.filter(service=>service.isActive!==false);
 const staffId=staff.find(member=>'staff:'+member.id===target)?.id;
 const serviceId=services.find(service=>'service:'+service.id===target)?.id;
 let url='';try{url=salonShareUrl(window.location.href,salon.slug,{initialStaffId:staffId,initialServiceId:serviceId});}catch{/* Display a local translated error. */}
 const eligible=canShareSalon(salon),kind=url?shareAddressKind(url):'local';
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 useEffect(()=>{if(!open||!eligible||!url)return;const version=++generation.current;let live=true;setQr('');setQrFailed(false);setError(old=>old==='qrError'?null:old);
  void import('qrcode').then(module=>module.default.toDataURL(url,{width:768,margin:4,errorCorrectionLevel:'M',color:{dark:'#141210',light:'#FFFFFF'}})).then(data=>{if(live&&generation.current===version)setQr(data);}).catch(()=>{if(live&&generation.current===version)setQrFailed(true);});return()=>{live=false;};
 },[open,eligible,url,retry]);
 useEffect(()=>{setCopied(false);setError(null);},[url]);
 async function copy(){setError(null);setCopied(false);let success=false;
  try{await navigator.clipboard.writeText(url);success=true;}catch{try{input.current?.focus();input.current?.select();success=document.execCommand('copy');}catch{/* Manual selection remains available. */}}
  if(success){setCopied(true);if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>setCopied(false),2500);}else{input.current?.focus();input.current?.select();setError('copyError');}
 }
 async function nativeShare(){if(!navigator.share||sharing)return;setSharing(true);setError(null);try{await navigator.share({title:salon.name,text:tx('mySalons.share.message',{name:salon.name}),url});}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setError('shareError');}finally{setSharing(false);}}
 return <section data-testid="salon-share-panel" className="m-4 sm:m-6 border border-[color:var(--sb-border)] rounded-[18px] bg-[var(--sb-card)]" aria-label={tx('mySalons.share.title')}>
  <Button variant="secondary" type="button" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)} className="flex items-center justify-between gap-3 w-full text-left"><span className="inline-flex items-center gap-2 min-w-0"><Share2 size={17} aria-hidden="true"/>{tx('mySalons.share.title')}</span>{open?<X size={17} aria-hidden="true"/>:<LinkIcon size={17} aria-hidden="true"/>}</Button>
  {open&&<div id={id} className="p-4 pt-0 space-y-4 min-w-0">
   {!eligible?<p className="text-sm text-[color:var(--sb-muted)]">{tx('mySalons.share.approval')}</p>:!url?<p role="alert" className="text-sm text-[color:var(--sb-error)]">{tx('mySalons.share.urlError')}</p>:<>
    <label className="block text-sm">{tx('quickBooking.shareTarget')}
     <select value={staffId||serviceId?target:''} onChange={event=>setTarget(event.target.value)} className="block w-full min-h-11 mt-1 px-3 bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-xl">
      <option value="">{tx('quickBooking.entireSalon')}</option>
      <optgroup label={tx('staffPublic.team')}>{staff.map(member=><option key={member.id} value={'staff:'+member.id}>{member.fullName}</option>)}</optgroup>
      <optgroup label={tx('sketch.service')}>{services.map(service=><option key={service.id} value={'service:'+service.id}>{service.name}</option>)}</optgroup>
     </select>
    </label>
    <label className="block text-xs text-[color:var(--sb-muted)]" htmlFor={id+'-link'}>{tx('mySalons.share.link')}</label>
    <input ref={input} id={id+'-link'} aria-label={tx('mySalons.share.link')} type="text" readOnly dir="ltr" value={url} onFocus={e=>e.currentTarget.select()} className="block w-full min-w-0 min-h-11 px-3 py-2 rounded-xl border border-[color:var(--sb-border)] bg-[var(--sb-bg)] text-base sm:text-sm text-[color:var(--sb-ink)]"/>
    {kind!=='public'&&<p className="text-xs leading-relaxed text-[color:var(--sb-muted)]">{tx('mySalons.share.'+(kind==='local'?'local':'temporary'))}</p>}
    <p className="text-xs text-[color:var(--sb-muted)]">{tx('quickBooking.instagramHint')}</p>
    <div className="flex flex-wrap gap-2">
     <Button variant="primary" type="button" onClick={()=>void copy()} className="sb-button-primary inline-flex gap-2 items-center">{copied?<Check size={16} aria-hidden="true"/>:<Copy size={16} aria-hidden="true"/>}{tx('mySalons.share.'+(copied?'copied':'copy'))}</Button>
     <Button variant="secondary" as={"a"} className="sb-button-outline inline-flex items-center" href={'https://wa.me/?text='+encodeURIComponent(tx('mySalons.share.message',{name:salon.name})+'\n'+url)} target="_blank" rel="noopener noreferrer">{tx('mySalons.share.whatsapp')}</Button>
     {typeof navigator.share==='function'&&<Button variant="secondary" loading={sharing} type="button" disabled={sharing} className="sb-button-outline inline-flex gap-2 items-center" onClick={()=>void nativeShare()}><Share2 size={16} aria-hidden="true"/>{tx('mySalons.share.native')}</Button>}
    </div>
    <div className="flex flex-col sm:flex-row gap-4 items-start border-t border-[color:var(--sb-border)] pt-4">
     <div className="w-40 h-40 shrink-0 rounded-xl overflow-hidden bg-white flex items-center justify-center">{qr?<img src={qr} alt={tx('mySalons.share.qrAlt',{name:salon.name})} width={160} height={160}/>:<span role="status" className="text-xs p-3 text-center text-[color:var(--sb-muted)]">{tx('mySalons.share.'+(qrFailed?'qrError':'loading'))}</span>}</div>
     <div className="min-w-0 space-y-3"><p className="text-sm text-[color:var(--sb-muted)]">{tx('mySalons.share.qrHint')}</p>{qr?<Button variant="secondary" as={"a"} href={qr} download={salonQrFilename(salon.slug)} className="sb-button-outline inline-flex gap-2 items-center"><Download size={16} aria-hidden="true"/>{tx('mySalons.share.download')}</Button>:qrFailed&&<Button variant="secondary" type="button" className="sb-button-outline" onClick={()=>setRetry(n=>n+1)}>{tx('mySalons.share.retry')}</Button>}</div>
    </div>
    <p role={error?'alert':'status'} aria-live="polite" className={'text-xs '+(error?'text-[color:var(--sb-error)]':'text-[color:var(--sb-muted)]')}>{error?tx('mySalons.share.'+error):copied?tx('mySalons.share.copied'):''}</p>
   </>}
  </div>}
 </section>;
}
