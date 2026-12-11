import {useLayoutEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,X} from 'lucide-react';
import {ImageWithFallback} from './ImageWithFallback';
import {Button} from './ui/Button.jsx';
import {useModalScrollLock} from '../hooks/useModalScrollLock';
import {formatNumber,tx} from '../i18n/core';
import './salon-photo-gallery.css';

type Photos={images:string[];salonName:string};

export function SalonPhotoCarousel({images,salonName,initialIndex=0,onOpen}:Photos&{
  initialIndex?:number;onOpen?:(index:number)=>void;
}){
  const total=images.length;
  const loop=total>1;
  const lead=loop?2:0;
  const [selected,setSelected]=useState(initialIndex);
  const track=useRef<HTMLDivElement>(null);
  const position=useRef(initialIndex+lead);
  const target=useRef<number|null>(null);
  const settleTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const slides=loop?[...images.slice(-lead),...images,...images.slice(0,lead)]:images;

  function logicalIndex(physical:number) {
    return loop?(physical-lead+total)%total:physical;
  }

  function center(index:number,behavior:ScrollBehavior) {
    const viewport=track.current;
    const slide=viewport?.children[index] as HTMLElement|undefined;
    if(viewport&&slide)viewport.scrollTo({left:slide.offsetLeft+(slide.offsetWidth-viewport.clientWidth)/2,behavior});
  }

  useLayoutEffect(()=>{
    position.current=initialIndex+lead;
    target.current=null;
    setSelected(initialIndex);
    center(position.current,'instant');
    return ()=>clearTimeout(settleTimer.current);
  },[initialIndex,lead]);

  function rebase(physical:number) {
    if (!loop || (physical>=lead&&physical<lead+total)) return physical;
    const actual=logicalIndex(physical)+lead;
    center(actual,'instant');
    return actual;
  }

  function move(physical:number) {
    target.current=physical;
    setSelected(logicalIndex(physical));
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    center(physical,reduce?'instant':'smooth');
    scheduleSettle();
  }

  function step(direction:number) {
    const from=rebase(target.current??nearestSlide());
    move(from+direction);
  }

  function nearestSlide() {
    const viewport=track.current;
    if(!viewport)return position.current;
    const mid=viewport.scrollLeft+viewport.clientWidth/2;
    let closest=0;
    let distance=Infinity;
    Array.from(viewport.children).forEach((node,index)=>{
      const slide=node as HTMLElement;
      const gap=Math.abs(slide.offsetLeft+slide.offsetWidth/2-mid);
      if(gap<distance){distance=gap;closest=index;}
    });
    return closest;
  }

  function scheduleSettle() {
    clearTimeout(settleTimer.current);
    settleTimer.current=setTimeout(()=>{
      const physical=nearestSlide();
      target.current=null;
      position.current=rebase(physical);
      setSelected(logicalIndex(physical));
    },150);
  }

  function onScroll() {
    if(target.current===null)setSelected(logicalIndex(nearestSlide()));
    scheduleSettle();
  }

  return <section tabIndex={-1}
    className={onOpen?'tirmo-photo-carousel tirmo-photo-carousel-inline':'tirmo-photo-carousel'}
    aria-label={tx('photoGallery.title',{salon:salonName})}
    onKeyDown={event=>{
      if(!loop||(event.key!=='ArrowLeft'&&event.key!=='ArrowRight'))return;
      event.preventDefault();
      step(event.key==='ArrowLeft'?-1:1);
    }}>
    <div className="tirmo-photo-track" ref={track} onScroll={onScroll} data-single={total===1}>
      {slides.map((src,physical)=>{
        const index=logicalIndex(physical);
        const clone=loop&&(physical<lead||physical>=lead+total);
        const label=tx('photoGallery.image',{salon:salonName,index:formatNumber(index+1)});
        const photo=<ImageWithFallback src={src} alt={onOpen||clone?'':label}
          loading={index===initialIndex?'eager':'lazy'} width={960} height={720} animateImage={false}/>;
        return <div className="tirmo-photo-slide" data-current={index===selected} data-clone={clone||undefined}
          aria-hidden={clone||undefined} key={physical}>
          {onOpen?(clone?<span className="tirmo-photo-enlarge">{photo}</span>
            :<button className="tirmo-photo-enlarge" type="button" tabIndex={selected===index?0:-1}
              aria-label={label} aria-haspopup="dialog" onClick={()=>onOpen(index)}>{photo}</button>):photo}
        </div>;
      })}
    </div>
    {total>1&&<footer>
      <Button data-photo-direction="previous" variant="secondary" iconOnly iconLeft={ArrowLeft}
        aria-label={tx('photoGallery.previous')} onClick={()=>step(-1)}/>
      <div className="tirmo-photo-dots">
        {images.map((src,index)=><button key={src} type="button" aria-pressed={index===selected}
          aria-label={tx('photoGallery.image',{salon:salonName,index:formatNumber(index+1)})} onClick={()=>move(index+lead)}/>)}
      </div>
      <Button data-photo-direction="next" variant="secondary" iconOnly iconLeft={ArrowRight}
        aria-label={tx('photoGallery.next')} onClick={()=>step(1)}/>
    </footer>}
    <p aria-live="polite" className="tirmo-photo-count">{formatNumber(selected+1)} / {formatNumber(total)}</p>
  </section>;
}

export function SalonPhotoGallery({images,salonName,initialIndex,onClose}:Photos&{initialIndex:number;onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [visible,setVisible]=useState(false);
  useModalScrollLock(true);

  useLayoutEffect(()=>{
    const element=dialog.current;
    if(!element)return;
    element.showModal();
    setVisible(true);
    return ()=>{if(element.open)element.close();};
  },[]);

  return <dialog ref={dialog} className="tirmo-photo-dialog" aria-label={tx('photoGallery.title',{salon:salonName})}
    onCancel={event=>{event.preventDefault();onClose();}}
    onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div className="tirmo-photo-gallery">
      <header>
        <h2>{tx('photoGallery.title',{salon:salonName})}</h2>
        <Button autoFocus variant="ghost" iconOnly iconLeft={X} aria-label={tx('photoGallery.close')} onClick={onClose}/>
      </header>
      {visible&&<SalonPhotoCarousel images={images} salonName={salonName} initialIndex={initialIndex}/>}
    </div>
  </dialog>;
}
