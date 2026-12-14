import {useEffect} from 'react';
import {softEase} from '../utils/uiAnimation';
import {useMotionPreference} from '../hooks/useMotionPreference';
import {attachScrollController} from '../utils/scrollController';
/** Lenis anchors on all devices; wheel smoothing only for fine pointers. Touch stays native. */
export function SmoothScroll(){
 const reduced=useMotionPreference();
 useEffect(()=>{
  const desktop=window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 768px)');
  let live=true,generation=0;let clean:(()=>void)|undefined;
  const configure=async()=>{
   const current=++generation;clean?.();clean=undefined;
   if(reduced)return;
   const {default:Lenis}=await import('lenis');
   if(!live||current!==generation)return;
   const lenis=new Lenis({smoothWheel:desktop.matches,syncTouch:false,duration:1,easing:softEase,autoRaf:false,
    prevent:node=>!!node.closest('[role="dialog"],[data-lenis-prevent]')});
   let frame=0;
   const wake=()=>{if(!frame)frame=requestAnimationFrame(tick);};
   const tick=(time:number)=>{frame=0;lenis.raf(time);if(lenis.isScrolling==='smooth')wake();};
   const offVirtual=lenis.on('virtual-scroll',wake);const offScroll=lenis.on('scroll',()=>{if(lenis.isScrolling==='smooth')wake();});
   const stopForControl=(event:Event)=>{
    if(lenis.isScrolling==='smooth'&&event.target instanceof Element&&event.target.closest('button,a,input,textarea,select,[role="tab"]')){
     lenis.scrollTo(window.scrollY,{immediate:true,force:true});
    }
   };
   window.addEventListener('pointerdown',stopForControl,{passive:true});window.addEventListener('focusin',stopForControl);
   attachScrollController(lenis,wake);
   clean=()=>{window.removeEventListener('pointerdown',stopForControl);window.removeEventListener('focusin',stopForControl);cancelAnimationFrame(frame);offVirtual();offScroll();attachScrollController(null);lenis.destroy();};
  };
  const change=()=>{void configure().catch(()=>{attachScrollController(null);});};
  change();desktop.addEventListener('change',change);
  return()=>{live=false;generation++;desktop.removeEventListener('change',change);clean?.();};
 },[reduced]);
 return null;
}
