import {useEffect, useRef, useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {BRAND_NAME} from '../config/brand';
import {tx} from '../i18n/core';
import {useMotionPreference} from '../hooks/useMotionPreference';
import '../styles/tirmo-entrance.css';

export function TirmoEntrance({name, onDismiss, onBrowse, onLogin}: {
  name?: string;
  onDismiss: () => void;
  onBrowse: () => void;
  onLogin?: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const reducedMotion = useMotionPreference();
  const [destination, setDestination] = useState<'browse'|'login'|null>(null);
  const [doorsFinished, setDoorsFinished] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const dismiss = () => {
    dialogRef.current?.close();
    onDismiss();
  };

  const finish = (target:'browse'|'login') => {
    dismiss();
    if (target === 'login') onLogin?.();
    else onBrowse();
  };

  const choose = (target:'browse'|'login') => {
    if (destination) return;
    if (reducedMotion) finish(target);
    else setDestination(target);
  };

  return (
    <dialog ref={dialogRef} className="tirmo-entrance" aria-labelledby="tirmo-entrance-title"
      onCancel={event => { event.preventDefault(); if (!destination) dismiss(); }}>
      <div className="tirmo-entrance-content" data-leaving={Boolean(destination)} onAnimationEnd={event=>{
        if(destination&&event.target===event.currentTarget&&event.animationName==='tirmo-entrance-exit')finish(destination);
      }}>
        {!reducedMotion && !doorsFinished && <div className="tirmo-entrance-brand" aria-hidden="true"
          onAnimationEnd={event => {
            if (event.target === event.currentTarget) setDoorsFinished(true);
          }}>
          <div className="tirmo-entrance-cabinet">
            <span className="tirmo-entrance-door tirmo-entrance-door-left"/>
            <span className="tirmo-entrance-door tirmo-entrance-door-right"/>
          </div>
          <span className="tirmo-entrance-wordmark">{BRAND_NAME.toLowerCase()}</span>
        </div>}
        <div className="tirmo-entrance-greeting">
          <h1 id="tirmo-entrance-title">{name ? tx('entrance.named', {name}) : tx('entrance.guest')}</h1>
          <div className="tirmo-entrance-actions">
            <button type="button" className="tirmo-entrance-browse" aria-disabled={Boolean(destination)}
              onClick={()=>choose('browse')}>{tx('entrance.browse')} <ArrowRight size={17} aria-hidden="true"/></button>
            {onLogin&&<button type="button" className="tirmo-entrance-login" aria-disabled={Boolean(destination)}
              onClick={()=>choose('login')}>{tx('emailAccount.login')}</button>}
          </div>
        </div>
      </div>
    </dialog>
  );
}
