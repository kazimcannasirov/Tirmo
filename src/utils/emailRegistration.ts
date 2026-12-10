import {parseCustomerAge} from './customerProfile';
import {tx} from '../i18n/core';
import {validSalonCategories} from './salonCategories';
import type {SalonCategory,CityName} from '../types/salon';
import type {OwnerPlan} from './subscriptionPolicy';
export interface EmailRegistrationInput{
 requestedPlan?:OwnerPlan;
 age?:string;
 displayName:string;email:string;phone:string;password:string;
 salonName:string;city:CityName;district:string;address:string;categories:SalonCategory[];businessPhone:string;description:string;
 serviceName:string;servicePrice:string;serviceDuration:string;
}
export function validateEmailRegistration(input:EmailRegistrationInput,owner:boolean):string|null{
 if(input.displayName.trim().length<2||input.displayName.trim().length>80)return tx('emailAccount.invalidName');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())||input.email.trim().length>160)return tx('emailAccount.invalidEmail');
 if(!/^\+?[\d\s()-]{9,30}$/.test(input.phone)||input.phone.replace(/\D/g,'').length<9)return tx('emailAccount.invalidPhone');
 if(!owner&&input.age!==undefined&&parseCustomerAge(input.age)===undefined)return tx('reputation.invalidAge');
 if(input.password.length<8)return tx('emailAccount.invalidPassword');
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
