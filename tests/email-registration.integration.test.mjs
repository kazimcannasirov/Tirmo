import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {initializeApp as adminApp,deleteApp as deleteAdminApp} from 'firebase-admin/app';
import {getAuth as adminAuth} from 'firebase-admin/auth';
import {getFirestore as adminFirestore} from 'firebase-admin/firestore';
import {readFileSync} from 'node:fs';
import {signOut} from 'firebase/auth';
import {doc,updateDoc,serverTimestamp} from 'firebase/firestore';
if(process.env.GCLOUD_PROJECT!=='demo-salonbook-security'||!process.env.FIRESTORE_EMULATOR_HOST||!process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Isolated demo Auth/Firestore emulators required.');
const projectId='demo-salonbook-security';const databaseId=JSON.parse(readFileSync(new URL('../firebase-applet-config.json',import.meta.url))).firestoreDatabaseId;
const dir=mkdtempSync(fileURLToPath(new URL('../.email-registration-test-',import.meta.url)));after(()=>rmSync(dir,{recursive:true,force:true}));
const root=fileURLToPath(new URL('..',import.meta.url));const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');
await build({stdin:{contents:"export * from './src/services/emailAccountService';export {auth,db,closeTestApp} from './src/firebase';",resolveDir:root,loader:'ts'},outfile:dir+'/service.mjs',bundle:true,format:'esm',platform:'node',packages:'external',plugins:[{name:'demo-only',setup(b){b.onResolve({filter:/\/firebase$/},()=>({path:'firebase',namespace:'demo'}));b.onLoad({filter:/.*/,namespace:'demo'},()=>({contents:`import{initializeApp,deleteApp}from'firebase/app';import{getAuth,connectAuthEmulator}from'firebase/auth';import{getFirestore,connectFirestoreEmulator}from'firebase/firestore';const app=initializeApp({projectId:${JSON.stringify(projectId)},apiKey:'demo-fake-key'},'email-test');export const auth=getAuth(app);connectAuthEmulator(auth,${JSON.stringify('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST)},{disableWarnings:true});export const db=getFirestore(app,${JSON.stringify(databaseId)});connectFirestoreEmulator(db,${JSON.stringify(host)},${Number(port)});export async function waitForAuthPersistence(){}export async function closeTestApp(){await deleteApp(app);}`,loader:'ts',resolveDir:root}));}}]});
const service=await import(pathToFileURL(dir+'/service.mjs'));const admin=adminApp({projectId},'email-test-admin');const auth=adminAuth(admin);const store=adminFirestore(admin,databaseId);after(async()=>{await service.closeTestApp();await deleteAdminApp(admin);});
const input=()=>({displayName:'Test Account',email:'email-'+crypto.randomUUID()+'@example.com',phone:'+994501234567',password:'strong-password-123',salonName:'Test Salon',city:'Bakı',district:'Nəsimi',address:'Test street 10',categories:['barber'],businessPhone:'+994501234567',description:'Test salon description',serviceName:'Saç kəsimi',servicePrice:'30',serviceDuration:'45'});
test('email customer: verification required, real profile persisted, login and password reset work',async()=>{
 const data=input();const user=await service.createEmailAccount(data,false);assert.equal(user.emailVerified,false);await service.sendAccountVerification();await assert.rejects(service.completeEmailRegistration(data,false));assert.equal((await store.doc('users/'+user.uid).get()).exists,false);
 await auth.updateUser(user.uid,{emailVerified:true});await service.completeEmailRegistration(data,false);const profile=(await store.doc('users/'+user.uid).get()).data();assert.equal(profile.role,'customer');assert.equal(profile.phone,data.phone);assert.equal('password'in profile,false);
 await assert.rejects(updateDoc(doc(service.db,'users',user.uid),{role:'salon_owner',updatedAt:serverTimestamp()}));await assert.rejects(service.completeEmailRegistration(data,true));
 await signOut(service.auth);await service.loginWithEmail(data.email,data.password);assert.equal(service.auth.currentUser.uid,user.uid);await service.resetAccountPassword(data.email);
});
test('email owner: atomic owner/pending salon, retry safe, no public access or self approval',async()=>{
 await signOut(service.auth);const data=input();const user=await service.createEmailAccount(data,true);await auth.updateUser(user.uid,{emailVerified:true});await service.completeEmailRegistration(data,true);
 const profile=(await store.doc('users/'+user.uid).get()).data();const salon=(await store.doc('salons/'+user.uid).get()).data();assert.equal(profile.role,'salon_owner');assert.equal(salon.ownerUid,user.uid);assert.equal(salon.approvalStatus,'pending');assert.deepEqual(salon.categories,['barber']);assert.equal(salon.isOpenNow,false);assert.equal(salon.services[0].priceAzn,30);assert.equal(salon.services[0].name,data.serviceName);
 await service.completeEmailRegistration(data,true);assert.equal((await store.collection('salons').where('ownerUid','==',user.uid).get()).size,1);await assert.rejects(updateDoc(doc(service.db,'salons',user.uid),{approvalStatus:'approved',updatedAt:serverTimestamp()}));
});
