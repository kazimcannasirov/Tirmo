import {lazy,Suspense,useEffect,useState} from 'react';
import type {AppView} from '../types/salon';
import {prepareChatAudio} from '../utils/chatSound';
const ChatWidget=lazy(()=>import('./ChatWidget'));
interface Props {showOwner?:boolean;currentView:AppView;onNavigate:(view:AppView)=>void;scope:string}
export function ChatWidgetLauncher({currentView,onNavigate,scope,showOwner}:Props){
 const [ready,setReady]=useState(false);
 useEffect(()=>{const timer=setTimeout(()=>setReady(true),3000);const cleanup=prepareChatAudio();return()=>{clearTimeout(timer);cleanup();};},[]);
 if(!ready||currentView.name==='admin')return null;
 const greetingView=currentView.name==='home'||currentView.name==='directory';
 return <Suspense fallback={null}><ChatWidget showOwner={showOwner} key={scope} scope={scope} showGreeting={greetingView} onNavigate={onNavigate}/></Suspense>;
}
