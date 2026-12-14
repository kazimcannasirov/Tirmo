import {BRAND_NAME} from '../config/brand';
import type {Salon} from '../types/salon';
import {appViewToHash} from './customerProfile';
export function canShareSalon(salon:Pick<Salon,'isDemo'|'approvalStatus'|'slug'>):boolean {
 return salon.isDemo!==true&&salon.approvalStatus==='approved'&&typeof salon.slug==='string'&&salon.slug.trim().length>0;
}
/** Keep the deployed base path; never copy auth/search parameters or the current page hash. */
export function salonShareUrl(base:string,slug:string,selection:{initialStaffId?:string;initialServiceId?:string}={}):string {
 const url=new URL(base);if(!['https:','http:'].includes(url.protocol)||url.username||url.password||!slug.trim()||slug.length>500)throw Error('invalid-share-url');
 url.search='';url.hash=appViewToHash({name:'profile',salonSlug:slug.trim(),...selection});return url.href;
}
export function shareAddressKind(value:string):'local'|'temporary'|'public' {
 const host=new URL(value).hostname.toLowerCase();
 if(host==='localhost'||host==='[::1]'||host.endsWith('.localhost')||/^127\./.test(host)||/^10\./.test(host)||/^192\.168\./.test(host)||/^172\.(1[6-9]|2\d|3[01])\./.test(host))return 'local';
 return host==='trycloudflare.com'||host.endsWith('.trycloudflare.com')?'temporary':'public';
}
export function salonQrFilename(slug:string):string {return BRAND_NAME+'-'+(slug.replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,80)||'salon')+'-QR.png';}
