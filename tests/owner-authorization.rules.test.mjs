import {before,after,beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
const projectId='demo-salonbook-security';
if(process.env.GCLOUD_PROJECT!==projectId||!process.env.FIRESTORE_EMULATOR_HOST||!process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Demo emulators only; never run against a live project.');
const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
const timestamp=firebase.firestore.Timestamp.fromDate(new Date('2026-11-01T00:00:00Z'));
const serverTime=()=>firebase.firestore.FieldValue.serverTimestamp();
let env;
const db=(uid,verified=true,claims={})=>env.authenticatedContext(uid,{email_verified:verified,...claims}).firestore();
const profile=(uid,role='customer')=>({uid,role,displayName:uid,email:uid+'@example.test',phone:'',photoURL:'',createdAt:timestamp,updatedAt:timestamp});
const salon=(id,ownerUid,approvalStatus='approved')=>({id,slug:id,tenantId:'tenant-'+id,ownerUid,approvalStatus,salonType:'barber',name:'Test salon',category:'barber',categories:['barber'],categoryLabel:'Bərbərxana',unisex:true,tagline:'Test salon tagline',description:'Test salon description',city:'Bakı',district:'Nəsimi',address:'Test street 10',businessPhone:'+994501234567',rating:0,reviewCount:0,startingPriceAzn:30,isOpenNow:true,todayHours:'09:00–20:00',isFeatured:false,coverImageKey:'barberLounge',workingHours:[{dayLabel:'Bazar ertəsi',hours:'09:00–20:00',isClosed:false}],services:[{id:'cut',name:'Haircut',category:'Hair',description:'',durationMinutes:30,priceAzn:30}],staff:[],availableDates:[],availableTimeSlots:[],createdAt:timestamp,updatedAt:timestamp});
const booking=(id,salonId,salonOwnerId,customerUid,status='confirmed')=>({id,salonId,salonOwnerId,customerUid,status,customerName:'Private customer',customerPhone:'+994501111111',totalPriceAzn:30,serviceIds:['cut'],serviceNames:['Haircut'],appointmentDate:'2026-11-20',appointmentTime:'10:00',createdAt:timestamp,updatedAt:timestamp});
const lock=(id,salonId,salonOwnerId)=>({id,bookingId:'booking-a',salonId,salonOwnerId,staffId:'master',dateIso:'2026-11-20',bucketIndex:20,startMinutes:600,endMinutes:630,createdAt:timestamp});
const seed=fn=>env.withSecurityRulesDisabled(ctx=>fn(ctx.firestore()));
before(async()=>{const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');assert.ok(Buffer.byteLength(rules,'utf8')<256*1024);env=await initializeTestEnvironment({projectId,firestore:{host,port:Number(port),rules}});});
after(async()=>{await env?.cleanup();});
beforeEach(async()=>{await env.clearFirestore();await seed(async f=>{
 for(const [uid,role] of [['owner-a','salon_owner'],['owner-b','salon_owner'],['customer-a','customer'],['customer-b','customer'],['inactive-owner','customer'],['admin-user','customer']])await f.doc('users/'+uid).set(profile(uid,role));
 for(const [id,owner,status] of [['salon-a','owner-a','approved'],['salon-b','owner-b','approved'],['pending-a','owner-a','pending'],['inactive-salon','inactive-owner','approved']])await f.doc('salons/'+id).set(salon(id,owner,status));
 for(const data of [booking('booking-a','salon-a','owner-a','customer-a'),booking('completed-a','salon-a','owner-a','customer-b','completed'),booking('booking-b','salon-b','owner-b','customer-b'),booking('inactive-booking','inactive-salon','inactive-owner','customer-b')])await f.doc('bookings/'+data.id).set(data);
 await f.doc('admins/admin-user').set({active:true});await f.doc('bookingBackends/backend-user').set({enabled:true});
 await f.doc('salonSubscriptions/salon-a').set({ownerUid:'owner-a',paidUntilIso:'2026-12-01T00:00:00Z'});
 await f.doc('slotLocks/public-lock').set(lock('public-lock','salon-a','owner-a'));await f.doc('slotLocks/private-lock').set(lock('private-lock','pending-a','owner-a'));
 });});
test('public approved catalog and pending registration reads survive, but other pending salons stay private',async()=>{
 const anonymous=env.unauthenticatedContext().firestore();await assertSucceeds(anonymous.doc('salons/salon-a').get());await assertSucceeds(anonymous.collection('salons').where('approvalStatus','==','approved').get());await assertFails(anonymous.doc('salons/pending-a').get());await assertSucceeds(db('owner-a').doc('salons/pending-a').get());await assertFails(db('owner-b').doc('salons/pending-a').get());
});
test('stored owner role plus ownership authorizes service edits; other owners and UID-only customers cannot edit',async()=>{
 const patch={services:[{id:'cut',name:'Updated haircut',durationMinutes:45,priceAzn:40}],updatedAt:serverTime()};await assertSucceeds(db('owner-a').doc('salons/salon-a').update(patch));await assertFails(db('owner-b').doc('salons/salon-a').update(patch));await assertFails(db('customer-a').doc('salons/salon-a').update(patch));await assertFails(db('inactive-owner').doc('salons/inactive-salon').update(patch));await assertFails(db('owner-a',false).doc('salons/salon-a').update(patch));
 await assertFails(db('owner-a').doc('salons/salon-a').update({ownerUid:'owner-b',updatedAt:serverTime()}));await assertFails(db('owner-b').doc('salons/salon-a').update({ownerUid:'owner-b',updatedAt:serverTime()}));await assertFails(db('owner-a').doc('salons/salon-a').update({approvalStatus:'rejected',updatedAt:serverTime()}));
});
test('full owner scheduling/info payload stays within access-call and expression budgets',async()=>{
 const services=Array.from({length:20},(_,i)=>({id:'srv-'+i,name:'Service '+i,category:'Hair',description:'',durationMinutes:30,priceAzn:30,isActive:true}));const staff=Array.from({length:20},(_,i)=>({id:'staff-'+i,fullName:'Master '+i,role:'Barber',experienceYears:3,rating:5,isActive:true,weeklySchedule:Array.from({length:7},(_,day)=>({dayKey:['mon','tue','wed','thu','fri','sat','sun'][day],dayLabel:'Day '+day,isDayOff:false,startTime:'10:00',endTime:'19:00',hasBreak:false,breakStart:'13:00',breakEnd:'14:00'}))}));const patch={services,staff,workingHours:Array.from({length:7},(_,day)=>({dayLabel:'Day '+day,hours:'10:00–19:00',isClosed:false})),startingPriceAzn:30,todayHours:'10:00–19:00',cancellationNoticeHours:2,updatedAt:serverTime()};
 await assertSucceeds(db('owner-a').doc('salons/salon-a').update(patch));await assertSucceeds(db('owner-a').doc('salons/salon-a').update({name:'Owner salon edited',businessPhone:'+994505554433',updatedAt:serverTime()}));await assertFails(db('owner-b').doc('salons/salon-a').update(patch));
 await seed(f=>f.doc('salons/admin-owned').set(salon('admin-owned','admin-user')));await assertSucceeds(db('admin-user').doc('salons/admin-owned').update(patch));
});
test('owner appointment/client/finance reads require stored role and owner-scoped query',async()=>{
 const owner=db('owner-a');await assertSucceeds(owner.doc('bookings/booking-a').get());const own=await assertSucceeds(owner.collection('bookings').where('salonOwnerId','==','owner-a').get());assert.equal(own.size,2);assert.equal(own.docs.find(d=>d.id==='completed-a').data().totalPriceAzn,30);await seed(async f=>{const batch=f.batch();for(let i=0;i<50;i++)batch.set(f.doc('bookings/bulk-'+i),booking('bulk-'+i,'salon-a','owner-a','customer-a'));await batch.commit();});assert.equal((await assertSucceeds(owner.collection('bookings').where('salonOwnerId','==','owner-a').get())).size,52);
 await assertFails(owner.doc('bookings/booking-b').get());await assertFails(owner.collection('bookings').where('salonOwnerId','==','owner-b').get());await assertFails(owner.collection('bookings').get());await assertFails(db('inactive-owner').doc('bookings/inactive-booking').get());await assertFails(db('inactive-owner').collection('bookings').where('salonOwnerId','==','inactive-owner').get());
});
test('customers can read only their own appointments, even when another customer uses the same salon',async()=>{
 const customer=db('customer-a');await assertSucceeds(customer.doc('bookings/booking-a').get());const own=await assertSucceeds(customer.collection('bookings').where('customerUid','==','customer-a').get());assert.equal(own.size,1);await assertFails(customer.doc('bookings/completed-a').get());await assertFails(customer.doc('bookings/booking-b').get());await assertFails(customer.collection('bookings').where('customerUid','==','customer-b').get());await assertFails(customer.collection('bookings').get());
});
test('all direct appointment writes stay backend-only, including owner/admin status/price/contact changes',async()=>{
 for(const uid of ['owner-a','customer-a','admin-user']){const f=db(uid);await assertFails(f.doc('bookings/booking-a').update({status:'completed'}));await assertFails(f.doc('bookings/booking-a').update({customerPhone:'+994509999999'}));await assertFails(f.doc('bookings/booking-a').update({totalPriceAzn:1}));await assertFails(f.doc('bookings/booking-a').delete());await assertFails(f.doc('bookings/forged').set(booking('forged','salon-a',uid,uid)));}
});
test('self promotion, admin claims and user-document spoofing never grant owner privileges',async()=>{
 const user=db('customer-a');await assertFails(user.doc('users/customer-a').update({role:'salon_owner',updatedAt:serverTime()}));await assertFails(user.doc('users/customer-a').update({role:'admin',updatedAt:serverTime()}));await assertFails(user.doc('users/customer-a').delete());await assertFails(db('new-user').doc('users/new-user').set({...profile('new-user','salon_owner'),createdAt:serverTime(),updatedAt:serverTime()}));
 await assertSucceeds(db('new-user').doc('users/new-user').set({...profile('new-user'),createdAt:serverTime(),updatedAt:serverTime()}));await assertFails(db('new-user').doc('users/new-user').update({role:'salon_owner',updatedAt:serverTime()}));
 const forged=db('customer-a',true,{role:'salon_owner',admin:true});await assertFails(forged.doc('bookings/completed-a').get());await assertFails(forged.doc('admins/customer-a').set({active:true}));await assertFails(forged.doc('bookingBackends/customer-a').set({enabled:true}));
});
test('account profiles remain self-only: a salon owner cannot read or alter a client global account',async()=>{
 const customer=db('customer-a');await assertSucceeds(customer.doc('users/customer-a').get());await assertSucceeds(customer.doc('users/customer-a').update({displayName:'New name',phone:'+994501234567',updatedAt:serverTime()}));await assertFails(customer.doc('users/customer-b').get());await assertFails(customer.collection('users').get());await assertFails(db('owner-a').doc('users/customer-a').get());await assertFails(db('owner-a').doc('users/customer-a').update({phone:'+994509999999',updatedAt:serverTime()}));
});
test('owner role revocation takes effect with the same client auth session',async()=>{
 const owner=db('owner-a');await assertSucceeds(owner.doc('bookings/booking-a').get());await seed(f=>f.doc('users/owner-a').update({role:'customer'}));await assertFails(owner.doc('bookings/booking-a').get());await assertFails(owner.doc('salons/salon-a').update({name:'Unauthorized',updatedAt:serverTime()}));await assertFails(owner.doc('salonSubscriptions/salon-a').get());
});
test('missing/mismatched profiles and unverified email do not grant business access',async()=>{
 await seed(async f=>{await f.doc('users/owner-a').update({uid:'owner-b'});await f.doc('users/owner-b').delete();});await assertFails(db('owner-a').doc('bookings/booking-a').get());await assertFails(db('owner-b',true,{role:'salon_owner'}).doc('bookings/booking-b').get());await assertFails(db('owner-a',false).doc('bookings/booking-a').get());
});
test('photos require owner role and matching salon; approved catalog images stay public',async()=>{
 const data={src:'https://example.test/photo.webp',updatedAt:serverTime()};await assertSucceeds(db('owner-a').doc('salonMedia/salon-a/photos/cover').set(data));await assertFails(db('owner-b').doc('salonMedia/salon-a/photos/cover').set(data));await assertFails(db('inactive-owner').doc('salonMedia/inactive-salon/photos/cover').set(data));await assertSucceeds(env.unauthenticatedContext().firestore().doc('salonMedia/salon-a/photos/cover').get());
});
test('billing privacy and unknown customer/finance paths deny cross-tenant access and forgery',async()=>{
 await assertSucceeds(db('owner-a').doc('salonSubscriptions/salon-a').get());await assertFails(db('owner-b').doc('salonSubscriptions/salon-a').get());await assertFails(db('customer-a').doc('salonSubscriptions/salon-a').get());
 for(const path of ['customers/customer-a','finance/report','salons/salon-a/customers/customer-a','salons/salon-a/finance/month']){await assertFails(db('owner-a').doc(path).set({total:100,phone:'+994501111111'}));await assertFails(db('owner-b').doc(path).get());}
 await assertFails(db('owner-a').doc('salonSubscriptions/salon-a').update({paidUntilIso:'2099-01-01'}));
});
test('public occupancy get reads preserve availability without private fields; collection scans and private locks stay restricted',async()=>{
 const customer=db('customer-a');await assertSucceeds(customer.doc('slotLocks/public-lock').get());await assertSucceeds(customer.doc('slotLocks/absent-lock').get());await assertFails(customer.doc('slotLocks/private-lock').get());await assertSucceeds(db('owner-a').doc('slotLocks/private-lock').get());await assertFails(db('owner-b').doc('slotLocks/private-lock').get());await assertFails(customer.collection('slotLocks').get());
 await seed(f=>f.doc('slotLocks/public-lock').update({customerPhone:'+994509999999'}));await assertFails(customer.doc('slotLocks/public-lock').get());await assertFails(db('owner-b').doc('slotLocks/public-lock').get());
});
test('active admin and provisioned backend are explicit exceptions; authorization registries remain immutable',async()=>{
 await assertSucceeds(db('admin-user').doc('bookings/booking-b').get());const backend=db('backend-user',false);await assertSucceeds(backend.doc('users/owner-a').get());await assertSucceeds(backend.doc('bookings/server-only').set(booking('server-only','salon-a','owner-a','customer-a')));
 for(const uid of ['owner-a','admin-user','backend-user']){await assertFails(db(uid).doc('admins/'+uid).set({active:true}));await assertFails(db(uid).doc('bookingBackends/'+uid).set({enabled:true}));}
 await assertFails(backend.doc('users/owner-a').update({role:'customer',updatedAt:serverTime()}));await seed(f=>f.doc('bookingBackends/backend-user').update({enabled:false}));await assertFails(backend.doc('bookings/booking-a').get());
});

test('only provisioned backend grants owner role; no admin escalation or unrelated edits',async()=>{
 const backend=db('backend-user',false);
 await assertFails(db('admin-user').doc('users/customer-a').update({role:'salon_owner',updatedAt:serverTime()}));
 await assertFails(backend.doc('users/customer-a').update({role:'admin',updatedAt:serverTime()}));
 await assertFails(backend.doc('users/customer-a').update({role:'salon_owner',phone:'forged',updatedAt:serverTime()}));
 await assertSucceeds(backend.doc('users/customer-a').update({role:'salon_owner',updatedAt:serverTime()}));
 await assertFails(backend.doc('users/customer-a').update({role:'customer',updatedAt:serverTime()}));
});

test('verified new owner must atomically create its own pending salon; publication remains admin-only',async()=>{
 const uid='signup-owner';const owner=db(uid);const batch=owner.batch();const salonRef=owner.doc('salons/'+uid);batch.set(salonRef,{...salon(uid,uid),approvalStatus:'pending',createdAt:serverTime(),updatedAt:serverTime()});batch.set(owner.doc('users/'+uid),{...profile(uid,'salon_owner'),createdAt:serverTime(),updatedAt:serverTime()});await assertSucceeds(batch.commit());
 await assertSucceeds(salonRef.get());await assertFails(db('customer-a').doc('salons/'+uid).get());await assertFails(salonRef.update({approvalStatus:'approved',updatedAt:serverTime()}));await assertFails(owner.doc('users/'+uid).update({role:'admin',updatedAt:serverTime()}));
});
test('owner signup rejects unverified email, absent salon, wrong owner and pre-approved salon',async()=>{
 for(const variant of ['unverified','foreign','approved']){const uid='signup-'+variant;const account=db(uid,variant!=='unverified');const batch=account.batch();batch.set(account.doc('users/'+uid),{...profile(uid,'salon_owner'),createdAt:serverTime(),updatedAt:serverTime()});batch.set(account.doc('salons/'+uid),{...salon(uid,variant==='foreign'?'owner-a':uid),approvalStatus:variant==='approved'?'approved':'pending',createdAt:serverTime(),updatedAt:serverTime()});await assertFails(batch.commit());}
 await assertFails(db('signup-alone').doc('users/signup-alone').set({...profile('signup-alone','salon_owner'),createdAt:serverTime(),updatedAt:serverTime()}));
});

test('private avatars sync only for their owner and enforce bounded image data',async()=>{
 const path='users/customer-a/privateMedia/avatar',payload={src:'data:image/webp;base64,UklGRg==',updatedAt:serverTime()};
 await assertSucceeds(db('customer-a').doc(path).set(payload));
 assert.equal((await assertSucceeds(db('customer-a').doc(path).get())).data().src,payload.src);
 await assertFails(db('customer-b').doc(path).get());await assertFails(db('owner-a').doc(path).get());await assertFails(env.unauthenticatedContext().firestore().doc(path).get());
 await assertFails(db('customer-b').doc(path).set(payload));await assertFails(db('customer-a',false).doc(path).set(payload));
 await assertFails(db('customer-a').doc(path).set({...payload,role:'admin'}));
 await assertFails(db('customer-a').doc(path).set({...payload,src:'https://external.test/image.svg'}));
 await assertFails(db('customer-a').doc(path).set({...payload,src:'data:image/webp;base64,'+'A'.repeat(100001)}));
 await assertFails(db('customer-a').doc('users/customer-a/privateMedia/other').set(payload));
 await assertFails(db('customer-a').collection('users/customer-a/privateMedia').get());
 await assertSucceeds(db('customer-a').doc(path).set({src:'',updatedAt:serverTime()}));
 assert.equal((await db('customer-a').doc(path).get()).data().src,'');
});
