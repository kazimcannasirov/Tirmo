import {parseCustomerAge} from './customerProfile';
import {tx} from '../i18n/core';
import {validSalonCategories} from './salonCategories';
import type {SalonCategory,CityName} from '../types/salon';
import type {OwnerPlan} from './subscriptionPolicy';
export const REGISTRATION_EMAIL_DOMAINS=['gmail.com','hotmail.com','mail.ru','outlook.com'] as const;
export const MIN_REGISTRATION_AGE=15;
export const MAX_REGISTRATION_AGE=120;
export const REGISTRATION_PASSWORD_RULES={
 length:(password:string)=>Array.from(password).length>=8,
 uppercase:(password:string)=>/\p{Lu}/u.test(password),
 digit:(password:string)=>/[0-9]/.test(password),
 symbol:(password:string)=>/[\p{P}\p{S}]/u.test(password),
};

export function ageFromBirthDate(date:string,today:Date):number|undefined{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return undefined;
 const [year,month,day]=date.split('-').map(Number);
 const parsed=new Date(Date.UTC(year,month-1,day));
 if(parsed.getUTCFullYear()!==year||parsed.getUTCMonth()!==month-1||parsed.getUTCDate()!==day)return undefined;
 const beforeBirthday=today.getMonth()+1<month||(today.getMonth()+1===month&&today.getDate()<day);
 return today.getFullYear()-year-Number(beforeBirthday);
}

export function registrationPhoneDigits(value:string):string{
 const digits=value.replace(/\D/g,'');
 if(digits.startsWith('00994'))return digits.slice(5);
 if(digits.startsWith('994')&&(value.trimStart().startsWith('+')||digits.length>9))return digits.slice(3);
 return digits.length===10&&digits.startsWith('0')?digits.slice(1):digits;
}

function validNamePart(value:string):boolean{
 const name=value.trim().normalize('NFC');
 const letters=name.toLowerCase().replace(/[^\p{L}]/gu,'');
 return name.length>=2&&name.length<=40&&/^\p{L}[\p{L}\p{M}]*(?:[ ’'-]\p{L}[\p{L}\p{M}]*)*$/u.test(name)
  && !/^(?:test|qwerty|asdf|jajaj|abc|xyz|unknown)$/.test(letters)
  && !/^(.)\1+$/u.test(letters)&&!/^(.{2,3})\1{2,}$/u.test(letters);
}
export interface EmailRegistrationInput{
 requestedPlan?:OwnerPlan;
 age?:string;
 birthDate?:string;
 firstName?:string;
 lastName?:string;
 displayName:string;email:string;phone:string;password:string;
 salonName:string;city:CityName;district:string;address:string;categories:SalonCategory[];businessPhone:string;description:string;
 serviceName:string;servicePrice:string;serviceDuration:string;
}
export function registrationAge(input:EmailRegistrationInput):number|undefined{
 return input.birthDate?ageFromBirthDate(input.birthDate,new Date()):parseCustomerAge(input.age??'');
}
export function validateEmailRegistration(input:EmailRegistrationInput,owner:boolean,created=false):string|null{
 const [first,...rest]=input.displayName.trim().split(/\s+/);
 if(input.displayName.trim().length>80||!validNamePart(input.firstName??first)||!validNamePart(input.lastName??rest.join(' ')))return tx('registrationDetails.invalidName');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())||input.email.trim().length>160)return tx('emailAccount.invalidEmail');
 if(!created&&!REGISTRATION_EMAIL_DOMAINS.some(domain=>input.email.trim().toLowerCase().endsWith('@'+domain)))return tx('registrationDetails.invalidDomain');
 if(!/^\+994\d{9}$/.test(input.phone))return tx('registrationDetails.invalidPhone');
 const age=registrationAge(input);
 if(!owner&&!input.birthDate&&!input.age?.trim())return tx('registrationAgeRequired');
 if(!owner&&(age===undefined||age<MIN_REGISTRATION_AGE||age>MAX_REGISTRATION_AGE))return tx('registrationDetails.invalidAge');
 if(!created&&!Object.values(REGISTRATION_PASSWORD_RULES).every(check=>check(input.password)))return tx('registrationCredentials.passwordInvalid');
 if(owner){
  if(input.salonName.trim().length<2||input.salonName.trim().length>100)return tx('emailAccount.invalidSalon');
  if(!['Bakı','Gəncə','Sumqayıt'].includes(input.city)||input.district.trim().length<2||input.district.trim().length>80||input.address.trim().length<4||input.address.trim().length>180)return tx('emailAccount.invalidAddress');
  if(!validSalonCategories(input.categories))return tx('emailAccount.invalidCategory');
  if(!/^\+994\d{9}$/.test(input.businessPhone.replace(/[\s()-]/g,'')))return tx('emailAccount.invalidBusinessPhone');
  if(input.description.trim().length<10||input.description.trim().length>1500)return tx('emailAccount.invalidDescription');
  if(input.serviceName.trim().length<2||input.serviceName.trim().length>100||!Number.isFinite(Number(input.servicePrice))||Number(input.servicePrice)<1||Number(input.servicePrice)>10000||!Number.isInteger(Number(input.serviceDuration))||Number(input.serviceDuration)<5||Number(input.serviceDuration)>480)return tx('emailAccount.invalidService');
 }
 return null;
}
export function emailAccountError(error:unknown):string{
 const code=String((error as {code?:unknown})?.code??'');
 const key:Record<string,string>={'auth/invalid-credential':'invalidCredentials','auth/wrong-password':'invalidCredentials','auth/user-not-found':'invalidCredentials','auth/email-already-in-use':'emailInUse','auth/weak-password':'invalidPassword','auth/invalid-email':'invalidEmail','auth/too-many-requests':'tooMany','auth/network-request-failed':'network','auth/operation-not-allowed':'providerDisabled','auth/user-disabled':'disabled','permission-denied':'permission','auth/requires-recent-login':'recentLogin'};
 return tx('emailAccount.'+(key[code]??'failed'));
}
