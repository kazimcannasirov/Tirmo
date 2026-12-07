import {MOTION_EASE} from '../config/motion';
import {Button} from './ui/Button.jsx';
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import {useEffect,useRef,useState} from 'react';
import {useMotionPreference} from '../hooks/useMotionPreference';
import {scrollPageTo} from '../utils/scrollController';
export const SOFT_EASE=MOTION_EASE;
export function notifySuccess(message:string){window.dispatchEvent(new CustomEvent('sb-toast',{detail:message}));}
/** React owns reveal lifecycles. No DOM-wide mutation scan or cancel/reset loop. */
export function MotionEnhancer(){
  useSiteLanguage();
 const reduced=useMotionPreference();const progressRef=useRef<HTMLDivElement>(null);
 const [back,setBack]=useState(false),[toast,setToast]=useState('');
 const backRef=useRef(false),scrolled=useRef(false),toastTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{
  let frame=0;
  const update=()=>{frame=0;const value=window.scrollY,max=document.documentElement.scrollHeight-window.innerHeight;const ratio=max>0?Math.max(0,Math.min(1,value/max)):0;if(progressRef.current)progressRef.current.style.transform=`scaleX(${ratio})`;
   const next=value>600;if(backRef.current!==next){backRef.current=next;setBack(next);}
   const header=value>24;if(scrolled.current!==header){scrolled.current=header;document.querySelector('.sb-app-shell > header:not([data-scroll-owned])')?.classList.toggle('sb-nav-scrolled',header);}
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
  update();window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);
  const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(schedule):null;const root=document.querySelector('.sb-app-shell');if(root)observer?.observe(root);
  return()=>{cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);};
 },[]);
 useEffect(()=>{const receive=(event:Event)=>{const value=(event as CustomEvent).detail;if(typeof value!=='string')return;setToast(value.slice(0,180));if(toastTimer.current)clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),3000);};window.addEventListener('sb-toast',receive);return()=>{window.removeEventListener('sb-toast',receive);if(toastTimer.current)clearTimeout(toastTimer.current);};},[]);
 useEffect(()=>{
  const root=document.querySelector('.sb-app-shell');if(!root)return;
  const pending=new Map<HTMLElement,ReturnType<typeof setTimeout>>();
  const ripple=(event:PointerEvent)=>{
   if(reduced||event.button!==0)return;const target=event.target instanceof Element?event.target.closest<HTMLElement>('button,[data-sb-ripple]'):null;
   if(!target||target.matches(':disabled,[aria-disabled="true"]'))return;
   const rect=target.getBoundingClientRect(),size=Math.min(Math.max(rect.width,rect.height)*2,180),dot=document.createElement('span');dot.className='sb-ripple';dot.setAttribute('aria-hidden','true');Object.assign(dot.style,{width:size+'px',height:size+'px',left:event.clientX-rect.left-size/2+'px',top:event.clientY-rect.top-size/2+'px'});target.appendChild(dot);pending.set(dot,setTimeout(()=>{dot.remove();pending.delete(dot);},650));
  };
  root.addEventListener('pointerdown',ripple as EventListener,{passive:true});
  return()=>{root.removeEventListener('pointerdown',ripple as EventListener);for(const [dot,timer]of pending){clearTimeout(timer);dot.remove();}};
 },[reduced]);
 return <><div ref={progressRef} aria-hidden="true" className="sb-scroll-progress" style={{transform:'scaleX(0)'}}/>{back&&<Button surface type="button" className="sb-back-top" aria-label={tx("common.mad03d13bf4")} onClick={()=>{const heading=document.querySelector<HTMLElement>('h1');heading?.setAttribute('tabindex','-1');heading?.focus({preventScroll:true});scrollPageTo(0,!reduced);}}>↑</Button>}{toast&&<div role="status" className="sb-toast" key={toast}>{toast}</div>}</>;
}
