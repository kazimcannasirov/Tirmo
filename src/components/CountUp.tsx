import {useEffect,useRef,useState} from 'react';
import {useSiteLanguage} from '../i18n/react';
import {formatNumber} from '../i18n/core';
import {useMotionPreference} from '../hooks/useMotionPreference';
import {MOTION_REVEAL} from '../config/motion';
import {observeOnce,softEase} from '../utils/uiAnimation';
export function CountUp({value}:{value:number}){
 useSiteLanguage();const reduced=useMotionPreference();const ref=useRef<HTMLSpanElement>(null),counted=useRef(false);
 const [display,setDisplay]=useState(value);
 useEffect(()=>{
  if(reduced||counted.current||!('IntersectionObserver'in window)){counted.current=true;setDisplay(value);return;}
  const node=ref.current;if(!node)return;let frame=0;setDisplay(0);
  const stop=observeOnce(node,()=>{counted.current=true;const start=performance.now();const tick=(time:number)=>{const progress=Math.min(1,(time-start)/(MOTION_REVEAL*1000));setDisplay(Math.round(value*softEase(progress)));if(progress<1)frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);});
  return()=>{stop();cancelAnimationFrame(frame);};
 },[value,reduced]);
 return <span ref={ref} data-sb-count-up aria-label={formatNumber(value)} style={{display:'inline-block',minWidth:formatNumber(value).length+'ch'}}><span aria-hidden="true">{formatNumber(display)}</span></span>;
}
