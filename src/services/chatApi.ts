import {activeLanguage} from '../i18n/core';
import { tx } from "../i18n/core";
import { isChatAction, type ChatReply, type ChatTurn } from '../config/chatConfig';
export class ChatApiError extends Error {
 constructor(message:string, public status=0, public retryAfter=0){super(message);}
}
export async function sendChat(turns:ChatTurn[],signal:AbortSignal):Promise<ChatReply> {
 const messages=turns.slice(-10).map(turn=>({role:turn.role,content:turn.content.slice(0,500)}));
 while(messages.length>1&&new TextEncoder().encode(JSON.stringify({messages,lang:activeLanguage()})).length>15_000)messages.shift();
 let response:Response;
 try{response=await fetch('/api/chat',{method:'POST',credentials:'same-origin',redirect:'manual',headers:{'content-type':'application/json'},body:JSON.stringify({messages,lang:activeLanguage()}),signal});}
 catch{throw new ChatApiError(tx("chat.m7f5148ed23"));}
 let body:unknown;try{body=await response.json();}catch{throw new ChatApiError(tx("chat.m14126a9959"),response.status);}
 if(!response.ok)throw new ChatApiError(response.status===429?tx("chat.me01b8ef099"):tx("chat.me63ae21e0a"),response.status,Number(response.headers.get('Retry-After'))||0);
 if(!body||typeof body!=='object'||!('text' in body)||typeof body.text!=='string'||!body.text.trim()||body.text.length>500)throw new ChatApiError(tx("chat.m44645785cc"));
 const data=body as ChatReply;
 return {text:data.text,actions:Array.isArray(data.actions)?data.actions.filter(isChatAction):[],contact:data.contact===true,source:data.source==='gemini'?'gemini':'faq'};
}
