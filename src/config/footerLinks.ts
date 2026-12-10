/** Add verified platform URLs here. Empty entries remain visibly unavailable. */
export const FOOTER_LINKS = {
 email: '',
 phone: '',
 whatsapp: 'https://wa.me/994103351799',
 instagram: '',
 facebook: '',
 terms: '',
 privacy: '',
};
export function publicFooterUrl(value:string):string|null {
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
export function footerContacts(){
 const links:{href:string;label:string}[]=[];
 if(/^[a-zA-Z0-9._+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(FOOTER_LINKS.email))links.push({href:'mailto:'+FOOTER_LINKS.email,label:FOOTER_LINKS.email});
 if(/^\+\d{8,15}$/.test(FOOTER_LINKS.phone))links.push({href:'tel:'+FOOTER_LINKS.phone,label:FOOTER_LINKS.phone});
 return links;
}
