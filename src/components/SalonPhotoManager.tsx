import {Button} from './ui/Button.jsx';
import {systemText,tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';
import {useId,useRef,useState} from 'react';
import {ImagePlus,Trash2} from 'lucide-react';
import {IMAGE_SIZES} from '../data/salonImages';
import type {Salon} from '../types/salon';
import {useSalonPhotos} from '../hooks/useSalonPhotos';
import {saveSalonPhoto} from '../services/salonMediaService';
import {compressSalonPhoto} from '../utils/salonPhoto';
import {ImageWithFallback} from './ImageWithFallback';

function PhotoSlot({salonId,slot,label,src}:{salonId:string;slot:string;label:string;src?:string}) {
  useSiteLanguage();
  const id=useId(),fileInput=useRef<HTMLInputElement>(null),busyRef=useRef(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[dragging,setDragging]=useState(false);
  async function run(action:()=>Promise<void>) {
    if(busyRef.current)return;
    busyRef.current=true;setBusy(true);setError('');setDragging(false);
    try {await action();}
    catch {setError(tx('salon.m0989371423'));}
    finally {busyRef.current=false;setBusy(false);}
  }
  function upload(file:File|undefined) {
    if(file)void run(async()=>saveSalonPhoto(salonId,slot,await compressSalonPhoto(file)));
  }
  return <section className="sb-photo-slot" aria-labelledby={id+'-title'} aria-busy={busy}>
    <h4 id={id+'-title'} className="text-sm font-semibold">{label}</h4>
    {src?<><div className="sb-photo-preview">
      <ImageWithFallback loading="lazy" sizes={IMAGE_SIZES.photoManagerPreview} src={src} alt={label} width={480} height={280}/>
    </div>
      <Button surface loading={busy} type="button" className="sb-photo-delete" disabled={busy} aria-label={tx('salon.photoUpload.remove',{label})} onClick={()=>void run(()=>saveSalonPhoto(salonId,slot,null))}>
        <Trash2 size={16} aria-hidden="true"/><span>{tx('salon.m261c097c04')}</span>
      </Button>
    </>:<>
      <input ref={fileInput} id={id+'-file'} type="file" hidden tabIndex={-1} accept="image/jpeg,image/png,image/webp" disabled={busy} aria-label={label+tx('salon.mf3a494abad')} onChange={event=>{const file=event.target.files?.[0];event.target.value='';upload(file);}}/>
      <Button loading={busy} type="button" className="sb-photo-dropzone" data-dragging={dragging||undefined} disabled={busy} aria-describedby={id+'-formats'} onClick={()=>fileInput.current?.click()}
        onDragOver={(event: import('react').DragEvent<HTMLElement>)=>{event.preventDefault();event.dataTransfer.dropEffect=busy?'none':'copy';if(!busy)setDragging(true);}}
        onDragLeave={(event: import('react').DragEvent<HTMLElement>)=>{if(!(event.relatedTarget instanceof Node)||!event.currentTarget.contains(event.relatedTarget))setDragging(false);}}
        onDrop={(event: import('react').DragEvent<HTMLElement>)=>{event.preventDefault();setDragging(false);if(!busy)upload(event.dataTransfer.files?.[0]);}}>
        <ImagePlus size={24} aria-hidden="true"/>
        <span className="font-semibold">{busy?tx('salon.m21c7741bda'):tx('salon.photoUpload.dropzone')}</span>
        <span id={id+'-formats'} className="text-xs text-[color:var(--text-muted)]">{tx('salon.photoUpload.formats')}</span>
      </Button>
    </>}
    {busy&&<p role="status" className="text-xs text-[color:var(--text-muted)]">{tx('salon.m21c7741bda')}</p>}
    {error&&<p role="alert" className="text-xs text-[color:var(--danger)]">{systemText(error)}</p>}
  </section>;
}
export function SalonPhotoManager({salon,compact=false}:{salon:Salon;compact?:boolean}) {
  useSiteLanguage();
  const id=useId();
  const {photos,error}=useSalonPhotos(salon.id,true);
  const gallery=[
    {slot:'cover',label:tx('salon.m726cc74b79')},
    ...Array.from({length:4},(_,index)=>({
      slot:'gallery-'+(index+1),label:`${tx('salon.m36c2735862')} ${index+1}`,
    })),
  ];
  return <div data-compact={compact} className="tirmo-photo-editor">
    {error&&<p role="alert">{systemText(error)}</p>}
    <section aria-labelledby={id+'-gallery'}>
      <h3 id={id+'-gallery'}>{tx('salonManagement.gallery')}</h3>
      <div className="sb-photo-grid">{gallery.map(({slot,label})=>
        <PhotoSlot key={slot} salonId={salon.id} slot={slot} label={label} src={photos[slot]}/>)}
      </div>
    </section>
    {salon.staff.length>0&&<section aria-labelledby={id+'-staff'}>
      <h3 id={id+'-staff'}>{tx('salonManagement.staff')}</h3>
      <div className="sb-photo-grid">{salon.staff.map(staff=>{
        const slot='staff-'+staff.id;
        return <PhotoSlot key={slot} salonId={salon.id} slot={slot} label={staff.fullName} src={photos[slot]}/>;
      })}</div>
    </section>}
  </div>;
}
