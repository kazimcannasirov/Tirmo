import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const require = createRequire(new URL('../package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const projectId = 'demo-salonbook-security';
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.GCLOUD_PROJECT !== projectId) throw new Error('Only isolated demo emulators are allowed.');
const authOrigin = 'http://' + process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreOrigin = new URL('http://' + process.env.FIRESTORE_EMULATOR_HOST);
const databaseId = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url))).firestoreDatabaseId;
initializeApp({ projectId });
const db = getFirestore(databaseId);
const auth = getAuth();
const users = {};
let apiProcess; let apiPort;
const {spawn} = await import('node:child_process');
let apiOutput='';
let firestoreProxy;let proxyPort;let blockedTransactionCalls=0;
const http=await import('node:http');
after(async()=>{if(firestoreProxy){firestoreProxy.closeAllConnections();await new Promise(r=>firestoreProxy.close(r));}});
after(async()=>{if(apiProcess&&!apiProcess.killed){apiProcess.kill();await new Promise(r=>apiProcess.once('exit',r));}});
const dayLabels = ['Bazar ertəsi','Çərşənbə axşamı','Çərşənbə','Cümə axşamı','Cümə','Şənbə','Bazar'];
const dayKeys = ['mon','tue','wed','thu','fri','sat','sun'];
const date = new Date(Date.now() + 7 * 86400000).toISOString().slice(0,10);
const date2 = new Date(Date.now() + 8 * 86400000).toISOString().slice(0,10);
function salon(id, ownerUid) {
 return { id, slug:id, tenantId:'tenant-'+id, ownerUid, approvalStatus:'approved', salonType:'barber', name:'Test salon',category:'barber',categoryLabel:'Bərbərxana',tagline:'Test salon tagline',description:'Test salon description',city:'Bakı',district:'Nəsimi',address:'Test address 14',businessPhone:'+994505554433',rating:5,reviewCount:0,startingPriceAzn:50,isOpenNow:true,todayHours:'09:00 – 20:00',isFeatured:false,coverImageKey:'barberLounge',highlights:[],availableDates:[],availableTimeSlots:[],
 services:[{id:'srv',name:'Saç kəsimi',category:'Saç',description:'',durationMinutes:60,priceAzn:50,isActive:true},{id:'long',name:'Uzun xidmət',category:'Saç',description:'',durationMinutes:240,priceAzn:200,isActive:true},{id:'inactive',name:'Bağlı xidmət',durationMinutes:30,priceAzn:25,isActive:false}],
 workingHours:dayLabels.map(dayLabel=>({dayLabel,hours:'09:00 – 20:00',isClosed:false})),
 staff:[{id:'staff',fullName:'Test Usta',role:'Bərbər',experienceYears:5,rating:5,isActive:true,weeklySchedule:dayKeys.map((dayKey,i)=>({dayKey,dayLabel:dayLabels[i],isDayOff:false,startTime:'09:00',endTime:'20:00',hasBreak:true,breakStart:'13:00',breakEnd:'14:00'}))},{id:'off',fullName:'Deaktiv Usta',isActive:false}],createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp() };
}
async function seedSalon(id, data) {
 await db.doc('salons/'+id).set(data);
 const ref=db.doc('salonSubscriptions/'+id);if(!(await ref.get()).exists)await ref.set({salonId:id,ownerUid:data.ownerUid,trialStartedAtIso:new Date().toISOString(),trialEndsAtIso:new Date(Date.now()+14*86400000).toISOString(),paidUntilIso:null});
}
async function login(name, verified=true, seedProfile=true) {
 const email = `${name}-${randomUUID()}@example.com`;
 const u = await auth.createUser({email,password:'test-password-123',emailVerified:verified});
 if(seedProfile)await db.doc('users/'+u.uid).set({uid:u.uid,displayName:name,email,phone:'',photoURL:'',role:name==='owner'?'salon_owner':'customer',createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
 const r = await fetch(authOrigin + '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-key',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:'test-password-123',returnSecureToken:true})});
 const data = await r.json(); assert.ok(data.idToken,JSON.stringify(data));
 return {uid:u.uid,email,token:data.idToken};
}
async function call(name, data, user=users.customer) {
 const r = await fetch(`http://127.0.0.1:${apiPort}/api/booking/${name === 'createBooking' ? 'create' : name === 'rescheduleBooking' ? 'reschedule' : name === 'rescheduleOptions' ? 'reschedule-options' : name === 'createManualBooking' ? 'manual-create' : name === 'manualBookingOptions' ? 'manual-options' : ['salon-approval','salon-access','salon-trial','payment-create','payment-check','salon-review','customer-rating'].includes(name) ? name : 'status'}`,{method:'POST',headers:{'content-type':'application/json',...(user ? {authorization:`Bearer ${user.token}`} : {})},body:JSON.stringify({data})});
 const body = await r.json();
 return {status:r.status, ...body};
}
function input(extra={}) {return {requestId:randomUUID(),salonId:'salon',customerName:'Test Müştəri',customerPhone:'+994505554433',staffId:'staff',serviceIds:['srv'],appointmentDate:date,appointmentTime:'10:00',note:'',...extra};}
async function success(data, user) {const r=await call('createBooking',data,user); assert.equal(r.status,200,JSON.stringify(r));return r.result;}
async function denied(data,user) {const r=await call('createBooking',data,user);assert.ok(r.error,JSON.stringify(r));return r;}
async function direct(path, method, fields, user=users.customer) {
 const r=await fetch(`${firestoreOrigin.origin}/v1/projects/${projectId}/databases/${databaseId}/documents/${path}`,{method,headers:{'content-type':'application/json',authorization:`Bearer ${user.token}`},...(fields?{body:JSON.stringify({fields})}:{})});
 return {status:r.status,body:await r.text()};
}
before(async()=>{
 for (const n of ['owner','customer','other']) users[n]=await login(n);
 users.unverified=await login('unverified',false);
 await seedSalon('salon',salon('salon',users.owner.uid));
 users.backend=await login('backend',false);
 await db.doc('bookingBackends/'+users.backend.uid).set({enabled:true});
 // Test credentials are generated solely in the Auth Emulator.
 const backendUser=await auth.getUser(users.backend.uid);
 // Production Starter Tier rejected these endpoints despite allowing reads.
 // All API Firestore traffic goes through a proxy that reproduces that restriction.
 firestoreProxy=http.createServer((req,res)=>{
  if(req.url.includes(':beginTransaction')||req.url.includes(':rollback')){
   blockedTransactionCalls++;res.writeHead(403,{'content-type':'application/json'});res.end(JSON.stringify({error:{status:'PERMISSION_DENIED',message:'IAM-only endpoint blocked by test proxy'}}));return;
  }
  const remote=http.request({hostname:firestoreOrigin.hostname,port:Number(firestoreOrigin.port),path:req.url,method:req.method,headers:{...req.headers,host:firestoreOrigin.host}},up=>{res.writeHead(up.statusCode,up.headers);up.pipe(res);});
  remote.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});req.pipe(remote);
 });
 await new Promise(r=>firestoreProxy.listen(0,'127.0.0.1',r));proxyPort=firestoreProxy.address().port;

 apiProcess=spawn(process.execPath,['--import','tsx','tests/start-free-api.ts'],{env:{...process.env,NODE_ENV:'test',SALONBOOK_USE_EMULATORS:'true',FIRESTORE_EMULATOR_HOST:'127.0.0.1:'+proxyPort,BOOKING_BACKEND_EMAIL:backendUser.email,BOOKING_BACKEND_PASSWORD:'test-password-123',BOOKING_BACKEND_UID:users.backend.uid},stdio:['ignore','pipe','pipe']});
 apiProcess.stdout.on('data',b=>{apiOutput+=b.toString();});apiProcess.stderr.on('data',b=>{apiOutput+=b.toString();});
 for(let i=0;i<200;i++){const m=apiOutput.match(/TEST_API_PORT=(\d+)/);if(m){apiPort=Number(m[1]);break;}if(apiProcess.exitCode!==null)throw Error(apiOutput);await new Promise(r=>setTimeout(r,50));}
 assert.ok(apiPort,apiOutput);

});
test('a new profile email must match the verified Firebase identity',async()=>{
 const user=await login('new-customer',true,false);
 const root=`projects/${projectId}/databases/${databaseId}/documents`;
 async function createProfile(email){
  const fields={uid:{stringValue:user.uid},displayName:{stringValue:'New Customer'},email:{stringValue:email},photoURL:{stringValue:''},role:{stringValue:'customer'}};
  const response=await fetch(`${firestoreOrigin.origin}/v1/${root}:commit`,{
   method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${user.token}`},
   body:JSON.stringify({writes:[{update:{name:`${root}/users/${user.uid}`,fields},currentDocument:{exists:false},updateTransforms:['createdAt','updatedAt'].map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))}]})
  });
  return response.status;
 }
 assert.equal(await createProfile('different@example.com'),403);
 assert.equal(await createProfile(user.email),200);
});
test('authentication and payload tampering are rejected',async()=>{
 await denied(input(),null);await denied(input(),users.unverified);
 for(const patch of [{totalPriceAzn:1},{totalDurationMinutes:30},{customerUid:users.other.uid},{serviceIds:['inactive']},{serviceIds:['srv','missing']},{serviceIds:['srv','srv']},{staffId:'off'},{staffId:'missing'},{appointmentTime:'08:00'},{appointmentTime:'12:30'},{appointmentTime:'19:30'},{appointmentTime:'10:15'},{appointmentDate:'2026-02-30'},{appointmentDate:'2020-01-01'}]) await denied(input(patch));
 assert.equal((await db.collection('bookings').get()).size,0);
});
test('parallel calls allow one booking; price is authoritative; request retries are idempotent',async()=>{
 const a=input(); const results=await Promise.all(Array.from({length:5},()=>call('createBooking',input())));
 assert.equal(results.filter(r=>r.status===200).length,1,JSON.stringify(results));
 const b=results.find(r=>r.result)?.result;assert.equal(b.totalPriceAzn,50);assert.equal(b.totalDurationMinutes,60);
 assert.equal((await db.collection('slotLocks').get()).size,2);
 await denied(input({appointmentTime:'10:30'}));
 const req=input({appointmentTime:'11:00'});const first=await success(req);const second=await success(req);assert.equal(first.id,second.id);
 await denied({...req,note:'changed'});
 assert.equal((await direct(`bookings/${b.id}`,'GET')).status,200);
 assert.equal((await direct(`bookings/${b.id}`,'GET',null,users.other)).status,403);
 for (const [path,method,fields] of [[`bookings/forged`,'PATCH',{totalPriceAzn:{integerValue:'1'}}],[`bookings/${b.id}`,'PATCH',{status:{stringValue:'cancelled'}}],[`bookings/${b.id}`,'DELETE'],['slotLocks/forged','PATCH',{bookingId:{stringValue:'fake'}}]]) assert.equal((await direct(path,method,fields)).status,403);
 const lock=(await db.collection('slotLocks').where('bookingId','==',b.id).get()).docs[0];assert.equal((await direct(`slotLocks/${lock.id}`,'DELETE')).status,403);
 const stolen=await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'},users.other);assert.equal(stolen.status,403);
 const selfConfirm=await call('updateBookingStatus',{bookingId:b.id,status:'confirmed'});assert.equal(selfConfirm.status,403);
 assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'})).status,200);
 assert.equal((await db.collection('slotLocks').where('bookingId','==',b.id).get()).size,0);
 await success(input());
 assert.equal((await call('updateBookingStatus',{bookingId:first.id,status:'confirmed'},users.owner)).status,200);
 assert.equal((await call('updateBookingStatus',{bookingId:first.id,status:'completed'},users.owner)).status,200);
 assert.equal((await call('updateBookingStatus',{bookingId:first.id,status:'confirmed'},users.owner)).status,400);
});
test('legacy appointments without locks block overlaps and can be cancelled',async()=>{
 await db.doc('bookings/legacy').set({id:'legacy',salonId:'salon',salonOwnerId:users.owner.uid,customerUid:users.customer.uid,staffId:'staff',appointmentDate:date2,appointmentTime:'10:00',totalDurationMinutes:60,status:'confirmed'});
 await denied(input({appointmentDate:date2,appointmentTime:'10:30'}));
 assert.equal((await call('updateBookingStatus',{bookingId:'legacy',status:'cancelled'})).status,200);
 await success(input({appointmentDate:date2,appointmentTime:'10:30'}));
 await db.doc('bookings/ambiguous-legacy').set({id:'ambiguous-legacy',salonId:'salon',staffId:'any',appointmentDate:date2,appointmentTime:'18:00',totalDurationMinutes:60,status:'confirmed'});
 const ambiguous=await denied(input({appointmentDate:date2,appointmentTime:'18:00'}));assert.equal(ambiguous.status,400);
 await db.doc('bookings/ambiguous-legacy').delete();
});
test('240-minute booking creates eight locks; atomic cancellation frees all eight',async()=>{
 const b=await success(input({appointmentTime:'14:00',serviceIds:['long']}));
 assert.equal((await db.collection('slotLocks').where('bookingId','==',b.id).get()).size,8);
 assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'},users.owner)).status,200);
 assert.equal((await db.collection('slotLocks').where('bookingId','==',b.id).get()).size,0);
});
test('owner can edit embedded arrays, while another customer cannot',async()=>{
 const s=await db.doc('salons/salon').get(); const { initializeApp:clientApp }=await import('firebase/app');
 const {getAuth:clientAuth,connectAuthEmulator,signInWithCustomToken}=await import('firebase/auth');
 const {getFirestore:clientDb,connectFirestoreEmulator,doc,setDoc,updateDoc,serverTimestamp}=await import('firebase/firestore');
 const app=clientApp({apiKey:'fake-key',projectId},'regression');
 const a=clientAuth(app);connectAuthEmulator(a,authOrigin,{disableWarnings:true});
 const f=clientDb(app,databaseId);connectFirestoreEmulator(f,firestoreOrigin.hostname,Number(firestoreOrigin.port));
 await signInWithCustomToken(a,await auth.createCustomToken(users.owner.uid));
 const services=s.data().services.map(v=>v.id==='srv'?{...v,priceAzn:55}:v);
 const staff=s.data().staff.map(v=>v.id==='staff'?{...v,fullName:'Yeni Usta Adı'}:v);
 const hours=s.data().workingHours.map(v=>({...v,hours:'09:00 – 19:00'}));
 await updateDoc(doc(f,'salons/salon'),{services,staff,workingHours:hours,updatedAt:serverTimestamp()});
 assert.equal((await db.doc('salons/salon').get()).data().services[0].priceAzn,55);
 for (const [requestedPlan, limit] of [['lite',3],['pro',20]]) {
  const id='staff-limit-'+requestedPlan;
  await db.doc('salons/'+id).set({...s.data(),id,requestedPlan});
  const members=Array.from({length:limit+1},(_,index)=>({...staff[0],id:'staff-'+index}));
  const ref=doc(f,'salons/'+id);
  await updateDoc(ref,{staff:members.slice(0,limit),updatedAt:serverTimestamp()});
  await assert.rejects(updateDoc(ref,{staff:members,updatedAt:serverTimestamp()}),{code:'permission-denied'});
 }
 const registration={...salon('new-salon',users.owner.uid),approvalStatus:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
 await setDoc(doc(f,'salons/new-salon'),registration);
 assert.equal((await db.doc('salons/new-salon').get()).data().approvalStatus,'pending');
 await assert.rejects(updateDoc(doc(f,'salons/new-salon'),{approvalStatus:'approved',updatedAt:serverTimestamp()}));
 users.admin=await login('admin');await db.doc('admins/'+users.admin.uid).set({active:true});
 await signInWithCustomToken(a,await auth.createCustomToken(users.admin.uid));
 await updateDoc(doc(f,'salons/new-salon'),{approvalStatus:'approved',updatedAt:serverTimestamp()});
 assert.equal((await db.doc('salons/new-salon').get()).data().approvalStatus,'approved');
 await signInWithCustomToken(a,await auth.createCustomToken(users.other.uid));
 await assert.rejects(updateDoc(doc(f,'salons/salon'),{services:[],updatedAt:serverTimestamp()}));
 await (await import('firebase/app')).deleteApp(app);
});

test('backend credentials and authorization are server-only; clients cannot grant themselves access',async()=>{
 for(const who of [users.customer,users.owner,users.admin,users.backend]) {
  assert.equal((await direct('bookingBackends/'+who.uid,'PATCH',{enabled:{booleanValue:true}},who)).status,403);
 }
 const hidden=await direct('bookingBackends/'+users.backend.uid,'GET');assert.equal(hidden.status,403);
 const u=await call('createBooking',input({appointmentTime:'18:00'}),users.backend);assert.equal(u.status,403);
 const health=await fetch(`http://127.0.0.1:${apiPort}/api/health`);const body=await health.json();assert.equal(body.bookingConfigured,true);assert.ok(!JSON.stringify(body).includes(users.backend.uid));
 const wrongMethod=await fetch(`http://127.0.0.1:${apiPort}/api/booking/create`);assert.equal(wrongMethod.status,405);
 const large=await fetch(`http://127.0.0.1:${apiPort}/api/booking/create`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({data:{note:'x'.repeat(20000)}})});assert.equal(large.status,413);
 const forged=users.customer.token.split('.');const claims=JSON.parse(Buffer.from(forged[1],'base64url'));claims.aud='another-project';forged[1]=Buffer.from(JSON.stringify(claims)).toString('base64url');
 assert.ok((await call('createBooking',input(),{token:forged.join('.')})).error);
 // A disabled marker prevents new database writes without changing salon data.
 await db.doc('bookingBackends/'+users.backend.uid).update({enabled:false});
 const off=await call('createBooking',input({appointmentTime:'18:00'}));assert.equal(off.status,503);
 await db.doc('bookingBackends/'+users.backend.uid).update({enabled:true});
 assert.ok(!apiOutput.includes(users.backend.token),'Backend must never log credentials');
 assert.equal(blockedTransactionCalls,0,'Backend must work while IAM transaction endpoints are blocked');
 assert.ok((await db.collection('bookingDays').get()).size>0);
 assert.equal((await direct('bookingDays/forged','PATCH',{salonId:{stringValue:'salon'}})).status,403);
 const guard=(await db.collection('bookingDays').get()).docs[0];
 assert.equal((await direct('bookingDays/'+guard.id,'GET')).status,403);
});

test('day guard retries a query when a concurrent legacy-shaped booking appears',async()=>{
 const backendUser=await auth.getUser(users.backend.uid);
 const p=spawn(process.execPath,['--import','tsx','tests/day-guard-probe.ts'],{env:{...process.env,NODE_ENV:'test',SALONBOOK_USE_EMULATORS:'true',FIRESTORE_EMULATOR_HOST:'127.0.0.1:'+proxyPort,BOOKING_BACKEND_EMAIL:backendUser.email,BOOKING_BACKEND_PASSWORD:'test-password-123',BOOKING_BACKEND_UID:users.backend.uid},stdio:['ignore','pipe','pipe']});
 let output='';p.stdout.on('data',b=>output+=b);p.stderr.on('data',b=>output+=b);
 const status=await new Promise(r=>p.on('exit',r));assert.equal(status,0,output);assert.ok(output.includes('PASS: concurrent legacy insertion'),output);assert.equal(blockedTransactionCalls,0);
 const before={bookings:(await db.collection('bookings').get()).size,guards:(await db.collection('bookingDays').get()).size,locks:(await db.collection('slotLocks').get()).size};
 const probe=spawn(process.execPath,['--import','tsx','scripts/checkBackend.ts'],{env:{...process.env,NODE_ENV:'test',SALONBOOK_USE_EMULATORS:'true',FIRESTORE_EMULATOR_HOST:'127.0.0.1:'+proxyPort,BOOKING_BACKEND_EMAIL:backendUser.email,BOOKING_BACKEND_PASSWORD:'test-password-123',BOOKING_BACKEND_UID:users.backend.uid},stdio:['ignore','pipe','pipe']});
 let checkOutput='';probe.stdout.on('data',b=>checkOutput+=b);probe.stderr.on('data',b=>checkOutput+=b);
 const checked=await new Promise(r=>probe.on('exit',r));assert.equal(checked,0,checkOutput);assert.ok(checkOutput.includes('OK:'),checkOutput);
 assert.deepEqual({bookings:(await db.collection('bookings').get()).size,guards:(await db.collection('bookingDays').get()).size,locks:(await db.collection('slotLocks').get()).size},before,'Readiness probe must not create or change records');
 assert.equal(blockedTransactionCalls,0);

});

test('reschedule: authorization, live schedules, strict payload and privacy; failed change preserves booking',async()=>{
 const id='move-auth';await seedSalon(id,salon(id,users.owner.uid));
 const b=await success(input({salonId:id}));
 const move={bookingId:b.id,appointmentDate:date2,appointmentTime:'11:00',expectedVersion:0};
 const before=(await db.doc('bookings/'+b.id).get()).data();
 const locksBefore=(await db.collection('slotLocks').where('bookingId','==',b.id).get()).docs.map(d=>d.id).sort();
 assert.equal((await call('rescheduleBooking',move,users.other)).status,403);
 assert.equal((await call('rescheduleOptions',{bookingId:b.id,appointmentDate:date2},users.other)).status,403);
 assert.equal((await call('rescheduleBooking',move,null)).status,401);
 for(const patch of [{totalPriceAzn:1},{staffId:'off'},{serviceIds:['long']},{customerUid:users.other.uid},{expectedVersion:-1},{appointmentDate:'2028-02-30'},{appointmentDate:'2020-01-01'},{appointmentTime:'10:15'},{appointmentTime:'13:00'},{appointmentTime:'08:00'}]) assert.notEqual((await call('rescheduleBooking',{...move,...patch})).status,200,JSON.stringify(patch));
 assert.deepEqual((await db.doc('bookings/'+b.id).get()).data(),before);
 assert.deepEqual((await db.collection('slotLocks').where('bookingId','==',b.id).get()).docs.map(d=>d.id).sort(),locksBefore);
 const opts=await call('rescheduleOptions',{bookingId:b.id,appointmentDate:date});assert.equal(opts.status,200,JSON.stringify(opts));
 assert.ok(opts.result.slots.includes('10:00'));assert.ok(!opts.result.slots.includes('13:00'));
 assert.deepEqual(Object.keys(opts.result).sort(),['slots','version']);
});

test('reschedule: atomic move across days, original price/creation/customer preserved, retries and stale changes',async()=>{
 const id='move-days';await seedSalon(id,salon(id,users.owner.uid));
 const b=await success(input({salonId:id}));
 await call('updateBookingStatus',{bookingId:b.id,status:'confirmed'},users.owner);
 const original=(await db.doc('bookings/'+b.id).get()).data();
 const s=salon(id,users.owner.uid);s.services[0].priceAzn=75;await seedSalon(id,s);
 const move={bookingId:b.id,appointmentDate:date2,appointmentTime:'11:00',expectedVersion:0};
 assert.equal((await call('rescheduleBooking',move)).status,200);
 const updated=(await db.doc('bookings/'+b.id).get()).data();
 assert.equal(updated.appointmentDate,date2);assert.equal(updated.totalPriceAzn,50);assert.equal(updated.totalDurationMinutes,60);assert.equal(updated.customerUid,original.customerUid);assert.equal(updated.requestFingerprint,original.requestFingerprint);assert.ok(updated.createdAt.isEqual(original.createdAt));assert.equal(updated.status,'pending');assert.equal(updated.rescheduleVersion,1);
 const locks=(await db.collection('slotLocks').where('bookingId','==',b.id).get()).docs.map(d=>d.data());assert.equal(locks.length,2);assert.ok(locks.every(l=>l.dateIso===date2));
 assert.equal((await call('rescheduleBooking',move)).status,200);assert.equal((await db.doc('bookings/'+b.id).get()).data().rescheduleVersion,1);
 assert.equal((await call('rescheduleBooking',{...move,appointmentTime:'15:00'})).status,409);
 await success(input({salonId:id})); // old time is reusable
 await call('updateBookingStatus',{bookingId:b.id,status:'confirmed'},users.owner);
 assert.equal((await call('rescheduleBooking',{...move,appointmentTime:'11:30',expectedVersion:1},users.owner)).status,200);
 assert.equal((await db.doc('bookings/'+b.id).get()).data().status,'confirmed');
 assert.equal((await db.collection('slotLocks').where('bookingId','==',b.id).get()).size,2); // overlapping own lock reused
 s.services[0].durationMinutes=90;await seedSalon(id,s);
 assert.notEqual((await call('rescheduleBooking',{...move,appointmentTime:'15:00',expectedVersion:2})).status,200);
});

test('reschedule: parallel moves and create compete for one target; legacy bookings block and cancellation frees moved locks',async()=>{
 const id='move-race';await seedSalon(id,salon(id,users.owner.uid));
 const a=await success(input({salonId:id,appointmentTime:'10:00'}));
 const b=await success(input({salonId:id,appointmentTime:'11:00'}));
 const results=await Promise.all([
  call('rescheduleBooking',{bookingId:a.id,appointmentDate:date2,appointmentTime:'15:00',expectedVersion:0}),
  call('rescheduleBooking',{bookingId:b.id,appointmentDate:date2,appointmentTime:'15:00',expectedVersion:0}),
  call('createBooking',input({salonId:id,appointmentDate:date2,appointmentTime:'15:00'})),
 ]);
 assert.equal(results.filter(r=>r.status===200).length,1,JSON.stringify(results));
 const winner=results.find(r=>r.status===200).result;
 for(const old of [a,b]) if(old.id!==winner.id) assert.equal((await db.doc('bookings/'+old.id).get()).data().appointmentDate,date);
 await db.doc('bookings/legacy-move').set({salonId:id,salonOwnerId:users.owner.uid,customerUid:users.customer.uid,staffId:'staff',appointmentDate:date2,appointmentTime:'17:00',totalDurationMinutes:60,status:'confirmed'});
 const loser=[a,b].find(old=>old.id!==winner.id);
 assert.equal((await call('rescheduleBooking',{bookingId:loser.id,appointmentDate:date2,appointmentTime:'17:00',expectedVersion:0})).status,409);
 assert.equal((await call('updateBookingStatus',{bookingId:winner.id,status:'cancelled'})).status,200);
 assert.equal((await db.collection('slotLocks').where('bookingId','==',winner.id).get()).size,0);
 assert.equal((await call('rescheduleBooking',{bookingId:winner.id,appointmentDate:date2,appointmentTime:'18:00',expectedVersion:1})).status,400);
});

test('reschedule: completed and past appointments cannot move; concurrent edits of one booking do not overwrite',async()=>{
 const id='move-final';await seedSalon(id,salon(id,users.owner.uid));
 const b=await success(input({salonId:id}));
 const moves=await Promise.all(['11:00','15:00'].map(time=>call('rescheduleBooking',{bookingId:b.id,appointmentDate:date2,appointmentTime:time,expectedVersion:0})));
 assert.equal(moves.filter(r=>r.status===200).length,1,JSON.stringify(moves));
 assert.equal((await db.collection('slotLocks').where('bookingId','==',b.id).get()).size,2);
 await call('updateBookingStatus',{bookingId:b.id,status:'confirmed'},users.owner);await call('updateBookingStatus',{bookingId:b.id,status:'completed'},users.owner);
 assert.notEqual((await call('rescheduleBooking',{bookingId:b.id,appointmentDate:date2,appointmentTime:'18:00',expectedVersion:1})).status,200);
 const past=await success(input({salonId:id,appointmentTime:'11:00'}));await db.doc('bookings/'+past.id).update({appointmentDate:'2020-01-01'});
 assert.notEqual((await call('rescheduleBooking',{bookingId:past.id,appointmentDate:date2,appointmentTime:'18:00',expectedVersion:0})).status,200);
});

test('dated staff time off: owner saves embedded restrictions; create and reschedule enforce them; existing appointments survive',async()=>{
 const id='dated-time-off';const s=salon(id,users.owner.uid);await seedSalon(id,s);
 const b=await success(input({salonId:id}));const original=(await db.doc('bookings/'+b.id).get()).data();
 const {initializeApp:clientApp,deleteApp}=await import('firebase/app');
 const {getAuth:clientAuth,connectAuthEmulator,signInWithCustomToken}=await import('firebase/auth');
 const {getFirestore:clientDb,connectFirestoreEmulator,doc,updateDoc,serverTimestamp}=await import('firebase/firestore');
 const app=clientApp({apiKey:'fake-key',projectId},'timeoff-owner');
 try {
 const a=clientAuth(app);connectAuthEmulator(a,authOrigin,{disableWarnings:true});const f=clientDb(app,databaseId);connectFirestoreEmulator(f,firestoreOrigin.hostname,Number(firestoreOrigin.port));
 await signInWithCustomToken(a,await auth.createCustomToken(users.owner.uid));
 s.staff[0].timeOff=[{id:'part',date,allDay:false,startTime:'16:00',endTime:'17:00'},{id:'day',date:date2,allDay:true,startTime:'00:00',endTime:'23:59'},{id:'existing',date,allDay:false,startTime:'10:00',endTime:'11:00'}];
 await updateDoc(doc(f,'salons/'+id),{staff:s.staff,updatedAt:serverTimestamp()});
 assert.deepEqual((await db.doc('bookings/'+b.id).get()).data(),original);
 assert.equal((await db.collection('slotLocks').where('bookingId','==',b.id).get()).size,2);
 for (const patch of [{appointmentTime:'16:00'},{appointmentTime:'15:30'},{appointmentTime:'16:30'},{appointmentDate:date2},{appointmentTime:'16:00',staffId:null}]) assert.notEqual((await call('createBooking',input({salonId:id,...patch}))).status,200);
 assert.equal((await call('rescheduleBooking',{bookingId:b.id,appointmentDate:date,appointmentTime:'16:00',expectedVersion:0})).status,400);
 assert.deepEqual((await db.doc('bookings/'+b.id).get()).data(),original);
 const opts=await call('rescheduleOptions',{bookingId:b.id,appointmentDate:date});assert.equal(opts.status,200,JSON.stringify(opts));assert.ok(!opts.result.slots.includes('16:00'));assert.ok(opts.result.slots.includes('15:00'));assert.ok(!opts.result.slots.includes('10:00'));
 const day=await call('rescheduleOptions',{bookingId:b.id,appointmentDate:date2});assert.equal(day.status,200);assert.deepEqual(day.result.slots,[]);
 await success(input({salonId:id,appointmentTime:'15:00'}));await success(input({salonId:id,appointmentTime:'17:00'}));
 await signInWithCustomToken(a,await auth.createCustomToken(users.other.uid));await assert.rejects(updateDoc(doc(f,'salons/'+id),{staff:[]}));
 await signInWithCustomToken(a,await auth.createCustomToken(users.owner.uid));s.staff[0].timeOff=[];await updateDoc(doc(f,'salons/'+id),{staff:s.staff,updatedAt:serverTimestamp()});
 assert.equal((await call('rescheduleBooking',{bookingId:b.id,appointmentDate:date,appointmentTime:'16:00',expectedVersion:0})).status,200);
 // Invalid manually edited restrictions must fail closed, including on the server.
 s.staff[0].timeOff={bad:true};await db.doc('salons/'+id).update({staff:s.staff});
 assert.notEqual((await call('createBooking',input({salonId:id,appointmentDate:date2}))).status,200);
 } finally {await deleteApp(app);}
});

test('cancellation policy: owner can save supported values, forged and stale consent denied, snapshot survives salon changes',async()=>{
 const id='policy-salon';await seedSalon(id,salon(id,users.owner.uid));
 const legacy=await success(input({salonId:id}));
 const {initializeApp:clientApp,deleteApp}=await import('firebase/app');
 const {getAuth:clientAuth,connectAuthEmulator,signInWithCustomToken}=await import('firebase/auth');
 const {getFirestore:clientDb,connectFirestoreEmulator,doc,updateDoc,serverTimestamp}=await import('firebase/firestore');
 const app=clientApp({apiKey:'fake-key',projectId},'policy-owner');
 try{
 const a=clientAuth(app);connectAuthEmulator(a,authOrigin,{disableWarnings:true});const f=clientDb(app,databaseId);connectFirestoreEmulator(f,firestoreOrigin.hostname,Number(firestoreOrigin.port));
 await signInWithCustomToken(a,await auth.createCustomToken(users.owner.uid));
 for(const hours of [0,1,2,6,24]) await updateDoc(doc(f,'salons/'+id),{cancellationNoticeHours:hours,updatedAt:serverTimestamp()});
 for(const value of [-1,3,'2',null]) await assert.rejects(updateDoc(doc(f,'salons/'+id),{cancellationNoticeHours:value,updatedAt:serverTimestamp()}));
 await updateDoc(doc(f,'salons/'+id),{cancellationNoticeHours:2,updatedAt:serverTimestamp()});
 assert.notEqual((await call('createBooking',input({salonId:id,appointmentTime:'11:00'}))).status,200);
 assert.notEqual((await call('createBooking',input({salonId:id,appointmentTime:'11:00',acceptedCancellationNoticeHours:0}))).status,200);
 assert.notEqual((await call('createBooking',input({salonId:id,appointmentTime:'11:00',acceptedCancellationNoticeHours:2,cancellationNoticeHours:0}))).status,200);
 const b=await success(input({salonId:id,appointmentTime:'11:00',acceptedCancellationNoticeHours:2}));
 assert.equal(b.cancellationNoticeHours,2);assert.equal((await db.doc('bookings/'+b.id).get()).data().cancellationNoticeHours,2);
 await updateDoc(doc(f,'salons/'+id),{cancellationNoticeHours:24,updatedAt:serverTimestamp()});
 assert.equal((await db.doc('bookings/'+legacy.id).get()).data().cancellationNoticeHours,0);
 assert.equal((await db.doc('bookings/'+b.id).get()).data().cancellationNoticeHours,2);
 assert.equal((await call('rescheduleBooking',{bookingId:b.id,appointmentDate:date2,appointmentTime:'11:00',expectedVersion:0})).status,200);
 assert.equal((await db.doc('bookings/'+b.id).get()).data().cancellationNoticeHours,2);
 assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'})).status,200);
 await signInWithCustomToken(a,await auth.createCustomToken(users.other.uid));await assert.rejects(updateDoc(doc(f,'salons/'+id),{cancellationNoticeHours:0,updatedAt:serverTimestamp()}));
 }finally{await deleteApp(app)}
});

test('cancellation deadline: customer cannot cancel or move late booking; owner can; legacy remains unrestricted',async()=>{
 const id='policy-deadline';await seedSalon(id,{...salon(id,users.owner.uid),cancellationNoticeHours:2});
 const b=await success(input({salonId:id,acceptedCancellationNoticeHours:2}));
 const near=new Date(Date.now()+4*3600000+30*60000).toISOString();const nearDate=near.slice(0,10);const nearTime=near.slice(11,16);
 const seedNear=async bookingId=>{
   const ref=db.doc('bookings/'+bookingId);const current=(await ref.get()).data();
   const oldLocks=await db.collection('slotLocks').where('bookingId','==',bookingId).get();const batch=db.batch();
   for(const lock of oldLocks.docs) batch.delete(lock.ref);
   const start=Number(nearTime.slice(0,2))*60+Number(nearTime.slice(3));const end=Math.min(1440,start+60);
   for(let bucket=Math.floor(start/30);bucket<=Math.floor((end-1)/30);bucket++){
     const lockId=`${id}__staff__${nearDate}__b${bucket}`;
     batch.set(db.doc('slotLocks/'+lockId),{id:lockId,bookingId,salonId:id,salonOwnerId:current.salonOwnerId,staffId:'staff',dateIso:nearDate,bucketIndex:bucket,startMinutes:start,endMinutes:end});
   }
   batch.update(ref,{appointmentDate:nearDate,appointmentTime:nearTime,startMinutes:start,endMinutes:end});await batch.commit();
 };
 await seedNear(b.id);
 const before=(await db.doc('bookings/'+b.id).get()).data();
 const locksBefore=(await db.collection('slotLocks').where('bookingId','==',b.id).get()).docs.map(d=>d.id).sort();
 const denied=await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'});assert.equal(denied.status,400);assert.match(denied.error.message,/Salonla əlaqə/);
 assert.equal((await call('rescheduleOptions',{bookingId:b.id,appointmentDate:date2})).status,400);
 assert.equal((await call('rescheduleBooking',{bookingId:b.id,appointmentDate:date2,appointmentTime:'15:00',expectedVersion:0})).status,400);
 assert.deepEqual((await db.doc('bookings/'+b.id).get()).data(),before);
 assert.deepEqual((await db.collection('slotLocks').where('bookingId','==',b.id).get()).docs.map(d=>d.id).sort(),locksBefore);
 assert.equal((await call('rescheduleBooking',{bookingId:b.id,appointmentDate:date2,appointmentTime:'15:00',expectedVersion:0},users.owner)).status,200);
 // After moving it near again, an owner can cancel while the customer cannot.
 await seedNear(b.id);
 assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'},users.owner)).status,200);
 const legacy=await success(input({salonId:id,appointmentDate:date2,appointmentTime:'17:00',acceptedCancellationNoticeHours:2}));
 await seedNear(legacy.id);
 await db.doc('bookings/'+legacy.id).update({cancellationNoticeHours:FieldValue.delete()});
 assert.equal((await call('updateBookingStatus',{bookingId:legacy.id,status:'cancelled'})).status,200);
 assert.equal((await db.collection('slotLocks').where('bookingId','==',b.id).get()).size,0);
 assert.equal((await db.collection('slotLocks').where('bookingId','==',legacy.id).get()).size,0);
});

test('booking notifications: events commit with mutations; retries are idempotent and failures append nothing',async()=>{
 const id='notifications';await seedSalon(id,salon(id,users.owner.uid));
 const data=input({salonId:id});const b=await success(data);
 assert.equal(b.notificationEvents.length,1);assert.equal(b.notificationEvents[0].type,'created');assert.equal(b.notificationEvents[0].actorUid,users.customer.uid);
 const again=await success(data);assert.deepEqual(again.notificationEvents,b.notificationEvents);
 assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'confirmed'},users.owner)).status,200);
 const read=async()=> (await db.doc('bookings/'+b.id).get()).data().notificationEvents;
 let events=await read();assert.equal(events.length,2);assert.equal(events[1].type,'confirmed');assert.equal(events[1].actorUid,users.owner.uid);
 await call('updateBookingStatus',{bookingId:b.id,status:'confirmed'},users.owner);assert.deepEqual(await read(),events);
 await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'},users.other);assert.deepEqual(await read(),events);
 await success(input({salonId:id,appointmentDate:date2,appointmentTime:'15:00'}));
 assert.equal((await call('rescheduleBooking',{bookingId:b.id,appointmentDate:date2,appointmentTime:'15:00',expectedVersion:0})).status,409);assert.deepEqual(await read(),events);
 const moved=await call('rescheduleBooking',{bookingId:b.id,appointmentDate:date2,appointmentTime:'11:00',expectedVersion:0});assert.equal(moved.status,200);
 events=await read();assert.equal(events.length,3);assert.equal(events[2].type,'rescheduled');assert.equal(events[2].appointmentDate,date2);assert.equal(events[2].appointmentTime,'11:00');
 assert.equal((await call('rescheduleBooking',{bookingId:b.id,appointmentDate:date2,appointmentTime:'11:00',expectedVersion:0})).status,200);assert.deepEqual(await read(),events);
 await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'},users.owner);events=await read();assert.equal(events.length,4);assert.equal(events[3].type,'cancelled');
 assert.equal((await db.collection('slotLocks').where('bookingId','==',b.id).get()).size,0);
 assert.equal((await direct(`bookings/${b.id}`,'GET',null,users.other)).status,403);
 assert.equal((await direct(`bookings/${b.id}`,'PATCH',{notificationEvents:{arrayValue:{values:[]}}})).status,403);
 assert.notEqual((await call('createBooking',input({salonId:id,notificationEvents:[{type:'confirmed'}]}))).status,200);
});

test('booking notifications: pre-existing bookings acquire real events without migration; history stays bounded',async()=>{
 const id='notifications-history';await seedSalon(id,salon(id,users.owner.uid));
 const b=await success(input({salonId:id}));await db.doc('bookings/'+b.id).update({notificationEvents:FieldValue.delete()});
 assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'confirmed'},users.owner)).status,200);
 let current=(await db.doc('bookings/'+b.id).get()).data();assert.equal(current.notificationEvents.length,1);assert.equal(current.notificationEvents[0].type,'confirmed');
 // Each change is real and atomic; no fake historical events are backfilled.
 for(let version=0;version<22;version++) assert.equal((await call('rescheduleBooking',{bookingId:b.id,appointmentDate:date2,appointmentTime:version%2?'10:00':'11:00',expectedVersion:version},users.owner)).status,200);
 current=(await db.doc('bookings/'+b.id).get()).data();assert.equal(current.notificationEvents.length,20);assert.equal(new Set(current.notificationEvents.map(e=>e.id)).size,20);
 assert.equal((await db.collection('slotLocks').where('bookingId','==',b.id).get()).size,2);
 await call('updateBookingStatus',{bookingId:b.id,status:'completed'},users.owner);current=(await db.doc('bookings/'+b.id).get()).data();assert.equal(current.notificationEvents.at(-1).type,'completed');
});

async function seedStartedBooking(salonId, bookingId) {
 const pastBaku=new Date(Date.now()+4*3600_000-20*60_000);
 const pastDate=pastBaku.toISOString().slice(0,10);
 const pastMinutes=Math.max(0,pastBaku.getUTCHours()*60+pastBaku.getUTCMinutes());
 const pastTime=String(Math.floor(pastMinutes/60)).padStart(2,'0')+':'+String(pastMinutes%60).padStart(2,'0');
 const endMinutes=Math.min(1440,pastMinutes+60);
 const ref=db.doc('bookings/'+bookingId);
 const current=(await ref.get()).data();
 const oldLocks=await db.collection('slotLocks').where('bookingId','==',bookingId).get();
 const batch=db.batch();
 oldLocks.docs.forEach(doc=>batch.delete(doc.ref));
 for(const bucket of [Math.floor(pastMinutes/30),Math.min(47,Math.floor((endMinutes-1)/30))]){
  const lockId=`${salonId}__staff__${pastDate}__b${bucket}`;
  batch.set(db.doc('slotLocks/'+lockId),{id:lockId,bookingId,salonId,salonOwnerId:current.salonOwnerId,staffId:'staff',dateIso:pastDate,bucketIndex:bucket,startMinutes:pastMinutes,endMinutes});
 }
 batch.update(ref,{appointmentDate:pastDate,appointmentTime:pastTime,startMinutes:pastMinutes,endMinutes});
 await batch.commit();
}

test('booking no_show: enforces owner-only permission, past-start confirmed precondition, idempotency, lock preservation and customer notification',async()=>{
 const id='no-show-rules';await seedSalon(id,salon(id,users.owner.uid));
 await db.doc('admins/'+users.admin.uid).set({active:true});
 const pending=await success(input({salonId:id,appointmentTime:'10:00'}));
 await seedStartedBooking(id,pending.id);
 assert.equal((await call('updateBookingStatus',{bookingId:pending.id,status:'no_show'},users.owner)).status,400);

 const future=await success(input({salonId:id,appointmentTime:'12:00'}));
 assert.equal((await call('updateBookingStatus',{bookingId:future.id,status:'confirmed'},users.owner)).status,200);
 assert.equal((await call('updateBookingStatus',{bookingId:future.id,status:'no_show'},users.owner)).status,400);
 for(const actor of [users.customer,users.other,users.admin]){
  assert.equal((await call('updateBookingStatus',{bookingId:future.id,status:'no_show'},actor)).status,403);
 }

 await seedStartedBooking(id,future.id);
 for(const actor of [users.customer,users.other,users.admin]){
  assert.equal((await call('updateBookingStatus',{bookingId:future.id,status:'no_show'},actor)).status,403);
 }
 assert.equal((await call('updateBookingStatus',{bookingId:future.id,status:'no_show'},users.owner)).status,200);
 const snap=await db.doc('bookings/'+future.id).get();
 assert.equal(snap.data().status,'no_show');
 assert.equal(snap.data().notificationEvents.at(-1).type,'no_show');
 assert.equal(snap.data().notificationEvents.at(-1).actorUid,users.owner.uid);
 const eventsCount=snap.data().notificationEvents.length;
 assert.ok((await db.collection('slotLocks').where('bookingId','==',future.id).get()).size>0);

 // Idempotent owner retry does not duplicate events; non-owners still get 403; terminal status rejects reopening.
 assert.equal((await call('updateBookingStatus',{bookingId:future.id,status:'no_show'},users.owner)).status,200);
 assert.equal((await db.doc('bookings/'+future.id).get()).data().notificationEvents.length,eventsCount);
 assert.equal((await call('updateBookingStatus',{bookingId:future.id,status:'no_show'},users.admin)).status,403);
 for(const next of ['confirmed','completed','cancelled']){
  assert.equal((await call('updateBookingStatus',{bookingId:future.id,status:next},users.owner)).status,400);
 }
 assert.equal((await call('rescheduleBooking',{bookingId:future.id,appointmentDate:date2,appointmentTime:'15:00',expectedVersion:0},users.owner)).status,400);
});

test('booking no_show: owner who is also admin is allowed on own salon and concurrent terminal transitions serialize',async()=>{
 const id='no-show-race';await seedSalon(id,salon(id,users.owner.uid));
 await db.doc('admins/'+users.owner.uid).set({active:true});
 try {
 const b=await success(input({salonId:id,appointmentTime:'14:00'}));
 assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'confirmed'},users.owner)).status,200);
 await seedStartedBooking(id,b.id);
 const results=await Promise.all([
  call('updateBookingStatus',{bookingId:b.id,status:'no_show'},users.owner),
  call('updateBookingStatus',{bookingId:b.id,status:'completed'},users.owner),
  call('updateBookingStatus',{bookingId:b.id,status:'cancelled'},users.owner),
 ]);
 assert.equal(results.filter(r=>r.status===200).length,1);
 const final=(await db.doc('bookings/'+b.id).get()).data();
 assert.ok(['no_show','completed','cancelled'].includes(final.status));
 assert.equal(final.notificationEvents.length,3);
 } finally {await db.doc('admins/'+users.owner.uid).delete();}
});

function manualInput(salonId,extra={}) {return {requestId:randomUUID(),salonId,customerName:'Telefon Müştərisi',customerPhone:'+994501234567',staffId:'staff',serviceIds:['srv'],appointmentDate:date,appointmentTime:'10:00',note:'Telefonla yazılıb',expectedPriceAzn:50,expectedDurationMinutes:60,...extra};}

test('manual bookings: owner-only, authoritative totals, unlinked guest privacy and idempotent confirmed creation',async()=>{
 const id='manual-auth';await seedSalon(id,{...salon(id,users.owner.uid),cancellationNoticeHours:2});
 const data=manualInput(id);
 for(const who of [users.customer,users.other,users.admin,null]) assert.notEqual((await call('createManualBooking',data,who)).status,200);
 for(const patch of [{totalPriceAzn:1},{customerUid:users.customer.uid},{bookingSource:'online'},{status:'pending'},{acceptedCancellationNoticeHours:0},{expectedPriceAzn:1},{expectedDurationMinutes:30},{staffId:null},{staffId:'off'},{serviceIds:['srv','missing']},{serviceIds:['srv','srv']},{appointmentTime:'10:15'},{appointmentTime:'13:00'},{appointmentDate:'2028-02-30'}]) assert.notEqual((await call('createManualBooking',{...data,...patch},users.owner)).status,200,JSON.stringify(patch));
 assert.equal((await db.collection('bookings').where('salonId','==',id).get()).size,0);
 const result=await call('createManualBooking',data,users.owner);assert.equal(result.status,200,JSON.stringify(result));const b=result.result;
 assert.equal(b.status,'confirmed');assert.equal(b.customerUid,'');assert.equal(b.bookingSource,'manual');assert.equal(b.createdByUid,users.owner.uid);assert.equal(b.totalPriceAzn,50);assert.equal(b.totalDurationMinutes,60);assert.equal(b.cancellationNoticeHours,2);
 const again=await call('createManualBooking',data,users.owner);assert.equal(again.status,200);assert.equal(again.result.id,b.id);assert.deepEqual(again.result.notificationEvents,b.notificationEvents);
 assert.equal((await direct('bookings/'+b.id,'GET')).status,403);assert.equal((await direct('bookings/'+b.id,'GET',null,users.owner)).status,200);
 assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'})).status,403);
 assert.equal((await db.collection('slotLocks').where('bookingId','==',b.id).get()).size,2);
 const moved=await call('rescheduleBooking',{bookingId:b.id,appointmentDate:date2,appointmentTime:'11:00',expectedVersion:0},users.owner);assert.equal(moved.status,200,JSON.stringify(moved));assert.equal(moved.result.customerUid,'');assert.equal(moved.result.status,'confirmed');
 assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'},users.owner)).status,200);
 assert.equal((await db.collection('slotLocks').where('bookingId','==',b.id).get()).size,0);
});

test('manual booking options: no writes or customer data; live price changes and time off enforced',async()=>{
 const id='manual-options';const s=salon(id,users.owner.uid);await seedSalon(id,s);
 const options={salonId:id,staffId:'staff',serviceIds:['srv'],appointmentDate:date};
 assert.equal((await call('manualBookingOptions',options,users.customer)).status,403);
 const first=await call('manualBookingOptions',options,users.owner);assert.equal(first.status,200,JSON.stringify(first));assert.ok(first.result.slots.includes('10:00'));assert.ok(!first.result.slots.includes('13:00'));assert.equal(first.result.totalPriceAzn,50);
 assert.deepEqual(Object.keys(first.result).sort(),['serviceNames','slots','totalDurationMinutes','totalPriceAzn']);assert.equal((await db.collection('bookings').where('salonId','==',id).get()).size,0);
 s.services[0].priceAzn=75;s.staff[0].timeOff=[{id:'off',date:date2,allDay:true,startTime:'00:00',endTime:'23:59'}];await seedSalon(id,s);
 assert.equal((await call('createManualBooking',manualInput(id),users.owner)).status,400);
 const quote=await call('manualBookingOptions',options,users.owner);assert.equal(quote.result.totalPriceAzn,75);
 const blocked=await call('manualBookingOptions',{...options,appointmentDate:date2},users.owner);assert.deepEqual(blocked.result.slots,[]);
 assert.notEqual((await call('createManualBooking',manualInput(id,{expectedPriceAzn:75,appointmentDate:date2}),users.owner)).status,200);
 const made=await call('createManualBooking',manualInput(id,{expectedPriceAzn:75}),users.owner);assert.equal(made.status,200);assert.equal(made.result.totalPriceAzn,75);
 const refreshed=await call('manualBookingOptions',options,users.owner);assert.ok(!refreshed.result.slots.includes('10:00'));
});

test('manual and online creates share the same atomic locks; legacy appointments still block manual calls',async()=>{
 const id='manual-race';await seedSalon(id,salon(id,users.owner.uid));
 const results=await Promise.all([
  call('createManualBooking',manualInput(id),users.owner),call('createManualBooking',manualInput(id),users.owner),call('createBooking',input({salonId:id})),call('createBooking',input({salonId:id})),
 ]);
 assert.equal(results.filter(r=>r.status===200).length,1,JSON.stringify(results));assert.equal((await db.collection('bookings').where('salonId','==',id).get()).size,1);
 await db.doc('bookings/manual-legacy').set({salonId:id,salonOwnerId:users.owner.uid,customerUid:users.customer.uid,staffId:'staff',appointmentDate:date2,appointmentTime:'10:00',totalDurationMinutes:60,status:'confirmed'});
 assert.equal((await call('createManualBooking',manualInput(id,{appointmentDate:date2}),users.owner)).status,409);
 const options=await call('manualBookingOptions',{salonId:id,staffId:'staff',serviceIds:['srv'],appointmentDate:date2},users.owner);assert.ok(!options.result.slots.includes('10:00'));
});

// Subscription fixtures deliberately do not use seedSalon: missing access must block.
const accessPath=id=>'salonSubscriptions/'+id;
const freshSalon=(id,owner=users.owner.uid)=>({...salon(id,owner),businessPhone:'+99450'+String(1000000+Math.abs([...id].reduce((a,c)=>a*31+c.charCodeAt(0),0)%8999999)),address:'Billing '+id});
async function callback(data,badSignature=false){
 const encoded=Buffer.from(JSON.stringify(data)).toString('base64');
 const signature=createHash('sha1').update('demo-private-not-a-real-key'+encoded+'demo-private-not-a-real-key').digest('base64');
 const r=await fetch(`http://127.0.0.1:${apiPort}/api/billing/epoint/callback`,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({data:encoded,signature:badSignature?'forged':signature})});return {status:r.status,body:await r.json()};
}
test('admin approval starts a persistent 7-day trial atomically; owner cannot reset or write access',async()=>{
 const id='billing-trial';await db.doc('salons/'+id).set({...freshSalon(id),approvalStatus:'pending',requestedPlan:'pro'});
 assert.equal((await call('salon-approval',{salonId:id,status:'approved',startTrial:true},users.owner)).status,403);
 const approved=await call('salon-approval',{salonId:id,status:'approved',startTrial:true},users.admin);assert.equal(approved.status,200,JSON.stringify(approved));
 const initial=(await db.doc(accessPath(id)).get()).data();assert.equal(Date.parse(initial.trialEndsAtIso)-Date.parse(initial.trialStartedAtIso),7*86400000);
 assert.equal(initial.trialPlan,'pro');
 assert.equal((await db.doc('salons/'+id).get()).data().approvalStatus,'approved');
 assert.equal((await call('salon-trial',{salonId:id},users.owner)).status,403);
 assert.equal((await call('salon-trial',{salonId:id},users.admin)).status,200);
 assert.equal((await db.doc(accessPath(id)).get()).data().trialEndsAtIso,initial.trialEndsAtIso);
 assert.equal((await call('salon-access',{salonId:id},users.other)).status,403);
 assert.equal((await direct(accessPath(id),'PATCH',{paidUntilIso:{stringValue:'2099-01-01'}},users.owner)).status,403);
 assert.equal((await direct(accessPath(id),'DELETE',null,users.admin)).status,403);
 const registry=(await db.collection('trialIdentities').where('salonId','==',id).get()).docs;
 assert.equal(registry.length,2);
 for(const who of [users.owner,users.admin,users.backend])assert.equal((await direct('trialIdentities/'+registry[0].id,'DELETE',null,who)).status,403);
 const duplicate='billing-duplicate';await db.doc('salons/'+duplicate).set({...freshSalon(duplicate,users.other.uid),businessPhone:freshSalon(id).businessPhone,approvalStatus:'pending'});
 assert.equal((await call('salon-approval',{salonId:duplicate,status:'approved',startTrial:true},users.admin)).status,409);
 assert.equal((await db.doc('salons/'+duplicate).get()).data().approvalStatus,'pending','failed trial cannot partially approve');
 assert.equal((await db.doc('users/'+users.other.uid).get()).data().role,'customer','failed approval cannot grant role');
 assert.equal((await call('salon-approval',{salonId:duplicate,status:'approved',startTrial:false},users.admin)).status,200);
 assert.equal((await db.doc(accessPath(duplicate)).get()).data().trialEndsAtIso,null);
 assert.equal((await db.doc('users/'+users.other.uid).get()).data().role,'salon_owner');
 assert.equal((await call('salon-access',{salonId:duplicate},users.other)).status,200,'same token receives owner access');
 assert.equal((await call('salon-approval',{salonId:duplicate,status:'approved',startTrial:false},users.admin)).status,200,'repeat approval repairs legacy owners without resetting trial');
 const addr='billing-same-address';await db.doc('salons/'+addr).set({...freshSalon(addr),address:'Billing '+id});
 assert.equal((await call('salon-trial',{salonId:addr},users.admin)).status,409);
});
test('expired and missing subscriptions block online/manual new bookings, preserve existing appointment management',async()=>{
 const id='billing-expiry';await db.doc('salons/'+id).set(freshSalon(id));
 assert.equal((await call('createBooking',input({salonId:id}))).status,402);
 assert.equal((await call('manualBookingOptions',{salonId:id,staffId:'staff',serviceIds:['srv'],appointmentDate:date},users.owner)).status,402);
 await db.doc(accessPath(id)).set({salonId:id,ownerUid:users.owner.uid,trialStartedAtIso:new Date().toISOString(),trialEndsAtIso:new Date(Date.now()+86400000).toISOString(),paidUntilIso:null});
 const b=await success(input({salonId:id}));
 await db.doc(accessPath(id)).update({trialEndsAtIso:new Date(Date.now()-1).toISOString()});
 assert.equal((await call('createBooking',input({salonId:id,appointmentTime:'15:00'}))).status,402);
 const manual=manualInput(id,{appointmentTime:'16:00'});
 const deniedManual=await call('createManualBooking',manual,users.owner);assert.equal(deniedManual.status,402,JSON.stringify(deniedManual));
 assert.equal((await call('rescheduleOptions',{bookingId:b.id,appointmentDate:date2})).status,200);
 assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'})).status,200);
 assert.equal((await direct('bookings/'+b.id,'GET')).status,200);
});
test('server-fixed online checkout, signed callbacks and payment ledger prevent tampering and double extension',async()=>{
 const id='billing-payment';await db.doc('salons/'+id).set(freshSalon(id));
 assert.equal((await call('salon-trial',{salonId:id},users.admin)).status,200);
 assert.equal((await call('payment-create',{salonId:id,requestId:randomUUID()},users.other)).status,403);
 assert.equal((await call('payment-create',{salonId:id,requestId:randomUUID(),amount:1},users.owner)).status,400);
 const requestId=randomUUID();const results=await Promise.all(Array.from({length:3},()=>call('payment-create',{salonId:id,requestId},users.owner)));
 assert.ok(results.every(r=>r.status===200),JSON.stringify(results));assert.equal(new Set(results.map(r=>r.result.orderId)).size,1);
 const orderId=results[0].result.orderId;assert.equal(apiOutput.split('TEST_PROVIDER_CREATE '+orderId).length-1,1,'Concurrent checkout calls create one provider request');const order=(await db.doc('paymentOrders/'+orderId).get()).data();assert.equal(order.amountAzn,49.99);assert.equal(order.currency,'AZN');assert.equal(order.status,'pending');
 const before=(await db.doc(accessPath(id)).get()).data();assert.equal(before.paidUntilIso,null);
 const data={order_id:orderId,transaction:order.transaction,status:'success',amount:49.99,currency:'AZN',operation_code:'100'};
 assert.equal((await callback(data,true)).status,403);
 assert.equal((await callback({...data,amount:1})).status,400);
 assert.equal((await callback({...data,currency:'USD'})).status,400);
 assert.equal((await callback({...data,transaction:'forged-transaction'})).status,400);
 assert.equal((await db.doc(accessPath(id)).get()).data().paidUntilIso,null);
 assert.equal((await call('payment-check',{salonId:id,orderId},users.other)).status,403);
 const callbacks=await Promise.all([callback(data),callback(data),callback(data)]);assert.ok(callbacks.every(r=>r.status===200),JSON.stringify(callbacks));
 const paid=(await db.doc(accessPath(id)).get()).data();assert.ok(Date.parse(paid.paidUntilIso)>Date.parse(before.trialEndsAtIso)+27*86400000);
 const again=await call('payment-create',{salonId:id,requestId},users.owner);assert.equal(again.result.status,'paid');
 assert.equal((await callback({...data,status:'failed'})).status,200);
 assert.equal((await db.doc(accessPath(id)).get()).data().paidUntilIso,paid.paidUntilIso);
 assert.equal((await db.collection('subscriptionPayments').where('orderId','==',orderId).get()).size,1);
 const receipt=(await db.collection('subscriptionPayments').where('orderId','==',orderId).get()).docs[0];
 assert.equal((await direct('subscriptionPayments/'+receipt.id,'PATCH',{amountAzn:{doubleValue:1}},users.admin)).status,403);
 assert.equal((await direct('paymentOrders/'+orderId,'GET',null,users.other)).status,403);
});
test('authenticated provider status reconciliation activates exactly once without relying on a return URL',async()=>{
 const id='billing-reconcile';await db.doc('salons/'+id).set(freshSalon(id));
 const created=await call('payment-create',{salonId:id,requestId:randomUUID()},users.owner);assert.equal(created.status,200,JSON.stringify(created));
 const orderId=created.result.orderId;
 assert.equal((await db.doc(accessPath(id)).get()).data().paidUntilIso,null);
 const checked=await call('payment-check',{salonId:id,orderId},users.owner);assert.equal(checked.result.status,'paid');
 const end=(await db.doc(accessPath(id)).get()).data().paidUntilIso;
 await call('payment-check',{salonId:id,orderId},users.owner);
 assert.equal((await db.doc(accessPath(id)).get()).data().paidUntilIso,end);
 assert.equal((await db.collection('subscriptionPayments').where('orderId','==',orderId).get()).size,1);
});

test('salon photos: only verified owner writes; approved images public; pending images private; sizes and slots bounded',async()=>{
 const {initializeApp:clientApp,deleteApp}=await import('firebase/app');
 const {getAuth:clientAuth,connectAuthEmulator,signInWithCustomToken}=await import('firebase/auth');
 const {getFirestore:clientDb,connectFirestoreEmulator,doc,setDoc,getDoc,deleteDoc,serverTimestamp}=await import('firebase/firestore');
 const app=clientApp({apiKey:'fake-key',projectId},'media-security');const a=clientAuth(app);connectAuthEmulator(a,authOrigin,{disableWarnings:true});const f=clientDb(app,databaseId);connectFirestoreEmulator(f,firestoreOrigin.hostname,Number(firestoreOrigin.port));
 const id='media-security';await db.doc('salons/'+id).set(salon(id,users.owner.uid));const ref=doc(f,'salonMedia/'+id+'/photos/cover');const payload=()=>({src:'data:image/webp;base64,UklGRg==',updatedAt:serverTimestamp()});
 try {
  await signInWithCustomToken(a,await auth.createCustomToken(users.owner.uid));await setDoc(ref,payload());
  await setDoc(doc(f,'salonMedia/'+id+'/photos/staff-staff'),{src:'https://example.com/photo.jpg',updatedAt:serverTimestamp()});
  await assert.rejects(setDoc(doc(f,'salonMedia/'+id+'/photos/gallery-5'),payload()));
  for(const src of ['javascript:alert(1)','data:image/svg+xml;base64,YQ==','data:image/webp;base64,'+'A'.repeat(100001)])await assert.rejects(setDoc(ref,{src,updatedAt:serverTimestamp()}));
  await signInWithCustomToken(a,await auth.createCustomToken(users.other.uid));assert.equal((await getDoc(ref)).exists(),true);await assert.rejects(setDoc(ref,payload()));await assert.rejects(deleteDoc(ref));
  await db.doc('salons/'+id).update({approvalStatus:'pending'});await assert.rejects(getDoc(ref));
  await signInWithCustomToken(a,await auth.createCustomToken(users.owner.uid));assert.equal((await getDoc(ref)).exists(),true);await deleteDoc(ref);assert.equal((await getDoc(ref)).exists(),false);
 } finally {await deleteApp(app);}
});

test('catalog categories: bounded whitelist, legacy documents, unisex and owner protections',async()=>{
 const {initializeApp:clientApp,deleteApp}=await import('firebase/app');
 const {getAuth:clientAuth,connectAuthEmulator,signInWithCustomToken}=await import('firebase/auth');
 const {getFirestore:clientDb,connectFirestoreEmulator,doc,setDoc,updateDoc,getDoc,serverTimestamp}=await import('firebase/firestore');
 const app=clientApp({apiKey:'fake-key',projectId},'category-security');const a=clientAuth(app);connectAuthEmulator(a,authOrigin,{disableWarnings:true});const f=clientDb(app,databaseId);connectFirestoreEmulator(f,firestoreOrigin.hostname,Number(firestoreOrigin.port));
 const id='category-security';await seedSalon(id,salon(id,users.owner.uid));const ref=doc(f,'salons/'+id);
 try{
  await signInWithCustomToken(a,await auth.createCustomToken(users.owner.uid));assert.equal((await getDoc(ref)).data().category,'barber');
  await updateDoc(ref,{name:'Legacy salon yeniləndi',updatedAt:serverTimestamp()});
  const patch={categories:['nails','womens-hair'],category:'nails',categoryLabel:'Manikür və pedikür',unisex:true,updatedAt:serverTimestamp()};await updateDoc(ref,patch);
  assert.deepEqual((await getDoc(ref)).data().categories,['nails','womens-hair']);
  for(const categories of [[],['unknown'],['nails','nails'],Array(9).fill('nails'),'nails',null]) await assert.rejects(updateDoc(ref,{categories,updatedAt:serverTimestamp()}));
  await assert.rejects(updateDoc(ref,{unisex:'true',updatedAt:serverTimestamp()}));await assert.rejects(updateDoc(ref,{category:'barber',updatedAt:serverTimestamp()}));
  const all=['barber','womens-hair','nails','brows-lashes','cosmetology','makeup-bridal','hair-removal','spa'];await updateDoc(ref,{categories:all,category:'barber',categoryLabel:'Kişi bərbərxanası',updatedAt:serverTimestamp()});
  const pending={...salon('category-created',users.owner.uid),categories:['spa'],category:'spa',categoryLabel:'Spa və masaj',unisex:false,approvalStatus:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};await setDoc(doc(f,'salons/category-created'),pending);
  await assert.rejects(updateDoc(doc(f,'salons/category-created'),{approvalStatus:'approved',updatedAt:serverTimestamp()}));
  await signInWithCustomToken(a,await auth.createCustomToken(users.other.uid));await assert.rejects(updateDoc(ref,patch));
  await assert.rejects(setDoc(doc(f,'bookings/client-category-bypass'),{salonId:id}));
 }finally{await deleteApp(app);}
});

test('owner role revocation blocks API bypass with the same token; customer self-service and role restoration still work',async()=>{
 const id='role-guarded-salon';await seedSalon(id,salon(id,users.owner.uid));
 const b=await success(input({salonId:id,appointmentDate:date2,appointmentTime:'10:00'}));
 assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'confirmed'},users.owner)).status,200);
 const profileRef=db.doc('users/'+users.owner.uid),original=(await profileRef.get()).data();
 try{
  await profileRef.update({role:'customer'});
  assert.equal((await direct('bookings/'+b.id,'GET',null,users.owner)).status,403);
  assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'completed'},users.owner)).status,403);
  assert.equal((await db.doc('bookings/'+b.id).get()).data().status,'confirmed');
  assert.equal((await call('rescheduleOptions',{bookingId:b.id,appointmentDate:date2},users.owner)).status,403);
  assert.equal((await call('manualBookingOptions',{salonId:id,staffId:'staff',serviceIds:['srv'],appointmentDate:date2},users.owner)).status,403);
  assert.equal((await call('createManualBooking',input({salonId:id,appointmentDate:date2,appointmentTime:'11:00',expectedPriceAzn:50,expectedDurationMinutes:60}),users.owner)).status,403);
  assert.equal((await call('salon-access',{salonId:id},users.owner)).status,403);
  const ordersBefore=(await db.collection('paymentOrders').get()).size;
  assert.equal((await call('payment-create',{salonId:id,requestId:randomUUID()},users.owner)).status,403);
  assert.equal((await db.collection('paymentOrders').get()).size,ordersBefore);
  assert.equal((await call('payment-check',{salonId:id,orderId:'nonexistent-role-order'},users.owner)).status,403);
  assert.equal((await direct('bookings/'+b.id,'GET',null,users.customer)).status,200);
  assert.equal((await call('rescheduleOptions',{bookingId:b.id,appointmentDate:date2},users.customer)).status,200);
  assert.equal((await call('updateBookingStatus',{bookingId:b.id,status:'cancelled'},users.customer)).status,200);
  await profileRef.delete();
  assert.equal((await call('manualBookingOptions',{salonId:id,staffId:'staff',serviceIds:['srv'],appointmentDate:date2},users.owner)).status,403);
 }finally{await profileRef.set(original);}
 assert.equal((await direct('bookings/'+b.id,'GET',null,users.owner)).status,200);
});

test('approval role grant is admin-only, atomic, preserves admin role, and rejection does not promote',async()=>{
 const id='role-approval-new';await db.doc('salons/'+id).set({...freshSalon(id,users.customer.uid),approvalStatus:'pending'});
 assert.equal((await call('salon-approval',{salonId:id,status:'approved',startTrial:false},users.customer)).status,403);
 assert.equal((await db.doc('users/'+users.customer.uid).get()).data().role,'customer');
 assert.equal((await call('salon-approval',{salonId:id,status:'rejected',startTrial:false},users.admin)).status,200);
 assert.equal((await db.doc('users/'+users.customer.uid).get()).data().role,'customer');
 const absent='role-approval-missing';await db.doc('salons/'+absent).set({...freshSalon(absent,'missing-profile'),approvalStatus:'pending'});
 assert.equal((await call('salon-approval',{salonId:absent,status:'approved',startTrial:false},users.admin)).status,409);
 assert.equal((await db.doc('salons/'+absent).get()).data().approvalStatus,'pending');
 assert.equal((await db.doc('salonSubscriptions/'+absent).get()).exists,false);
 const adminSalon='role-approval-admin';await db.doc('salons/'+adminSalon).set({...freshSalon(adminSalon,users.admin.uid),approvalStatus:'pending'});
 await db.doc('users/'+users.admin.uid).update({role:'admin'});
 try {assert.equal((await call('salon-approval',{salonId:adminSalon,status:'approved',startTrial:false},users.admin)).status,200);assert.equal((await db.doc('users/'+users.admin.uid).get()).data().role,'admin');}
 finally {await db.doc('users/'+users.admin.uid).update({role:'customer'});}
});

for (const [requestedPlan, amount] of [['lite',34.99],['pro',64.99]]) {
 test(`checkout charges the ${requestedPlan} price and records the paid plan`,async()=>{
  const salonId='billing-plan-'+requestedPlan;
  await db.doc('salons/'+salonId).set({...freshSalon(salonId),requestedPlan});
  const access=await call('salon-access',{salonId},users.owner);
  assert.equal(access.result.paymentConfigured,true);
  assert.equal(access.result.monthlyPriceAzn,amount);
  const checkout=await call('payment-create',{salonId,requestId:randomUUID()},users.owner);
  assert.equal(checkout.status,200,JSON.stringify(checkout));
  assert.equal(checkout.result.status,'pending');
  const orderId=checkout.result.orderId;
  assert.ok(apiOutput.includes('TEST_PROVIDER_CREATE '+orderId+' '+amount));
  const order=(await db.doc('paymentOrders/'+orderId).get()).data();
  assert.equal(order.plan,requestedPlan);
  assert.equal(order.amountAzn,amount);
  const data={order_id:orderId,transaction:order.transaction,status:'success',amount,currency:'AZN',operation_code:'100'};
  assert.equal((await callback({...data,amount:49.99})).status,400);
  assert.equal((await callback(data)).status,200);
  assert.equal((await db.doc(accessPath(salonId)).get()).data().paidPlan,requestedPlan);
 });
}

test('public catalog availability returns the earliest bookable time without booking data',async()=>{
 const id='public-availability', pending='public-availability-pending', expired='public-availability-expired';
 await seedSalon(id,freshSalon(id));
 await seedSalon(pending,{...freshSalon(pending),approvalStatus:'pending'});
 await db.doc('salons/'+expired).set(freshSalon(expired));
 const request=async(day,salonIds)=>{
  const response=await fetch('http://127.0.0.1:'+apiPort+'/api/catalog/availability',{
   method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({day,salonIds}),
  });
  return {status:response.status,data:await response.json()};
 };
 assert.equal((await request('yesterday',[id])).status,400);
 assert.equal((await request('tomorrow',Array.from({length:9},(_,i)=>'salon-'+i))).status,400);
 const initial=await request('tomorrow',[id,pending,expired]);
 assert.equal(initial.status,200,JSON.stringify(initial));
 assert.deepEqual(initial.data.slots,[{salonId:id,time:'09:00',serviceId:'srv',serviceName:'Saç kəsimi'}]);
 const booked=await success(input({salonId:id,appointmentDate:initial.data.dateIso,appointmentTime:'09:00'}));
 assert.deepEqual((await request('tomorrow',[id])).data.slots,[{salonId:id,time:'10:00',serviceId:'srv',serviceName:'Saç kəsimi'}]);
 assert.equal((await call('updateBookingStatus',{bookingId:booked.id,status:'cancelled'},users.owner)).status,200);
 assert.equal((await request('tomorrow',[id])).data.slots[0].time,'09:00');
});

test('owner time block is authorized, blocks a booking, and preserves existing bookings',async()=>{
 const salonId='owner-quick-block';
 await seedSalon(salonId,freshSalon(salonId));
 const details={salonId,staffId:'staff',requestId:randomUUID(),date,startTime:'09:00',endTime:'10:00'};
 const block=async(data,user)=>{
  const response=await fetch('http://127.0.0.1:'+apiPort+'/api/booking/block-time',{
   method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+user.token},
   body:JSON.stringify({data}),
  });
  return {status:response.status,...await response.json()};
 };
 assert.equal((await block(details,users.other)).status,403);
 const first=await block(details,users.owner);
 assert.equal(first.status,200,JSON.stringify(first));
 assert.deepEqual(await block(details,users.owner),first);
 assert.equal((await block({...details,requestId:randomUUID()},users.owner)).status,409);
 await denied(input({salonId,appointmentTime:'09:00'}));
 const booking=await success(input({salonId,appointmentTime:'10:00'}));
 assert.equal((await block({...details,requestId:randomUUID(),startTime:'10:30',endTime:'11:30'},users.owner)).status,409);
 assert.equal((await db.doc('bookings/'+booking.id).get()).data().appointmentTime,'10:00');
});

test('waitlist tracks a cancellation only for its signed-in watcher and verifies the released slot',async()=>{
 const salonId='waitlist-release';
 await seedSalon(salonId,freshSalon(salonId));
 const waiting=async(action,user=users.customer)=>{
  const response=await fetch('http://127.0.0.1:'+apiPort+'/api/booking/waitlist',{
   method:'POST',headers:{'content-type':'application/json',...(user?{authorization:'Bearer '+user.token}:{})},
   body:JSON.stringify({data:action==='list'?{action}:{action,salonId,dateIso:date}}),
  });
  return {status:response.status,...await response.json()};
 };
 const original=await success(input({salonId,appointmentTime:'09:00'}),users.other);
 assert.equal((await waiting('list',null)).status,401);
 const joined=await waiting('join');
 assert.equal(joined.status,200,JSON.stringify(joined));
 assert.equal(joined.result[0].time,null);
 assert.deepEqual((await waiting('list',users.other)).result,[]);
 assert.equal((await direct('bookingWaitlists/'+users.customer.uid,'GET',null,users.customer)).status,403);
 assert.equal((await call('updateBookingStatus',{bookingId:original.id,status:'cancelled'},users.owner)).status,200);
 const released=await waiting('list');
 assert.equal(released.status,200,JSON.stringify(released));
 assert.deepEqual(released.result,[{salonId,dateIso:date,slug:salonId,salonName:'Test salon',time:'09:00',serviceId:'srv',serviceName:'Saç kəsimi'}]);
 assert.equal((await waiting('join',users.other)).result[0].time,null);
 await success(input({salonId,appointmentTime:'09:00'}),users.other);
 assert.equal((await waiting('list')).result[0].time,null);
 assert.deepEqual((await waiting('leave')).result,[]);
});

test('reputation applies one reduction per completed review and customer cancellation',async()=>{
 const id='reputation-salon';
 await seedSalon(id,salon(id,users.owner.uid));
 const booking=await success(input({salonId:id}));
 assert.equal((await call('salon-review',{bookingId:booking.id,rating:1,comment:'Test review'})).status,403);
 assert.equal((await call('updateBookingStatus',{bookingId:booking.id,status:'completed'},users.owner)).status,200);
 const review={bookingId:booking.id,rating:1,comment:'Test review'};
 assert.equal((await call('salon-review',review,users.other)).status,403);
 assert.equal((await call('salon-review',review)).status,200);
 assert.equal((await call('salon-review',review)).status,200);
 const updated=(await db.doc('salons/'+id).get()).data();
 assert.equal(updated.rating,4.6);
 assert.equal(updated.reviewCount,1);
 assert.equal((await db.doc('salons/'+id+'/reviews/'+booking.id).get()).data().authorUid,users.customer.uid);
 const scoreRef=db.doc('customerScores/'+users.customer.uid);
 const initial=(await scoreRef.get()).data()?.score??5;
 const rating={bookingId:booking.id,rating:2};
 assert.equal((await call('customer-rating',rating,users.other)).status,403);
 assert.equal((await call('customer-rating',rating,users.owner)).status,200);
 assert.equal((await call('customer-rating',rating,users.owner)).status,200);
 const expected=amount=>Math.max(0,Math.round((initial-amount)*10)/10);
 assert.equal((await scoreRef.get()).data().score,expected(.3));
 assert.equal((await direct('customerScores/'+users.customer.uid,'GET',null,users.customer)).status,200);
 assert.equal((await direct('customerScores/'+users.customer.uid,'GET',null,users.other)).status,403);
 assert.equal((await direct('customerScores/'+users.customer.uid,'PATCH',{score:{integerValue:'5'}},users.customer)).status,403);
 const cancellation=await success(input({salonId:id,appointmentTime:'12:00'}));
 for(let i=0;i<2;i++)assert.equal((await call('updateBookingStatus',{bookingId:cancellation.id,status:'cancelled'})).status,200);
 assert.equal((await scoreRef.get()).data().score,expected(.5));
});
