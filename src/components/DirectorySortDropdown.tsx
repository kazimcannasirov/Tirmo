import {useEffect,useId,useRef,useState,type KeyboardEvent} from 'react';
import {Check,ChevronDown} from 'lucide-react';
import {SORT_OPTIONS} from '../utils/salonFilters';
import type {SortOption} from '../types/salon';
import {systemText} from '../i18n/core';
export function DirectorySortDropdown({value,onChange}:{value:SortOption;onChange:(value:SortOption)=>void}){
 const [open,setOpen]=useState(false);const [focused,setFocused]=useState(0);const root=useRef<HTMLDivElement>(null);const trigger=useRef<HTMLButtonElement>(null);const options=useRef<(HTMLButtonElement|null)[]>([]);const id=useId();
 const selected=Math.max(0,SORT_OPTIONS.findIndex(option=>option.value===value));
 useEffect(()=>{if(!open)return;options.current[focused]?.focus();},[open,focused]);
 useEffect(()=>{if(!open)return;const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!root.current?.contains(event.target))setOpen(false);};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[open]);
 const close=()=>{setOpen(false);trigger.current?.focus();};
 const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();close();}else if(event.key==='Tab')setOpen(false);else if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();setOpen(true);setFocused(event.key==='Home'?0:event.key==='End'?SORT_OPTIONS.length-1:open?(focused+(event.key==='ArrowDown'?1:-1)+SORT_OPTIONS.length)%SORT_OPTIONS.length:selected);}else if(event.key.length===1&&!event.ctrlKey&&!event.metaKey){const found=SORT_OPTIONS.findIndex(option=>systemText(option.label).toLocaleLowerCase().startsWith(event.key.toLocaleLowerCase()));if(found>=0){setOpen(true);setFocused(found);}}};
 return <div ref={root} className="sb-directory-sort" onKeyDown={key} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setOpen(false);}}><button ref={trigger} id="directory-sort" type="button" aria-labelledby="directory-sort-label directory-sort-value" aria-haspopup="listbox" aria-expanded={open} aria-controls={id} onClick={()=>{setFocused(selected);setOpen(v=>!v);}}><span id="directory-sort-value">{systemText(SORT_OPTIONS[selected].label)}</span><ChevronDown size={18} aria-hidden="true"/></button>{open&&<div id={id} role="listbox" aria-labelledby="directory-sort-label">{SORT_OPTIONS.map((option,index)=><button ref={el=>{options.current[index]=el;}} key={option.value} type="button" role="option" aria-selected={value===option.value} tabIndex={focused===index?0:-1} onClick={()=>{onChange(option.value);close();}}><span>{systemText(option.label)}</span>{value===option.value&&<Check size={16} aria-hidden="true"/>}</button>)}</div>}</div>;
}
