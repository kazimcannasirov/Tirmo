import {useEffect,useState,type ReactNode} from 'react';
import {motion,useMotionValue,useSpring,useTransform} from 'motion/react';
import {useMotionPreference} from '../hooks/useMotionPreference';
/** Local pointer-only motion. Touch scrolling and reduced-motion never start tilt. */
export function TiltCard({children,className='',testId}:{children:ReactNode;className?:string;testId?:string}){
 const reduced=useMotionPreference();const [fine,setFine]=useState(false);
 const x=useMotionValue(0),y=useMotionValue(0);
 const rx=useSpring(x,{stiffness:180,damping:28,mass:.6}),ry=useSpring(y,{stiffness:180,damping:28,mass:.6});
 const transform=useTransform([rx,ry],([a,b])=>`perspective(1000px) rotateX(${a}deg) rotateY(${b}deg)`);
 useEffect(()=>{const media=window.matchMedia('(hover: hover) and (pointer: fine)');const update=()=>{setFine(media.matches);x.set(0);y.set(0);};update();media.addEventListener('change',update);return()=>media.removeEventListener('change',update);},[x,y]);
 useEffect(()=>{if(reduced){x.set(0);y.set(0);}},[reduced,x,y]);
 const enabled=fine&&!reduced;
 return <motion.div data-tilt-card={testId??''} className={'sb-tilt-card '+className} style={{transform:enabled?transform:'none'}} onPointerMove={e=>{if(!enabled||e.pointerType==='touch')return;const r=e.currentTarget.getBoundingClientRect();x.set(Math.max(-3,Math.min(3,-((e.clientY-r.top)/r.height-.5)*6)));y.set(Math.max(-3,Math.min(3,((e.clientX-r.left)/r.width-.5)*6)));}} onPointerLeave={()=>{x.set(0);y.set(0);}} onPointerCancel={()=>{x.set(0);y.set(0);}}>{children}</motion.div>;
}
