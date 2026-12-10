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
  const [selected,setSelected]=useState(initialIndex);
  const region=useRef<HTMLElement>(null);
  const track=useRef<HTMLDivElement>(null);
  const total=images.length;

  function center(index:number,behavior:ScrollBehavior){
    const viewport=track.current;
    const slide=viewport?.children[index] as HTMLElement|undefined;
    if(viewport&&slide)viewport.scrollTo({left:slide.offsetLeft+(slide.offsetWidth-viewport.clientWidth)/2,behavior});
  }

  useLayoutEffect(()=>{
    center(initialIndex,'instant');
  },[initialIndex]);

  function select(index:number){
    if(total<2||(!onOpen&&(index<0||index>=total)))return;
    const next=(index+total)%total;
    const focused=document.activeElement;
    if(!onOpen&&focused instanceof HTMLElement&&
      ((next===0&&focused.dataset.photoDirection==='previous')||(next===total-1&&focused.dataset.photoDirection==='next'))){
      region.current?.focus({preventScroll:true});
    }
    setSelected(next);
    const jump=next!==index||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    center(next,jump?'instant':'smooth');
  }

  function onScroll(){
    const viewport=track.current;
    if(!viewport)return;
    const mid=viewport.scrollLeft+viewport.clientWidth/2;
    const index=Array.from(viewport.children).findIndex(node=>{
      const slide=node as HTMLElement;
      return Math.abs(slide.offsetLeft+slide.offsetWidth/2-mid)<=slide.offsetWidth/2;
    });
    if(index>=0)setSelected(index);
  }

  return <section ref={region} tabIndex={-1}
    className={onOpen?'tirmo-photo-carousel tirmo-photo-carousel-inline':'tirmo-photo-carousel'}
    aria-label={tx('photoGallery.title',{salon:salonName})}
    onKeyDown={event=>{
      if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
      event.preventDefault();
      select(selected+(event.key==='ArrowLeft'?-1:1));
    }}>
    <div className="tirmo-photo-track" ref={track} onScroll={onScroll} data-single={total===1}>
      {images.map((src,index)=>{
        const label=tx('photoGallery.image',{salon:salonName,index:formatNumber(index+1)});
        const photo=<ImageWithFallback src={src} alt={onOpen?'':label}
          loading={index===initialIndex?'eager':'lazy'} width={960} height={720} animateImage={false}/>;
        return <div className="tirmo-photo-slide" data-current={index===selected} key={src}>
          {onOpen?<button className="tirmo-photo-enlarge" type="button" tabIndex={selected===index?0:-1}
            aria-label={label} aria-haspopup="dialog" onClick={()=>onOpen(index)}>{photo}</button>:photo}
        </div>;
      })}
    </div>
    {total>1&&<footer>
      <Button data-photo-direction="previous" variant="secondary" iconOnly iconLeft={ArrowLeft} disabled={!onOpen&&selected===0}
        aria-label={tx('photoGallery.previous')} onClick={()=>select(selected-1)}/>
      <div className="tirmo-photo-dots">
        {images.map((src,index)=><button key={src} type="button" aria-pressed={index===selected}
          aria-label={tx('photoGallery.image',{salon:salonName,index:formatNumber(index+1)})} onClick={()=>select(index)}/>)}
      </div>
      <Button data-photo-direction="next" variant="secondary" iconOnly iconLeft={ArrowRight} disabled={!onOpen&&selected===total-1}
        aria-label={tx('photoGallery.next')} onClick={()=>select(selected+1)}/>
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
