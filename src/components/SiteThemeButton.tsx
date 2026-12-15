import {useSyncExternalStore} from 'react';
import {Monitor,Moon,Sun} from 'lucide-react';
import {motion,useReducedMotion} from 'motion/react';
import {Button} from './ui/Button.jsx';
import {getSiteTheme,setSiteTheme,subscribeSiteTheme,type ThemeSelection} from '../utils/siteTheme';
import {tx} from '../i18n/core';
import {useSiteLanguage} from '../i18n/react';

const themes:ThemeSelection[]=['light','dark','system'];
const icons={light:Sun,dark:Moon,system:Monitor};

export function SiteThemeButton({compact=false}:{compact?:boolean}){
  useSiteLanguage();
  const theme=useSyncExternalStore<ThemeSelection>(subscribeSiteTheme,getSiteTheme,()=> 'light');
  const reduce=useReducedMotion();
  const Icon=icons[theme];
  const next=themes[(themes.indexOf(theme)+1)%themes.length];
  return <Button type="button" variant={compact?'ghost':'secondary'} iconOnly={compact} className="tirmo-theme-button" onClick={()=>setSiteTheme(next)}
    aria-label={tx('siteTheme.switch',{current:tx('siteTheme.'+theme),next:tx('siteTheme.'+next)})}>
    <motion.span key={theme} className="tirmo-theme-icon" initial={reduce?false:{opacity:.45,rotate:-30,scale:.8}}
      animate={{opacity:1,rotate:0,scale:1}} transition={{duration:.2}}><Icon size={18} aria-hidden="true"/></motion.span>
    {!compact&&<span>{tx('siteTheme.'+theme)}</span>}
  </Button>;
}
