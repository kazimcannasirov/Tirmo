import {BRAND_STORAGE_PREFIX} from '../config/brand';

export type ThemeSelection='light'|'dark'|'system';
const key=BRAND_STORAGE_PREFIX+'-theme';
const eventName='tirmo-theme-change';
const query='(prefers-color-scheme: dark)';
let temporary:ThemeSelection|undefined;

export function getSiteTheme():ThemeSelection{
  if(temporary)return temporary;
  try{
    const value=localStorage.getItem(key);
    return value==='dark'||value==='system'?value:'light';
  }catch{return 'light';}
}

function applySiteTheme(){
  const theme=getSiteTheme();
  document.documentElement.dataset.theme=theme==='dark'||(theme==='system'&&window.matchMedia(query).matches)?'dark':'light';
}

export function setSiteTheme(theme:ThemeSelection){
  try{localStorage.setItem(key,theme);temporary=undefined;}catch{temporary=theme;}
  applySiteTheme();
  window.dispatchEvent(new Event(eventName));
}

export function subscribeSiteTheme(change:()=>void){
  window.addEventListener(eventName,change);
  window.addEventListener('storage',change);
  return ()=>{window.removeEventListener(eventName,change);window.removeEventListener('storage',change);};
}

export function installSiteTheme(){
  applySiteTheme();
  const media=window.matchMedia(query);
  media.addEventListener('change',applySiteTheme);
  window.addEventListener('storage',applySiteTheme);
  return ()=>{media.removeEventListener('change',applySiteTheme);window.removeEventListener('storage',applySiteTheme);};
}
