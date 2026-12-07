import {Button} from './ui/Button.jsx';
import {systemText,tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';
import {useId,useRef,useState} from 'react';
import {ImagePlus,Trash2,Upload} from 'lucide-react';
import {IMAGE_SIZES} from '../data/salonImages';
import type {Salon} from '../types/salon';
import {useSalonPhotos} from '../hooks/useSalonPhotos';
import {saveSalonPhoto} from '../services/salonMediaService';
import {compressSalonPhoto} from '../utils/salonPhoto';
import {ImageWithFallback} from './ImageWithFallback';

function PhotoSlot({salonId,slot,label,src}:{salonId:string;slot:string;label:string;src?:string}) {
  useSiteLanguage();
  const id=useId(),fileInput=useRef<HTMLInputElement>(null),busyRef=useRef(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[link,setLink]=useState(''),[dragging,setDragging]=useState(false);
  async function run(action:()=>Promise<void>) {
    if(busyRef.current)return;
    busyRef.current=true;setBusy(true);setError('');setDragging(false);
    try {await action();setLink('');}
    catch {setError(tx('salon.m0989371423'));}
    finally {busyRef.current=false;setBusy(false);}
  }
  function upload(file:File|undefined) {
    if(file)void run(async()=>saveSalonPhoto(salonId,slot,await compressSalonPhoto(file)));
  }
  return <section className="sb-photo-slot" aria-labelledby={id+'-title'} aria-busy={busy}>
    <h4 id={id+'-title'} className="text-sm font-semibold">{systemText(label)}</h4>
    {src&&<div className="sb-photo-preview">
      <ImageWithFallback loading="lazy" sizes={IMAGE_SIZES.photoManagerPreview} src={src} alt={systemText(label)} width={480} height={280}/>
      <Button surface loading={busy} type="button" className="sb-photo-delete" disabled={busy} aria-label={tx('salon.photoUpload.remove',{label:systemText(label)})} onClick={()=>void run(()=>saveSalonPhoto(salonId,slot,null))}>
        <Trash2 size={16} aria-hidden="true"/><span>{tx('salon.m261c097c04')}</span>
      </Button>
    </div>}
    <input ref={fileInput} id={id+'-file'} type="file" hidden tabIndex={-1} accept="image/jpeg,image/png,image/webp" disabled={busy} aria-label={systemText(label)+tx('salon.mf3a494abad')} onChange={event=>{const file=event.target.files?.[0];event.target.value='';upload(file);}}/>
    <Button loading={busy} type="button" className="sb-photo-dropzone" data-dragging={dragging||undefined} disabled={busy} aria-describedby={id+'-formats'} onClick={()=>fileInput.current?.click()}
      onDragOver={(event: import('react').DragEvent<HTMLElement>)=>{event.preventDefault();event.dataTransfer.dropEffect=busy?'none':'copy';if(!busy)setDragging(true);}}
      onDragLeave={(event: import('react').DragEvent<HTMLElement>)=>{if(!(event.relatedTarget instanceof Node)||!event.currentTarget.contains(event.relatedTarget))setDragging(false);}}
      onDrop={(event: import('react').DragEvent<HTMLElement>)=>{event.preventDefault();setDragging(false);if(!busy)upload(event.dataTransfer.files?.[0]);}}>
      {src?<ImagePlus size={24} aria-hidden="true"/>:<Upload size={24} aria-hidden="true"/>}
      <span className="font-semibold">{busy?tx('salon.m21c7741bda'):tx('salon.photoUpload.dropzone')}</span>
      <span id={id+'-formats'} className="text-xs text-[color:var(--text-muted)]">{tx('salon.photoUpload.formats')}</span>
    </Button>
    <div className="sb-photo-link">
      <label htmlFor={id+'-link'} className="text-xs text-[color:var(--text-muted)]">{tx('salon.m102058d048')}</label>
      <input id={id+'-link'} type="url" value={link} disabled={busy} onChange={event=>setLink(event.target.value)} placeholder="https://..." className="w-full border border-[color:var(--sb-border)] px-3 py-2 text-sm"/>
      <Button variant="secondary" loading={busy} type="button" className="sb-photo-link-save sb-button-outline" disabled={busy||!link.trim()} onClick={()=>void run(()=>saveSalonPhoto(salonId,slot,link.trim()))}>{tx('salon.m8459efdc2b')}</Button>
    </div>
    {busy&&<p role="status" className="text-xs text-[color:var(--text-muted)]">{tx('salon.m21c7741bda')}</p>}
    {error&&<p role="alert" className="text-xs text-[color:var(--danger)]">{systemText(error)}</p>}
  </section>;
}
function Editor({salon,compact=false}:{salon:Salon;compact?:boolean}) {
  useSiteLanguage();
  const {photos,error}=useSalonPhotos(salon.id,true);
  const slots=[['cover',tx('salon.m726cc74b79')],...Array.from({length:4},(_,i)=>['gallery-'+(i+1),`${tx('salon.m36c2735862')} ${i+1}`]),...salon.staff.map(staff=>['staff-'+staff.id,staff.fullName+tx('salon.medae70aac1')])];
  if(compact)return <div className="sk-compact-photo-editor">{error&&<p role="alert">{systemText(error)}</p>}<PhotoSlot salonId={salon.id} slot="cover" label={tx('salon.m726cc74b79')} src={photos.cover}/><details><summary>{tx('sketch.morePhotos')}</summary><div className="sb-photo-grid">{slots.slice(1).map(([slot,label])=><PhotoSlot key={slot} salonId={salon.id} slot={slot} label={label} src={photos[slot]}/>)}</div></details></div>;
  return <div className="sb-photo-grid">{error&&<p role="alert" className="sm:col-span-2">{systemText(error)}</p>}{slots.map(([slot,label])=><PhotoSlot key={slot} salonId={salon.id} slot={slot} label={label} src={photos[slot]}/>)}</div>;
}
export function SalonPhotoManager({salon,initialOpen=false,compact=false}:{salon:Salon;initialOpen?:boolean;compact?:boolean}) {
  useSiteLanguage();
  const [open,setOpen]=useState(initialOpen);
  return <section data-compact={compact} className="m-4 sm:m-6 p-4 border border-[color:var(--sb-border)] rounded-[18px]">
    <Button variant="secondary" type="button" aria-expanded={open} onClick={()=>setOpen(value=>!value)} className="">{tx('salon.ma9b0542806')+' '}{open?'−':'+'}</Button>
    {open&&<><p className="sb-copy text-xs text-[color:var(--sb-muted)] my-3">{tx('salon.m5b1e6d713b')}</p><Editor salon={salon} compact={compact}/></>}
  </section>;
}
