import {useEffect,useState} from 'react';

type Day = 'today' | 'tomorrow';
type Mode = Day | 'next';
export type CatalogSlot = {day:Day; time:string; serviceName:string; serviceId?:string; dateIso:string};
type CatalogResponse = {dateIso:string; slots:Array<Omit<CatalogSlot,'day'|'dateIso'> & {salonId:string}>};

async function collectSlots(ids:string[],day:Day,slots:Map<string,CatalogSlot>,signal:AbortSignal) {
 for(let offset=0;offset<ids.length;offset+=8) {
  const response=await fetch('/api/catalog/availability',{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({day,salonIds:ids.slice(offset,offset+8)}),signal,
  });
  if(!response.ok)throw new Error('Availability unavailable');
  const result=await response.json() as CatalogResponse;
  for(const {salonId,...slot} of result.slots)slots.set(salonId,{...slot,day,dateIso:result.dateIso});
 }
}

export function useCatalogAvailability(salonIds:string[],mode:Mode|null,retry=0) {
 const idsKey=JSON.stringify(salonIds);
 const requestKey=JSON.stringify([mode,idsKey,retry]);
 const [result,setResult]=useState<{key:string;slots:Map<string,CatalogSlot>|null}>();

 useEffect(()=>{
  if(!mode)return;
  const ids=JSON.parse(idsKey) as string[];
  if(!ids.length)return;
  const controller=new AbortController();
  let loading=false;
  async function load(day:Mode){
   if(loading)return;
   loading=true;
   const slots=new Map<string,CatalogSlot>();
   try {
    await collectSlots(ids,day==='next'?'today':day,slots,controller.signal);
    if(day==='next') await collectSlots(ids.filter(id=>!slots.has(id)),'tomorrow',slots,controller.signal);
    if(!controller.signal.aborted)setResult({key:requestKey,slots});
   } catch {
    if(!controller.signal.aborted)setResult({key:requestKey,slots:day==='next'&&slots.size?slots:null});
   } finally {loading=false;}
  }
  const debounce=window.setTimeout(()=>void load(mode),200);
  const refresh=window.setInterval(()=>{if(!document.hidden)void load(mode);},60000);
  return ()=>{controller.abort();window.clearTimeout(debounce);window.clearInterval(refresh);};
 },[mode,idsKey,requestKey]);

 return result?.key===requestKey?result.slots:undefined;
}
