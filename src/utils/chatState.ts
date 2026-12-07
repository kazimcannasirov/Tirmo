import {STORAGE_KEYS} from '../config/brand';
import {readMigratedStorage,LEGACY_STORAGE_KEYS} from './storageMigration';
import { tx } from "../i18n/core";
import { isChatAction, type ChatTurn, type ChatAction } from '../config/chatConfig';
export interface ChatMessage extends ChatTurn {id:string;actions?:ChatAction[];contact?:boolean;error?:boolean;retryFor?:string}
export const CHAT_GREETING=tx("chat.m07e56b1de5");
export function chatId(){return globalThis.crypto?.randomUUID?.()??'chat-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);}
export function parseChatHistory(raw:string|null):ChatMessage[]{
 try{const data:unknown=JSON.parse(raw??'null');if(!Array.isArray(data))return [];
 return data.slice(-40).flatMap(item=>{
  if(!item||typeof item!=='object'||typeof item.id!=='string'||!['user','assistant'].includes(item.role)||typeof item.content!=='string'||!item.content.trim()||item.content.length>500)return [];
  return [{id:item.id.slice(0,100),role:item.role,content:item.content,actions:Array.isArray(item.actions)?item.actions.filter(isChatAction):[],contact:item.contact===true,error:item.error===true,retryFor:typeof item.retryFor==='string'?item.retryFor.slice(0,100):undefined} as ChatMessage];
 });}catch{return [];}
}
export function loadChatHistory(scope:string){
 let history:ChatMessage[]=[];try{history=parseChatHistory(readMigratedStorage('session',STORAGE_KEYS.chatHistory(scope),LEGACY_STORAGE_KEYS.chatHistory(scope)));}catch{}
 if(!history.length)return [{id:chatId(),role:'assistant' as const,content:CHAT_GREETING}];
 if(history.at(-1)?.role==='user')history.push({id:chatId(),role:'assistant',content:tx("chat.m6e0a75604b"),error:true,retryFor:history.at(-1)!.id});
 return history;
}
export function readChatMuted(){try{return readMigratedStorage('local',STORAGE_KEYS.chatMuted,LEGACY_STORAGE_KEYS.chatMuted)==='true';}catch{return false;}}
let greeted=false;
export function firstChatGreeting(){if(greeted)return false;greeted=true;try{if(readMigratedStorage('session',STORAGE_KEYS.chatGreeted,LEGACY_STORAGE_KEYS.chatGreeted))return false;sessionStorage.setItem(STORAGE_KEYS.chatGreeted,'true');}catch{}return true;}
