import {useEffect,useState} from 'react';
import {useMotionPreference} from '../hooks/useMotionPreference';
import '../styles/tirmo-entrance.css';

export function TirmoEntrance() {
  const reducedMotion=useMotionPreference();
  const [visible,setVisible]=useState(true);

  useEffect(()=>{
    if(!visible||reducedMotion)return;
    const dismiss=()=>setVisible(false);
    const timer=window.setTimeout(dismiss,1200);
    // Keyboard navigation can immediately reach the page during the decorative intro.
    window.addEventListener('keydown',dismiss,{once:true});
    return ()=>{
      window.clearTimeout(timer);
      window.removeEventListener('keydown',dismiss);
    };
  },[visible,reducedMotion]);

  if(!visible||reducedMotion)return null;
  return <div className="tirmo-entrance" aria-hidden="true"
    onAnimationEnd={event=>{if(event.target===event.currentTarget)setVisible(false);}}>
    <div className="tirmo-entrance-cabinet">
      <span className="tirmo-entrance-door tirmo-entrance-door-left"/>
      <span className="tirmo-entrance-door tirmo-entrance-door-right"/>
    </div>
  </div>;
}
