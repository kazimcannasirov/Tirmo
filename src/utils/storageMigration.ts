type StorageKind='local'|'session';
export const LEGACY_STORAGE_KEYS={
 language:'salonbook-lang',chatMuted:'salonbook-chat-muted',chatGreeted:'salonbook-chat-greeted',
 chatHistory:(scope:string)=>'salonbook-chat-history:'+scope,
 notifications:(uid:string,scope:'owner'|'customer')=>`salonbook:notifications:v1:${scope}:${encodeURIComponent(uid)}`,
};
/** New value wins. Remove legacy only after a successful write; blocked storage keeps its old data. */
export function readMigratedStorage(kind:StorageKind,key:string,legacyKey:string):string|null {
 try{
  const storage=kind==='local'?(typeof window!=='undefined'?window.localStorage??globalThis.localStorage:globalThis.localStorage):(typeof window!=='undefined'?window.sessionStorage??globalThis.sessionStorage:globalThis.sessionStorage);
  const current=storage.getItem(key);if(current!==null)return current;
  const candidates=key.startsWith('tirmo-')?['trimo-'+key.slice(6),legacyKey]:[legacyKey];
  const source=candidates.find(candidate=>storage.getItem(candidate)!==null);if(!source)return null;
  const old=storage.getItem(source);if(old===null)return null;
  try{storage.setItem(key,old);if(storage.getItem(key)===old)storage.removeItem(source);}catch{/* Return legacy value for this visit, retry migration later. */}
  return old;
 }catch{return null;}
}
