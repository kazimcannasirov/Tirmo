import {useEffect, useRef, useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {BRAND_NAME} from '../config/brand';
import {tx} from '../i18n/core';
import {useMotionPreference} from '../hooks/useMotionPreference';
import '../styles/tirmo-entrance.css';

const welcomeSessionKey = 'tirmo.welcome.completed';

export function shouldShowTirmoEntrance() {
  try { return !sessionStorage.getItem(welcomeSessionKey); }
  catch { return true; }
}

export function TirmoEntrance({name, onDismiss, onBrowse, onLogin}: {
  name?: string;
  onDismiss: () => void;
  onBrowse: () => void;
  onLogin?: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const reducedMotion = useMotionPreference();
  const [leaving, setLeaving] = useState(false);
  const [doorsFinished, setDoorsFinished] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    try { sessionStorage.setItem(welcomeSessionKey, '1'); } catch { /* Storage is optional. */ }
    return () => dialog.close();
  }, []);

  const dismiss = () => {
    dialogRef.current?.close();
    onDismiss();
  };

  const finishBrowse = () => {
    dismiss();
    onBrowse();
  };

  return (
    <dialog ref={dialogRef} className="tirmo-entrance" aria-labelledby="tirmo-entrance-title"
      onCancel={event => { event.preventDefault(); if (!leaving) dismiss(); }}>
      <div className="tirmo-entrance-actions">
        <button type="button" className="tirmo-entrance-skip" disabled={leaving} onClick={dismiss}>{tx('entrance.skip')}</button>
        {onLogin && <button type="button" className="tirmo-entrance-login"
          disabled={leaving}
          onClick={() => { dismiss(); onLogin(); }}>{tx('emailAccount.login')}</button>}
      </div>
      <div className="tirmo-entrance-content">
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
          <button type="button" className="tirmo-entrance-browse" aria-disabled={leaving} data-leaving={leaving}
            onClick={() => { if (reducedMotion) finishBrowse(); else setLeaving(true); }}>
            {tx('entrance.browse')} <ArrowRight size={17} aria-hidden="true"
              onAnimationEnd={event => {
                if (leaving && event.animationName === 'tirmo-entrance-arrow') finishBrowse();
              }}/>
          </button>
        </div>
      </div>
    </dialog>
  );
}
