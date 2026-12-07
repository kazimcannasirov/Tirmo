import {lazy,Suspense,useEffect,useState} from 'react';
import type {AppView} from '../types/salon';
import {prepareChatAudio} from '../utils/chatSound';
const ChatWidget=lazy(()=>import('./ChatWidget'));
interface Props {currentView:AppView;onNavigate:(view:AppView)=>void;scope:string}
export function ChatWidgetLauncher({currentView,onNavigate,scope}:Props){
 const [ready,setReady]=useState(false);
 useEffect(()=>{const timer=setTimeout(()=>setReady(true),3000);const cleanup=prepareChatAudio();return()=>{clearTimeout(timer);cleanup();};},[]);
 if(!ready||currentView.name==='admin')return null;
 return <Suspense fallback={null}><ChatWidget key={scope} scope={scope} onNavigate={onNavigate}/></Suspense>;
}
