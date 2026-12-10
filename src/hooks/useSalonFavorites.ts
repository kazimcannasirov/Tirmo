import {useCallback,useMemo,useSyncExternalStore} from 'react';
import {useFirebase} from '../context/FirebaseContext';
import {BRAND_STORAGE_PREFIX} from '../config/brand';

const changed='tirmo-favorites-change';
const memory=new Map<string,string>();
const blank='[]';
function read(key:string){
  if(memory.has(key))return memory.get(key)!;
  try{return localStorage.getItem(key)??blank;}catch{return blank;}
}
function subscribe(change:()=>void){
  window.addEventListener('storage',change);
  window.addEventListener(changed,change);
  return ()=>{window.removeEventListener('storage',change);window.removeEventListener(changed,change);};
}
function ids(raw:string):string[]{
  try{
    const value:unknown=JSON.parse(raw);
    return Array.isArray(value)?value.filter((id):id is string=>typeof id==='string'):[];
  }catch{return [];}
}

export function useSalonFavorites(){
  const {user}=useFirebase();
  const key=BRAND_STORAGE_PREFIX+'-favorites:'+(user?'account:'+encodeURIComponent(user.uid):'guest');
  const raw=useSyncExternalStore(subscribe,useCallback(()=>read(key),[key]),()=>blank);
  const favoriteIds=useMemo(()=>ids(raw),[raw]);
  function toggle(id:string){
    const previous=ids(read(key));
    const next=JSON.stringify(previous.includes(id)?previous.filter(value=>value!==id):[...previous,id]);
    try{localStorage.setItem(key,next);memory.delete(key);}catch{memory.set(key,next);}
    window.dispatchEvent(new Event(changed));
  }
  return {favoriteIds,toggle};
}
