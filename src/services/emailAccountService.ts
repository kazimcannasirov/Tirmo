import {parseCustomerAge} from '../utils/customerProfile';
import {createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,reload,updateProfile,type User} from 'firebase/auth';
import {doc,getDoc,runTransaction,serverTimestamp} from 'firebase/firestore';
import {auth,db,configureAuthPersistence} from '../firebase';
import {buildInitialCustomerProfilePayload} from '../utils/customerProfile';
import {buildNewSalonCreatePayload,DEFAULT_WORKING_HOURS,type SalonRegistrationDraft} from '../utils/salonRegistration';
import {validateEmailRegistration,type EmailRegistrationInput} from '../utils/emailRegistration';
import {tx,i18n} from '../i18n/core';
import {DATA} from '../i18n/dataValues';
export async function loginWithEmail(email:string,password:string,remember:boolean){await configureAuthPersistence(remember);return (await signInWithEmailAndPassword(auth,email.trim(),password)).user;}
export async function createEmailAccount(input:EmailRegistrationInput,owner:boolean):Promise<User>{
 const error=validateEmailRegistration(input,owner);if(error)throw Error(error);
 await auth.authStateReady();const {user}=await createUserWithEmailAndPassword(auth,input.email.trim(),input.password);
 await updateProfile(user,{displayName:input.displayName.trim()}).catch(()=>{/* Firestore keeps the submitted name if Auth profile update is unavailable. */});
 return user;
}
export async function sendAccountVerification(){if(!auth.currentUser)throw Error(tx('emailAccount.failed'));auth.languageCode=i18n.resolvedLanguage??'az';await sendEmailVerification(auth.currentUser);}
export async function resetAccountPassword(email:string){await auth.authStateReady();auth.languageCode=i18n.resolvedLanguage??'az';await sendPasswordResetEmail(auth,email.trim());}
export async function completeEmailRegistration(input:EmailRegistrationInput,owner:boolean){
 const user=auth.currentUser;if(!user)throw Error(tx('emailAccount.failed'));
 await reload(user);if(!user.emailVerified)throw Error(tx('emailAccount.verifyFirst'));await user.getIdToken(true);
 // Password is never stored. The form has already validated it before Auth creation.
 const error=validateEmailRegistration({...input,password:'verified-account'},owner);if(error)throw Error(error);
 if(user.email?.toLowerCase()!==input.email.trim().toLowerCase())throw Error(tx('emailAccount.emailMismatch'));
 const profileRef=doc(db,'users',user.uid);const salonRef=doc(db,'salons',user.uid);
 await runTransaction(db,async transaction=>{
  const profile=await transaction.get(profileRef);const salon=owner?await transaction.get(salonRef):null;
  if(profile.exists()){
   // Retry is safe, but an existing customer can never promote itself here.
   if(owner&&(profile.data().role!=='salon_owner'||salon?.data()?.ownerUid!==user.uid))throw Error(tx('emailAccount.existingCustomer'));
   return;
  }
  const initial=buildInitialCustomerProfilePayload({uid:user.uid,displayName:input.displayName,email:user.email});
  const age=owner?undefined:parseCustomerAge(input.age??'');
  transaction.set(profileRef,{...initial,...(age===undefined?{}:{age}),phone:input.phone.trim(),role:owner?'salon_owner':'customer',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  if(owner){
   if(salon?.exists())throw Error(tx('emailAccount.failed'));
   const draft:SalonRegistrationDraft={requestedPlan:input.requestedPlan,name:input.salonName,salonType:input.categories[0]==='barber'?'barber':'beauty',categories:input.categories,unisex:false,tagline:input.salonName,description:input.description,city:input.city,district:input.district,address:input.address,businessPhone:input.businessPhone,instagramHandle:'',coverImageKey:'heroAtelier',workingHours:DEFAULT_WORKING_HOURS.map(day=>({...day,isClosed:true})),services:[{id:'first-service',category:DATA.d06c0b90642,name:input.serviceName,description:'',priceAzn:Number(input.servicePrice),durationMinutes:Number(input.serviceDuration)}]};
   const payload=buildNewSalonCreatePayload(draft,user.uid,user.uid);
   transaction.set(salonRef,{...payload,isOpenNow:false,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  }
 });
 return user;
}

export async function hasRegisteredEmailProfile(user:User){return (await getDoc(doc(db,'users',user.uid))).exists();}
