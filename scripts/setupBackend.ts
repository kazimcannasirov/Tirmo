import { config as loadEnv } from 'dotenv';
import { createInterface } from 'node:readline/promises';
import { stdin,stdout } from 'node:process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync, existsSync } from 'node:fs';
import firebase from '../firebase-applet-config.json';
loadEnv({path:'.env.local',quiet:true});
loadEnv({quiet:true});
if (process.env.BOOKING_BACKEND_UID) throw Error('Backend artıq qurulub. Yenidən hesab yaradılmadı.');
if (process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.SALONBOOK_USE_EMULATORS === 'true') throw Error('Bu komanda real Firebase hesabını qurmaq üçündür; emulator dəyişənlərini söndürün.');
const rl=createInterface({input:stdin,output:stdout});
console.log(`Firebase layihəsi: ${firebase.projectId}\nEmail/Password provayderi əvvəlcə Firebase Console-da aktiv olmalıdır.`);
const email=(await rl.question('Yalnız backend üçün ayrıca idarə etdiyiniz email ünvanı: ')).trim();
if(!email.includes('@')) {rl.close();throw Error('Etibarlı email yazın.');}
const confirmation=(await rl.question('Bu layihədə yeni texniki Auth hesabı yaratmaq üçün YES yazın: ')).trim();rl.close();
if(confirmation!=='YES') {console.log('Ləğv edildi.');process.exit(0);}
const password=randomBytes(32).toString('base64url');
const r=await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${firebase.apiKey}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true}),signal:AbortSignal.timeout(20000)});
const data=await r.json() as {localId?:string;error?:{message?:string}};
if(!r.ok||!data.localId)throw Error(`Hesab yaradılmadı: ${data.error?.message??r.status}. Email/Password provayderini və ünvanın artıq istifadə olunmadığını yoxlayın.`);
const prior=existsSync('.env.local')?readFileSync('.env.local','utf8'):'';
if(prior&&!prior.endsWith('\n'))appendFileSync('.env.local','\n');
appendFileSync('.env.local',`\n# Server-only booking identity. Never copy these values into chat or VITE_ variables.\nBOOKING_BACKEND_EMAIL=${JSON.stringify(email)}\nBOOKING_BACKEND_PASSWORD=${JSON.stringify(password)}\nBOOKING_BACKEND_UID=${JSON.stringify(data.localId)}\n`,{mode:0o600});
console.log(`Gizli məlumatlar yalnız bu kompüterdə .env.local faylına yazıldı.\nFirebase Console → Firestore → ${firebase.firestoreDatabaseId} bazasında aşağıdakı sənədi əl ilə yaradın:\nbookingBackends/${data.localId}\nSahə: enabled; tip: boolean; dəyər: true.\nBu sənəd müştəri və backend tərəfindən yaradıla/dəyişdirilə bilməz.\nSonra eyni üç BOOKING_BACKEND_ dəyişənini AI Studio-nun server Secrets bölməsinə əlavə edin; onları bura göndərməyin.\nBu komanda salonlara və rezervasiyalara toxunmadı.`);
