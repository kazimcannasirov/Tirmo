/** Same cubic-bezier(.22,1,.36,1), without an animation dependency. */
export function softEase(progress:number):number{
 const x=Math.max(0,Math.min(1,progress));let t=x;
 for(let i=0;i<8;i++){
  const inv=1-t;
  const current=3*inv*inv*t*.22+3*inv*t*t*.36+t*t*t;
  const derivative=3*inv*inv*.22+6*inv*t*(.36-.22)+3*t*t*(1-.36);
  if(derivative<.00001)break;
  t=Math.max(0,Math.min(1,t-(current-x)/derivative));
 }
 return 1-Math.pow(1-t,3);
}
const callbacks=new Map<Element,()=>void>();
let observer:IntersectionObserver|undefined;
/** One shared observer. Unobserve after first entry; clean up on unmount. */
export function observeOnce(element:Element,enter:()=>void):()=>void{
 if(typeof window==='undefined'||!('IntersectionObserver'in window)){enter();return()=>{};}
 try{
  if(!observer)observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){const callback=callbacks.get(entry.target);callbacks.delete(entry.target);observer?.unobserve(entry.target);callback?.();}
   if(!callbacks.size){observer?.disconnect();observer=undefined;}
  },{rootMargin:'0px 0px -24px 0px',threshold:0});
  callbacks.set(element,enter);observer.observe(element);
 }catch{callbacks.delete(element);enter();}
 return()=>{if(callbacks.get(element)===enter){callbacks.delete(element);observer?.unobserve(element);}if(!callbacks.size){observer?.disconnect();observer=undefined;}};
}
