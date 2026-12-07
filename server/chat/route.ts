import {displayBrandText} from '../../src/config/brand';
import type { RequestHandler } from 'express';
import { GoogleGenAI } from '@google/genai';
import type { ChatTurn } from '../../src/config/chatConfig';
import { CHAT_SYSTEM_PROMPT, faqReply } from './knowledge';

export const DEFAULT_CHAT_MODEL = 'gemini-3.5-flash-lite';
export function validateChatBody(body:unknown):ChatTurn[] | null {
 if (!body || typeof body!=='object' || Array.isArray(body) || Object.keys(body).some(key=>!['messages','lang'].includes(key)) || ('lang' in body&&(typeof body.lang!=='string'||!['az','en','ru','tr'].includes(body.lang))) || !('messages' in body) || !Array.isArray(body.messages) || body.messages.length<1 || body.messages.length>10) return null;
 const result:ChatTurn[]=[];
 for(const turn of body.messages){
  if(!turn||typeof turn!=='object'||Array.isArray(turn)||Object.keys(turn).length!==2||!['user','assistant'].includes(turn.role)||typeof turn.content!=='string'||!turn.content.trim()||turn.content.length>500)return null;
  result.push({role:turn.role,content:turn.content.trim()});
 }
 return result.at(-1)?.role==='user'?result:null;
}
interface ChatOptions {
 apiKey?:string; model?:string; now?:()=>number; timeoutMs?:number;
 generate?:(messages:ChatTurn[],instruction:string,signal:AbortSignal)=>Promise<string>;
}
export function createChatHandler(options:ChatOptions={}):RequestHandler {
 const key=options.apiKey??process.env.GEMINI_API_KEY??'';
 const model=options.model?.trim()||process.env.CHAT_MODEL?.trim()||DEFAULT_CHAT_MODEL;
 const clock=options.now??Date.now,timeout=options.timeoutMs??8000;
 const buckets=new Map<string,{count:number;until:number}>();let active=0;
 let client:GoogleGenAI|null=null;
 const generate=options.generate??(async(messages,instruction,signal)=>{
  client??=new GoogleGenAI({apiKey:key});
  const result=await client.models.generateContent({model,contents:messages.slice(messages.findIndex(turn=>turn.role==='user')).map(turn=>({role:turn.role==='assistant'?'model':'user',parts:[{text:turn.content}]})),config:{systemInstruction:instruction,maxOutputTokens:240,temperature:0.2,abortSignal:signal,httpOptions:{timeout,retryOptions:{attempts:1}}}});
  return result.text??'';
 });
 return async(req,res)=>{
  res.set('Cache-Control','no-store').set('X-Content-Type-Options','nosniff');
  // Do not trust spoofable X-Forwarded-For / CF headers or change global proxy policy.
  const ip=req.ip??req.socket.remoteAddress??'unknown',now=clock();
  for(const [id,bucket]of buckets)if(bucket.until<=now)buckets.delete(id);
  if(!buckets.has(ip)&&buckets.size>=5000){res.status(429).set('Retry-After','60').json({error:{message:'Sorğu çoxdur. Bir dəqiqə sonra yenidən cəhd edin.'}});return;}
  const bucket=buckets.get(ip)??{count:0,until:now+60_000};bucket.count++;buckets.set(ip,bucket);
  if(bucket.count>12){res.status(429).set('Retry-After',String(Math.max(1,Math.ceil((bucket.until-now)/1000)))).json({error:{message:'Çox tez-tez yazırsınız. Bir dəqiqə sonra yenidən cəhd edin.'}});return;}
  const messages=validateChatBody(req.body);
  if(!messages){res.status(400).json({error:{message:'Son 1–10 mesajı göndərin; hər mesaj ən çox 500 simvol ola bilər.'}});return;}
  const answer=faqReply(messages,req.body.lang);
  // Specific prices, unknown facts, human support and credentials are answered deterministically.
  if(!key||['unknown','contact','security','price','availability'].includes(answer.topic)||active>=4){res.json(answer.reply);return;}
  active++;const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  const onClose=()=>controller.abort();res.on('close',onClose);
  try{
   const response=await Promise.race([
    generate(messages,CHAT_SYSTEM_PROMPT+`\nCavab dili: ${answer.language}. Bu sual üçün etibarlı baza cavabı: ${answer.reply.text}`,controller.signal),
    new Promise<never>((_resolve,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('chat-timeout'));},timeout);}),
   ]);
   const text=response.replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/(?:https?:\/\/|www\.)\S+/gi,'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim();
   if(!res.destroyed)res.json(!text||text.length>500||text.includes(key)||text.includes('SALONBOOK_SYSTEM_ONLY')?answer.reply:{...answer.reply,text:displayBrandText(text),source:'gemini'});
  }catch{
   // No raw SDK messages, keys, prompt contents, requests or stack traces are logged/returned.
   if(!res.destroyed)res.json(answer.reply);
  }finally{if(timer)clearTimeout(timer);res.off('close',onClose);active--;}
 };
}
