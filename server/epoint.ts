import {BRAND_NAME} from '../src/config/brand';
import { createHash, timingSafeEqual } from 'node:crypto';
import { ApiError } from './firebaseRest';
import { MONTHLY_PRICE_AZN } from '../src/utils/subscriptionPolicy';
export interface EpointConfig {publicKey:string;privateKey:string;publicUrl:string}
export class EpointGateway {
 readonly config:EpointConfig;
 constructor(config:EpointConfig={publicKey:process.env.EPOINT_PUBLIC_KEY??'',privateKey:process.env.EPOINT_PRIVATE_KEY??'',publicUrl:process.env.SALONBOOK_PUBLIC_URL??''},private fetcher:typeof fetch=fetch){this.config=config;}
 configured(){try{const u=new URL(this.config.publicUrl);return !!(this.config.publicKey&&this.config.privateKey&&u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash);}catch{return false;}}
 signature(data:string){return createHash('sha1').update(this.config.privateKey+data+this.config.privateKey).digest('base64');}
 verify(data:unknown,signature:unknown):Record<string,unknown>{
 if(!this.configured())throw new ApiError('unavailable','Ödəniş xidməti qurulmayıb.',503);
 if(typeof data!=='string'||data.length>24000||!/^[A-Za-z0-9+/]+={0,2}$/.test(data)||typeof signature!=='string'||signature.length>128)throw new ApiError('permission-denied','Callback yoxlanmadı.',403);
 const actual=Buffer.from(signature),expected=Buffer.from(this.signature(data));
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw new ApiError('permission-denied','Callback yoxlanmadı.',403);
 try{const value=JSON.parse(Buffer.from(data,'base64').toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value;}catch{throw new ApiError('invalid-argument','Callback formatı düzgün deyil.');}
 }
 private async post(endpoint:'request'|'get-status',payload:Record<string,unknown>){
 if(!this.configured())throw new ApiError('unavailable','Onlayn ödəniş üçün merchant hesabı və ictimai HTTPS ünvanı qurulmalıdır.',503);
 const data=Buffer.from(JSON.stringify({public_key:this.config.publicKey,...payload})).toString('base64');
 try{const r=await this.fetcher('https://epoint.az/api/1/'+endpoint,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({data,signature:this.signature(data)}),signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();const body=await r.json();if(!body||typeof body!=='object')throw Error();return body as Record<string,unknown>;}catch{throw new ApiError('unavailable','Ödəniş provayderindən cavab alınmadı. Statusu yoxlayın.',503);}
 }
 async create(orderId:string,amount=MONTHLY_PRICE_AZN){
 const base=new URL(this.config.publicUrl).origin;
 const r=await this.post('request',{order_id:orderId,amount,currency:'AZN',language:'az',description:`${BRAND_NAME} — bir aylıq salon abunəsi`,success_redirect_url:base+'/?payment=return#salonlarim',error_redirect_url:base+'/?payment=return#salonlarim'});
 if(r.status!=='success'||typeof r.transaction!=='string'||typeof r.redirect_url!=='string')throw new ApiError('unavailable','Ödəniş səhifəsi yaradıla bilmədi. Statusu yoxlayın.',503);
 const url=new URL(r.redirect_url);if(url.protocol!=='https:'||url.username||url.password)throw new ApiError('unavailable','Ödəniş ünvanı düzgün deyil.',503);
 return {transaction:r.transaction,redirectUrl:url.href};
 }
 async status(transaction:string){return this.post('get-status',{transaction});}
}
