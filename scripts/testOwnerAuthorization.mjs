import {spawnSync} from 'node:child_process';
if(process.env.GCLOUD_PROJECT!=='demo-salonbook-security'||!process.env.FIRESTORE_EMULATOR_HOST||!process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Only isolated demo-salonbook-security emulators are allowed.');
for(const file of ['tests/owner-authorization.rules.test.mjs','tests/free-booking.test.mjs','tests/email-registration.integration.test.mjs']){
 const result=spawnSync(process.execPath,['--test',file],{stdio:'inherit',env:process.env});
 if(result.error)throw result.error;if(result.status!==0)process.exit(result.status??1);
}
