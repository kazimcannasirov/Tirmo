import {CalendarDays,Clock,MapPin,Scissors,Check} from 'lucide-react';
import {formatDate,tx} from '../i18n/core';
import {addDaysToIsoDate,getBakuClock} from '../utils/availability';

/** Customer-facing illustration only; it never reads or exposes live appointment data. */
export function AccessPreview({wide=false}:{wide?:boolean}={}){
 const times=['10:00','11:30','14:00'];
 const tomorrow=addDaysToIsoDate(getBakuClock().dateIso,1);
 const sampleDate=formatDate(new Date(tomorrow+'T12:00:00+04:00'),{day:'numeric',month:'long'});
 return <figure className={wide?'sk-home-preview sk-customer-preview':'sk-access-preview sk-customer-preview'} aria-label={tx('design.customerPreviewLabel')}>
  <header><div><span className="sk-preview-kicker">{tx('design.customerPreviewKicker')}</span><h2>{tx('design.customerPreviewTitle')}</h2><p><MapPin size={14} aria-hidden="true"/>{tx('design.customerPreviewSalon')}</p></div><span className="sk-preview-safe"><Check size={16} aria-hidden="true"/>{tx('design.customerPreviewAvailable')}</span></header>
  <div className="sk-customer-preview-body">
   <div className="sk-preview-choice"><Scissors size={18} aria-hidden="true"/><div><span>{tx('sketch.service')}</span><strong>{tx('forest.previewService0')}</strong></div></div>
   <div className="sk-preview-choice"><CalendarDays size={18} aria-hidden="true"/><div><span>{tx('sketch.date')}</span><strong>{tx('design.customerPreviewDate',{date:sampleDate})}</strong></div></div>
   <div className="sk-preview-time-block"><span><Clock size={17} aria-hidden="true"/>{tx('design.customerPreviewTime')}</span><div>{times.map((time,index)=><button type="button" key={time} aria-pressed={index===1} tabIndex={-1}>{time}</button>)}</div></div>
   <div className="sk-preview-confirm" aria-hidden="true">{tx('design.customerPreviewConfirm')}</div>
  </div>
  <figcaption>{tx('design.customerPreviewNote')}</figcaption>
 </figure>;
}
