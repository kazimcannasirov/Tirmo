import assert from 'node:assert/strict';
import {getDoc,doc} from 'firebase/firestore/lite';
import {BackendIdentity,backendConfig,SERVER_TIME} from '../server/firebaseRest';
import {BookingDatabase} from '../server/firestoreClient';
if(process.env.GCLOUD_PROJECT!=='demo-salonbook-security'||!process.env.FIRESTORE_EMULATOR_HOST||!process.env.FIREBASE_AUTH_EMULATOR_HOST||process.env.SALONBOOK_USE_EMULATORS!=='true')throw Error('Emulator only');
const db=new BookingDatabase(new BackendIdentity(backendConfig()));
const salonId='guard-concurrency-salon',date='2099-01-02';
let queried!:()=>void,resume!:()=>void;
const firstRead=new Promise<void>(r=>queried=r),pause=new Promise<void>(r=>resume=r);
let attempts=0;
const first=db.runTransaction(async tx=>{
 attempts++;
 await tx.lockDay(salonId,date);
 await tx.get('bookings','guard-probe-first');
 const rows=await tx.queryBookings(salonId,date);
 if(attempts===1){queried();await pause;}
 if(rows.length)return 'conflict';
 tx.create('bookings','guard-probe-first',{id:'guard-probe-first',salonId,appointmentDate:date,status:'pending',createdAt:SERVER_TIME});
 return 'created';
});
let timeout:ReturnType<typeof setTimeout>;
try {
 await Promise.race([firstRead,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Guard query did not finish')),15000);}),first.then(()=>{throw Error('First transaction did not pause');})]);
 clearTimeout(timeout!);
 // Insert a legacy-shaped booking with no slotLocks after the first query.
 await db.runTransaction(async tx=>{
  await tx.lockDay(salonId,date);
  await tx.get('bookings','guard-probe-legacy');
  tx.create('bookings','guard-probe-legacy',{id:'guard-probe-legacy',salonId,appointmentDate:date,status:'confirmed',staffId:'staff-1',appointmentTime:'10:00',totalDurationMinutes:60,createdAt:SERVER_TIME});
 });
 resume();
 assert.equal(await first,'conflict');
 assert.ok(attempts>=2,'Day guard must force a fresh query after a concurrent write');
 assert.equal((await getDoc(doc(db.db,'bookings','guard-probe-first'))).exists(),false);
 console.log('PASS: concurrent legacy insertion invalidates the first query; retry observes it and prevents another booking.');
}finally{clearTimeout(timeout!);resume();await db.close();}
