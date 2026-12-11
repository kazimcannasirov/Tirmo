import {MOTION_EASE,MOTION_SMALL,MOTION_OFFSET} from '../config/motion';
import {Button} from './ui/Button.jsx';
import {STORAGE_KEYS,displayBrandText} from '../config/brand';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import {useEffect,useRef,useState,type CSSProperties,type FormEvent} from 'react';
import {AnimatePresence,motion} from 'motion/react';
import {ArrowRight,MessageCircle,Volume2,VolumeX,X,RotateCcw,Send,Headphones} from 'lucide-react';
import type {AppView} from '../types/salon';
import {CHAT_ACTIONS,CHAT_CHIPS,chatContactLinks,chatNavigationAction,type ChatAction} from '../config/chatConfig';
import {sendChat,ChatApiError} from '../services/chatApi';
import {chatId,CHAT_GREETING,firstChatGreeting,loadChatHistory,readChatMuted,type ChatMessage} from '../utils/chatState';
import {playChatDing,unlockChatAudio} from '../utils/chatSound';
import {useMotionPreference} from '../hooks/useMotionPreference';
import {SalonBookLogo} from './SalonBookLogo';

interface Props {showOwner?:boolean;scope:string;showGreeting?:boolean;onNavigate:(view:AppView)=>void}
const ease=MOTION_EASE;
export default function ChatWidget({scope,onNavigate,showGreeting=true,showOwner=false}:Props){
  useSiteLanguage();
 const reduced=useMotionPreference();
 const [open,setOpen]=useState(false),[greeting,setGreeting]=useState(false),[muted,setMuted]=useState(readChatMuted);
 const [messages,setMessages]=useState<ChatMessage[]>(()=>loadChatHistory(scope));
 const [draft,setDraft]=useState(''),[pending,setPending]=useState(false),[unread,setUnread]=useState(0);
 const [confirmReset,setConfirmReset]=useState(false),[showContact,setShowContact]=useState(false);
 const [viewport,setViewport]=useState(()=>({height:window.visualViewport?.height??window.innerHeight,offset:Math.max(0,window.innerHeight-(window.visualViewport?.height??window.innerHeight)-(window.visualViewport?.offsetTop??0))}));
 const openRef=useRef(false),mutedRef=useRef(muted),request=useRef<AbortController|null>(null);
 const launcher=useRef<HTMLButtonElement>(null),input=useRef<HTMLTextAreaElement>(null),scroll=useRef<HTMLDivElement>(null),cancelReset=useRef<HTMLButtonElement>(null);
 const contacts=chatContactLinks();
 useEffect(()=>{mutedRef.current=muted;try{localStorage.setItem(STORAGE_KEYS.chatMuted,String(muted));}catch{}},[muted]);
 useEffect(()=>{try{sessionStorage.setItem(STORAGE_KEYS.chatHistory(scope),JSON.stringify(messages.slice(-40)));}catch{}},[messages,scope]);
 useEffect(()=>{if(!showGreeting){setGreeting(false);return;}if(!firstChatGreeting())return;setGreeting(true);if(!mutedRef.current)playChatDing('greeting');const timer=setTimeout(()=>setGreeting(false),8000);return()=>clearTimeout(timer);},[showGreeting]);
 useEffect(()=>()=>{const active=request.current;request.current=null;active?.abort();},[]);
 useEffect(()=>{
  let frame=0;const update=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{const visual=window.visualViewport,height=visual?.height??window.innerHeight,offset=Math.max(0,window.innerHeight-height-(visual?.offsetTop??0));setViewport(old=>old.height===height&&old.offset===offset?old:{height,offset});});};
  window.addEventListener('resize',update);window.visualViewport?.addEventListener('resize',update);window.visualViewport?.addEventListener('scroll',update);
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('resize',update);window.visualViewport?.removeEventListener('resize',update);window.visualViewport?.removeEventListener('scroll',update);};
 },[]);
 function close(restoreFocus=true){openRef.current=false;setOpen(false);setConfirmReset(false);if(restoreFocus)requestAnimationFrame(()=>launcher.current?.focus({preventScroll:true}));}
 function goToAction(action:ChatAction){
  close(false);
  onNavigate(CHAT_ACTIONS[action].view);
 }
 function expand(){openRef.current=true;setOpen(true);setGreeting(false);setUnread(0);}
 useEffect(()=>{
  if(!open)return;const frame=requestAnimationFrame(()=>{if(window.matchMedia('(pointer:fine)').matches)input.current?.focus({preventScroll:true});});
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();close();}};window.addEventListener('keydown',onKey);
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('keydown',onKey);};
 },[open]);
 useEffect(()=>{if(open&&scroll.current)scroll.current.scrollTo({top:scroll.current.scrollHeight,behavior:reduced?'auto':'smooth'});},[open,messages,pending,reduced,viewport.height,showContact]);
 useEffect(()=>{if(confirmReset)cancelReset.current?.focus();},[confirmReset]);
 async function send(content:string,retryId?:string){
  const text=content.trim();if(!text||text.length>500||request.current)return;
  const action=chatNavigationAction(text);
  if(action){setDraft('');goToAction(action);return;}
  const user:ChatMessage={id:chatId(),role:'user',content:text};
  const transcript=[...messages.filter(message=>message.id!==retryId),user].slice(-40);
  setMessages(transcript);setDraft('');setShowContact(false);setPending(true);setConfirmReset(false);
  const controller=new AbortController();request.current=controller;
  const timer=setTimeout(()=>controller.abort(),11_000);
  try{
   const reply=await sendChat(transcript.filter(message=>!message.error).map(({role,content})=>({role,content})),controller.signal);
   if(controller.signal.aborted)return;
   setMessages(old=>[...old,{id:chatId(),role:'assistant',content:reply.text,actions:reply.actions,contact:reply.contact}].slice(-40) as ChatMessage[]);
   if(!openRef.current)setUnread(old=>Math.min(old+1,99));if(!mutedRef.current)playChatDing('reply');
  }catch(error){
   if(!controller.signal.aborted||request.current===controller){
    setMessages(old=>[...old,{id:chatId(),role:'assistant',content:error instanceof ChatApiError?error.message:tx("chat.me63ae21e0a"),error:true,retryFor:user.id}].slice(-40) as ChatMessage[]);
    if(!openRef.current)setUnread(old=>Math.min(old+1,99));
   }
  }finally{clearTimeout(timer);if(request.current===controller){request.current=null;setPending(false);}}
 }
 function submit(event:FormEvent){event.preventDefault();void send(draft);}
 function reset(){setMessages([{id:chatId(),role:'assistant',content:systemText(CHAT_GREETING)}]);setDraft('');setUnread(0);setShowContact(false);setConfirmReset(false);requestAnimationFrame(()=>input.current?.focus({preventScroll:true}));}
 const appearance={initial:reduced?false as const:{opacity:0,scale:.95,y:MOTION_OFFSET},animate:{opacity:1,scale:1,y:0},exit:reduced?{opacity:1}:{opacity:0,scale:.95,y:MOTION_OFFSET},transition:{duration:reduced?0:MOTION_SMALL,ease}};
 return <div className="sb-chat-root" style={{'--sb-chat-height':viewport.height+'px','--sb-chat-offset':viewport.offset+'px'} as CSSProperties}>
  <AnimatePresence>
   {showGreeting&&greeting&&!open&&<Button data-sb-motion-owner="css-chat" key="greeting" type="button" className="sb-chat-greeting" aria-label={tx("chat.m8ae76f6cfd")} onClick={expand}>{tx("chat.mc173e1f8e5")}</Button>}
  </AnimatePresence>
  <Button data-sb-motion-owner="css-chat" ref={launcher} type="button" className="sb-chat-launcher" hidden={open} aria-label={tx("chat.m870ff96d9a")} aria-haspopup="dialog" aria-expanded={open} onClick={expand}>
   <MessageCircle size={24} aria-hidden="true"/>{unread>0&&<span className="sb-chat-badge" aria-label={tx("chat.m590807ae41", {v0: unread})}>{unread>9?'9+':unread}</span>}
  </Button>
  <AnimatePresence>
   {open&&<motion.section data-sb-motion-owner="chat" {...appearance} key="panel" role="dialog" aria-modal="false" aria-labelledby="sb-chat-title" className="sb-chat-panel" data-lenis-prevent>
    <header className="sb-chat-header">
     <SalonBookLogo variant="mark" tone="dark" size="xs" decorative/>
     <div className="sb-chat-heading"><h2 id="sb-chat-title">{tx("chat.m9855079f2f")}</h2><span className="sb-chat-online">{tx("design.chatType")}</span></div>
     <div className="sb-chat-tools">
      <Button iconOnly type="button" aria-label={muted?tx("chat.mbd7e578c56"):tx("chat.mf581aa37f0")} aria-pressed={!muted} onClick={()=>{const next=!muted;mutedRef.current=next;if(!next)unlockChatAudio();setMuted(next);}}>{muted?<VolumeX size={18} aria-hidden="true"/>:<Volume2 size={18} aria-hidden="true"/>}</Button>
      <Button iconOnly type="button" aria-label={tx("chat.mb9e9cc1d05")} disabled={pending} onClick={()=>setConfirmReset(value=>!value)}><RotateCcw size={17} aria-hidden="true"/></Button>
      <Button iconOnly type="button" aria-label={tx("chat.md3b4b6fc10")} onClick={()=>close()}><X size={20} aria-hidden="true"/></Button>
     </div>
    </header>
    {confirmReset&&<div className="sb-chat-reset" role="alertdialog" aria-label={tx("chat.m714ae6cf2a")}><p>{tx("chat.mdb408259b9")}</p><div><Button variant="secondary" ref={cancelReset} type="button" className="sb-button-outline" aria-label={tx("chat.m364e4116e1")} onClick={()=>setConfirmReset(false)}>{tx("chat.mb68a3150ea")}</Button><Button variant="primary" type="button" className="sb-button-primary" aria-label={tx("chat.md045743006")} onClick={reset}>{tx("chat.m82c50a2e9f")}</Button></div></div>}
    <div ref={scroll} className="sb-chat-messages" role="log" aria-live="polite" aria-relevant="additions text" aria-label={tx("chat.ma899574ebd")}>
     {messages.map(message=><div data-sb-motion-owner="css-chat" key={message.id} className={'sb-chat-message '+(message.role==='user'?'is-user':'is-bot')}>
      <p>{message.role==='assistant'?displayBrandText(messages[0]?.id===message.id?systemText(message.content):message.content):message.content}</p>
      {message.actions&&message.actions.length>0&&<div className="sb-chat-actions">{message.actions.filter(action=>showOwner||(action!=='register'&&action!=='mySalons')).map(action=><Button key={action} type="button" aria-label={systemText(CHAT_ACTIONS[action].label)} onClick={()=>goToAction(action)}>{systemText(CHAT_ACTIONS[action].label)}<ArrowRight size={14} aria-hidden="true"/></Button>)}</div>}
      {message.contact&&<Button variant="secondary" type="button" className="sb-chat-contact" aria-label={tx("chat.m4ab289250f")} onClick={()=>setShowContact(true)}><Headphones size={15} aria-hidden="true"/>{tx("chat.m39d8d14117")}</Button>}
      {message.error&&<Button variant="secondary" type="button" className="sb-chat-retry" aria-label={tx("chat.m0ef14dde9a")} disabled={pending} onClick={()=>{const question=messages.find(turn=>turn.id===message.retryFor&&turn.role==='user');if(question)void send(question.content,message.id);}}>{tx("chat.m07f8878030")}</Button>}
     </div>)}
     {pending&&<div className="sb-chat-typing" role="status"><span>{tx("chat.m29efb178d4")}</span><span aria-hidden="true"><i/><i/><i/></span></div>}
     {messages.length===1&&!pending&&<div className="sb-chat-chips" aria-label={tx("chat.ma57008c295")}>
      {(showOwner?CHAT_CHIPS:CHAT_CHIPS.slice(0,3)).map(chip=><Button surface type="button" key={chip.key}
        onClick={()=>'action' in chip?goToAction(chip.action):void send(tx(chip.key))}>{tx(chip.key)}</Button>)}
     </div>}
     {showContact&&<div className="sb-chat-contact-panel" role="region" aria-label={tx("chat.m9c5ba8c3ed")}><div><strong>{tx("chat.m39d8d14117")}</strong><Button type="button" aria-label={tx("chat.m1f557d01c8")} onClick={()=>setShowContact(false)}><X size={16} aria-hidden="true"/></Button></div>
      {contacts.length?contacts.map(link=><a key={link.href} href={link.href} aria-label={systemText(link.label)} {...(link.href.startsWith('https:')?{target:'_blank',rel:'noopener noreferrer'}:{})}>{systemText(link.label)}</a>):<><p>{tx("chat.me9325ab57d")}</p><Button type="button" aria-label={tx("chat.mdd6ed9e017")} onClick={()=>goToAction('directory')}>{tx("chat.mfd9e936e1b")}</Button></>}
     </div>}
    </div>
    <form className="sb-chat-composer" onSubmit={submit}>
     <label htmlFor="sb-chat-input" className="sr-only">{tx("chat.m8b6acc6167")}</label>
     <div><textarea ref={input} id="sb-chat-input" value={draft} rows={2} maxLength={500} placeholder={tx("chat.ma43754bb93")} onChange={event=>setDraft(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();if(!pending)void send(draft);}}}/>
      <Button variant="primary" iconOnly type="submit" className="sb-button-primary" aria-label={tx("chat.m766bfb151d")} disabled={pending||!draft.trim()}><Send size={18} aria-hidden="true"/></Button></div>
     <div className="sb-chat-composer-note"><span>{tx("chat.mbe0fec74c1")}</span><span aria-label={tx("chat.m755aef154a", {v0:draft.length})}>{draft.length}/500</span></div>
    </form>
   </motion.section>}
  </AnimatePresence>
 </div>;
}
