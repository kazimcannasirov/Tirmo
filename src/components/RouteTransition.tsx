import {useEffect,useState} from 'react';
import {AnimatePresence,motion} from 'motion/react';
import {useMotionPreference} from '../hooks/useMotionPreference';

/** Fade the viewport, never a tall scrolling main layer. Unmount after completion. */
export function RouteTransition(){
 const reduced=useMotionPreference();const [visible,setVisible]=useState(true);
 useEffect(()=>{const timer=setTimeout(()=>setVisible(false),450);return()=>clearTimeout(timer);},[]);
 return <AnimatePresence>{!reduced&&visible&&<motion.div aria-hidden="true" className="sb-route-cover" initial={{opacity:1}} animate={{opacity:0}} transition={{duration:.25,ease:[.22,1,.36,1]}} onAnimationComplete={()=>setVisible(false)}/>}</AnimatePresence>;
}
