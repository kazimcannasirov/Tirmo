import {useEffect,useRef,useState,type ReactNode} from 'react';

/** Keep off-screen section code and rendering off the initial loading path. */
export function LazyHomeSection({section,kind,children}:{section:string;kind:'benefits'|'owner'|'faq';children:ReactNode}){
 const ref=useRef<HTMLDivElement>(null);
 const [ready,setReady]=useState(false);
 useEffect(()=>{
  if(ready)return;
  const show=()=>setReady(true);
  const navigate=(event:Event)=>{const order=['benefits','salon-owners','faq'];const target=order.indexOf((event as CustomEvent<string>).detail);if(target>=order.indexOf(section))show();};
  window.addEventListener('sb-home-section',navigate);
  let observer:IntersectionObserver|undefined;
  if('IntersectionObserver'in window){observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){show();observer?.disconnect();}},{rootMargin:'800px 0px'});if(ref.current)observer.observe(ref.current);}else show();
  return()=>{observer?.disconnect();window.removeEventListener('sb-home-section',navigate);};
 },[ready,section]);
 return <div ref={ref} data-home-section={section}>{ready?children:<SectionPlaceholder kind={kind}/>}</div>;
}
export function SectionPlaceholder({kind}:{kind:'benefits'|'owner'|'faq'}){return <div className={'sb-section-placeholder sb-placeholder-'+kind} aria-hidden="true"><div/><div/><div/></div>;}
