import {config as loadEnv} from 'dotenv';
import {BackendIdentity,backendConfig} from '../server/firebaseRest';
import {BookingDatabase} from '../server/firestoreClient';
loadEnv({path:'.env.local',quiet:true});loadEnv({quiet:true});
const config=backendConfig();
let stage='backend-login';
const db=new BookingDatabase(new BackendIdentity(config));
try {
 await db.runTransaction(async tx=>{
  stage='day-guard-read';await tx.lockDay('booking-backend-access-check','2099-01-01');
  stage='salon-read';await tx.get('salons','booking-backend-access-check');
  stage='booking-read';await tx.get('bookings','booking-backend-access-check');
  stage='slot-read';await tx.get('slotLocks','booking-backend-access-check');
  stage='admin-read';await tx.get('admins','booking-backend-access-check');
  stage='booking-query';await tx.queryBookings('booking-backend-access-check','2099-01-01');
  stage='version-verification';
 });
 console.log(`OK: ${config.projectId}/${config.databaseId} bazasında SDK ilə oxuma, sorğu və transaction versiya yoxlaması keçdi. Heç bir sənəd yaradılmadı/dəyişdirilmədi.`);
} catch(e) {
 const code=typeof e==='object'&&e!==null&&'code' in e?String(e.code):'UNKNOWN_ERROR';
 console.error(`Backend yoxlaması alınmadı. Mərhələ: ${stage}; kod: ${code}. Yeni Rules-un doğru bazada yayımlandığını, bookingDays qaydasını və aktiv backend markerini yoxlayın. Məxfi dəyərləri paylaşmayın.`);
 process.exitCode=1;
}

finally { await db.close(); }
