/** Bounded LRU: source characters are budgeted conservatively as UTF-16 bytes. */
export class PhotoMemoryCache {
 private entries=new Map<string,{photos:Record<string,string>;bytes:number;expires:number}>();
 private used=0;
 constructor(private maxBytes=4*1024*1024,private maxEntries=32,private ttl=60000,private now=()=>Date.now()){}
 get(key:string){const item=this.entries.get(key);if(!item)return undefined;if(item.expires<=this.now()){this.delete(key);return undefined;}this.entries.delete(key);this.entries.set(key,item);return item.photos;}
 set(key:string,photos:Record<string,string>){
  this.delete(key);const bytes=Object.entries(photos).reduce((n,[k,v])=>n+2*(k.length+v.length),0);
  if(bytes>this.maxBytes)return;
  this.entries.set(key,{photos,bytes,expires:this.now()+this.ttl});this.used+=bytes;
  while(this.used>this.maxBytes||this.entries.size>this.maxEntries){const oldest=this.entries.keys().next().value;if(oldest===undefined)break;this.delete(oldest);}
 }
 delete(key:string){const item=this.entries.get(key);if(item){this.used-=item.bytes;this.entries.delete(key);}}
}
