import type Lenis from 'lenis';
let controller:Lenis|null=null;let wake:(()=>void)|null=null;
export function attachScrollController(value:Lenis|null,tick:(()=>void)|null=null){controller=value;wake=tick;if(locks&&controller)controller.stop();}
export function scrollPageTo(top:number,smooth=true){
 if(controller){controller.scrollTo(top,{immediate:!smooth,force:true});wake?.();return;}
 window.scrollTo({top,left:0,behavior:smooth?'smooth':'auto'});
}
export function scrollElementTo(element:HTMLElement|null,smooth=true){
 if(!element)return;
 controller?.resize();
 const margin=parseFloat(getComputedStyle(element).scrollMarginTop);
 const gap=Number.isFinite(margin)&&margin>0?margin:96;
 scrollPageTo(Math.max(0,element.getBoundingClientRect().top+window.scrollY-gap),smooth);
}

let locks=0;let previousOverflow='';let previousPadding='';let previousRootOverflow='';let previousRootOverscroll='';
export function pausePageScroll(){
 if(locks++===0){
  previousOverflow=document.body.style.overflow;previousPadding=document.body.style.paddingRight;
  previousRootOverflow=document.documentElement.style.overflow;previousRootOverscroll=document.documentElement.style.overscrollBehavior;
  const gap=Math.max(0,window.innerWidth-document.documentElement.clientWidth);
  if(gap)document.body.style.paddingRight=(parseFloat(getComputedStyle(document.body).paddingRight)||0)+gap+'px';
  document.body.style.overflow='hidden';document.documentElement.style.overflow='hidden';document.documentElement.style.overscrollBehavior='none';controller?.stop();
 }
 let released=false;
 return()=>{if(released)return;released=true;if(--locks===0){document.body.style.overflow=previousOverflow;document.body.style.paddingRight=previousPadding;document.documentElement.style.overflow=previousRootOverflow;document.documentElement.style.overscrollBehavior=previousRootOverscroll;controller?.start();}};
}
