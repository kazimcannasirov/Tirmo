import {useSyncExternalStore} from 'react';
const query='(prefers-reduced-motion: reduce)';
let media:MediaQueryList|null=null;
const subscribers=new Set<()=>void>();
function getMedia(){if(!media&&typeof window!=='undefined'&&typeof window.matchMedia==='function')media=window.matchMedia(query);return media;}
const changed=()=>{for(const notify of subscribers)notify();};
function subscribe(notify:()=>void){const source=getMedia();if(!source)return()=>{};subscribers.add(notify);if(subscribers.size===1)source.addEventListener('change',changed);return()=>{subscribers.delete(notify);if(!subscribers.size)source.removeEventListener('change',changed);};}
function snapshot(){return getMedia()?.matches??true;}
export function useMotionPreference(){return useSyncExternalStore(subscribe,snapshot,()=>true);}
