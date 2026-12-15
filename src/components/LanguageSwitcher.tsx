import {Button} from './ui/Button.jsx';
import {useEffect,useRef,useState} from 'react';
import {Check,ChevronDown} from 'lucide-react';
import {LANGUAGES,activeLanguage,setLanguage,tx,type Language} from '../i18n';
import {useSiteLanguage} from '../i18n/react';
const names:Record<Language,string>={az:'Azərbaycanca',en:'English',ru:'Русский',tr:'Türkçe'};
export function Flag({lang}:{lang:Language}) {
 return <svg viewBox="0 0 30 20" width="24" height="16" aria-hidden="true" className="sb-language-flag">
 {lang==='az'?<><path fill="#00B5E2" d="M0 0h30v7H0z"/><path fill="#EF3340" d="M0 7h30v6H0z"/><path fill="#509E2F" d="M0 13h30v7H0z"/><circle cx="14" cy="10" r="4" fill="#fff"/><circle cx="15.2" cy="9.5" r="3.3" fill="#EF3340"/><path fill="#fff" d="m20 7 .6 1.5 1.5-.1-.9 1.2.9 1.2-1.5-.1-.6 1.5-.5-1.5-1.5.1.9-1.2-.9-1.2 1.5.1z"/></>:lang==='en'?<><path fill="#012169" d="M0 0h30v20H0z"/><path stroke="#fff" strokeWidth="4" d="m0 0 30 20M30 0 0 20"/><path stroke="#C8102E" strokeWidth="1.8" d="m0 0 30 20M30 0 0 20"/><path stroke="#fff" strokeWidth="7" d="M15 0v20M0 10h30"/><path stroke="#C8102E" strokeWidth="4" d="M15 0v20M0 10h30"/></>:lang==='ru'?<><path fill="#fff" d="M0 0h30v7H0z"/><path fill="#0039A6" d="M0 7h30v6H0z"/><path fill="#D52B1E" d="M0 13h30v7H0z"/></>:<><path fill="#E30A17" d="M0 0h30v20H0z"/><circle cx="12" cy="10" r="5" fill="#fff"/><circle cx="13.2" cy="10" r="4" fill="#E30A17"/><path fill="#fff" d="m18.5 6 1 2.5h2.6L20 10l.8 2.6-2.3-1.6-2.2 1.6.8-2.6-2.1-1.5h2.6z"/></>}
 </svg>;
}
export function LanguageSwitcher({variant='dropdown'}:{variant?:'dropdown'|'row'|'footer'}) {
 useSiteLanguage();const lang=activeLanguage(),[open,setOpen]=useState(false),[focused,setFocused]=useState(0),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),options=useRef<Array<HTMLButtonElement|null>>([]);
 function close(restore=false){setOpen(false);if(restore)trigger.current?.focus();}
 function select(next:Language){void setLanguage(next);close(variant==='dropdown');}
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))close();};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[open]);
 useEffect(()=>{if(open)options.current[focused]?.focus();},[open,focused]);
 if(variant!=='dropdown')return <div className={'sb-language-row '+(variant==='footer'?'sb-language-footer':'')} role="group" aria-label={tx('common.language')}>
 {LANGUAGES.map(l=><Button surface key={l} type="button" lang={l} aria-label={names[l]} aria-pressed={l===lang} onClick={()=>select(l)}><Flag lang={l}/><span>{variant==='footer'?names[l]:l.toUpperCase()}</span></Button>)}
 </div>;
 return <div ref={root} className="sb-language-switcher" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();close(true);}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const delta=e.key==='ArrowDown'?1:-1;setFocused(i=>open?(i+delta+4)%4:LANGUAGES.indexOf(lang));setOpen(true);}if(e.key==='Home'&&open){e.preventDefault();setFocused(0);}if(e.key==='End'&&open){e.preventDefault();setFocused(3);}if(e.key==='Tab')close();}}>
 <Button surface ref={trigger} type="button" aria-label={tx('common.language')} aria-haspopup="listbox" aria-expanded={open} onClick={()=>{setFocused(LANGUAGES.indexOf(lang));setOpen(v=>!v);}}><Flag lang={lang}/><span>{lang.toUpperCase()}</span><ChevronDown size={14} aria-hidden="true"/></Button>
 {open&&<div role="listbox" aria-label={tx('common.language')} className="sb-language-options">{LANGUAGES.map((l,index)=><Button surface ref={el=>{options.current[index]=el;}} role="option" aria-selected={l===lang} tabIndex={index===focused?0:-1} key={l} type="button" lang={l} onClick={()=>select(l)}><Flag lang={l}/><span>{names[l]}</span>{l===lang&&<Check size={16} aria-hidden="true"/>}</Button>)}</div>}
 </div>;
}
