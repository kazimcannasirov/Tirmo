import {createContext,useContext,useEffect,useRef,useState,type HTMLAttributes,type CSSProperties,type ElementType} from 'react';
import {useMotionPreference} from '../hooks/useMotionPreference';
import {observeOnce} from '../utils/uiAnimation';
const ParentReveal=createContext(false);
type Props=HTMLAttributes<HTMLElement> & {as?:'div'|'section'|'article'|'h1'|'h2'|'h3'|'li'|'figure';delay?:number;still?:boolean};
export function Reveal({as='div',delay=0,still=false,children,style,...props}:Props){
 const parent=useContext(ParentReveal),reduced=useMotionPreference();
 const ref=useRef<HTMLElement>(null),seen=useRef(false);
 const [phase,setPhase]=useState<'visible'|'pending'|'shown'>('visible');
 const enabled=!still&&!parent&&!reduced;
 useEffect(()=>{
  if(!enabled||seen.current){setPhase('visible');return;}
  const node=ref.current;if(!node)return;
  if(!('IntersectionObserver'in window)){seen.current=true;setPhase('visible');return;}
  const rect=node.getBoundingClientRect();
  if(rect.top>=window.innerHeight||rect.bottom<=0)setPhase('pending');
  return observeOnce(node,()=>{seen.current=true;setPhase('shown');});
 },[enabled]);
 const Tag=as as ElementType;
 return <ParentReveal.Provider value={parent||!still}><Tag {...props} ref={ref} data-sb-motion-owner="css-reveal" data-sb-reveal={enabled?'once':'still'} data-reveal-state={enabled?phase:'visible'} style={{...style,'--sb-reveal-delay':Math.min(Math.max(0,delay),.6)+'s'} as CSSProperties}>{children}</Tag></ParentReveal.Provider>;
}
