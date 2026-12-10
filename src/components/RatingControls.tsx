import {useEffect,useId,useState} from 'react';
import {doc,onSnapshot} from 'firebase/firestore';
import {Star} from 'lucide-react';
import {db} from '../firebase';
import {callBookingApi} from '../services/bookingApi';
import {formatNumber,tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';
import {reputationScore} from '../utils/reputation';
import type {BookingRecord} from '../types/salon';
import {Button} from './ui/Button.jsx';

const stars = [1,2,3,4,5];

export function RatingStars({value,onChange,disabled=false}:{value:number;onChange:(rating:number)=>void;disabled?:boolean}) {
  const group=useId();
  return <fieldset className="tirmo-rating-stars" aria-label={tx('salon.m67850fc1da')} disabled={disabled}>
    {stars.map(star=><label key={star}>
      <input type="radio" name={group} value={star} checked={value===star} onChange={()=>onChange(star)}
        aria-label={tx('reputation.stars',{count:star})}/>
      <Star size={20} aria-hidden="true" fill={star<=value?'currentColor':'none'}/>
    </label>)}
  </fieldset>;
}

export function ScoreBadge({score}:{score:number}) {
  const tone=score>=4?'green':score>=3?'yellow':'red';
  const label=formatNumber(score,{minimumFractionDigits:1,maximumFractionDigits:1});
  return <span className="tirmo-score" data-tone={tone} aria-label={tx('reputation.score',{score:label})}>
    <Star size={13} aria-hidden="true"/>{label}
  </span>;
}

export function CustomerScore({uid}:{uid:string}) {
  useSiteLanguage();
  const [result,setResult]=useState<{uid:string;score:number|null}>();
  useEffect(()=>onSnapshot(doc(db,'customerScores',uid),
    snapshot=>setResult({uid,score:reputationScore(snapshot.data()?.score)}),
    ()=>setResult({uid,score:null})),[uid]);
  const score=result?.uid===uid?result.score:null;
  return score===null?<span aria-hidden="true">—</span>:<ScoreBadge score={score}/>;
}

export function CustomerRatingControl({booking}:{booking:BookingRecord}) {
  const [value,setValue]=useState(5);
  const [saved,setSaved]=useState<number>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  if(booking.status!=='completed'||!booking.customerUid||booking.customerUid===booking.salonOwnerId)return null;
  const rating=booking.customerRating??saved;
  async function submit(){
    setBusy(true);
    setError(false);
    try {const result=await callBookingApi<{rating:number}>('customer-rating',{bookingId:booking.id,rating:value});setSaved(result.rating);}
    catch {setError(true);}
    finally {setBusy(false);}
  }
  return <div className="tirmo-customer-rating">
    {rating!==undefined?<span>{tx('reputation.customerRating')} <ScoreBadge score={rating}/></span>:<details>
      <summary>{tx('reputation.rateCustomer')}</summary>
      <RatingStars value={value} onChange={setValue} disabled={busy}/>
      <Button variant="secondary" loading={busy} onClick={()=>void submit()}>{tx('ownerPanel.save')}</Button>
      {error&&<p role="alert">{tx('reputation.ratingError')}</p>}
    </details>}
  </div>;
}
