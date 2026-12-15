import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ageFromBirthDate,validateEmailRegistration,emailAccountError,type EmailRegistrationInput} from './emailRegistration';
const input:EmailRegistrationInput={displayName:'Aysel Məmmədova',email:'aysel@gmail.com',phone:'+994501234567',age:'15',password:'Tirmo!2026',salonName:'Test Salon',city:'Bakı',district:'Nəsimi',address:'Test street 10',categories:['barber'],businessPhone:'+994501234567',description:'Test salon description',serviceName:'Saç kəsimi',servicePrice:'30',serviceDuration:'45'};
test('registration validates both roles without accepting malformed or unbounded salon data',()=>{
 assert.equal(validateEmailRegistration(input,false),null);assert.equal(validateEmailRegistration(input,true),null);
 for(const patch of [{password:'123'},{phone:'abc'},{phone:'+99450123456'},{email:'invalid'},{email:'aysel@example.com'},{email:'aysel@gmail.com.example.com'},{displayName:''},{displayName:'JAJAJ Məmmədova'},{firstName:'Aysel',lastName:''},{age:'14'},{age:'121'},{age:''}])assert.ok(validateEmailRegistration({...input,...patch},false));
 assert.equal(validateEmailRegistration({...input,email:'aysel@example.com'},false,true),null);
 assert.equal(validateEmailRegistration({...input,age:''},false),'Yaşınızı daxil edin.');
 assert.equal(validateEmailRegistration({...input,age:'14'},false),'15–120 arası yaş seçin.');
 for(const patch of [{categories:[]},{categories:['invalid']},{categories:['barber','barber']},{businessPhone:'+123456789'},{servicePrice:'NaN'},{servicePrice:'0'},{serviceDuration:'3'},{serviceDuration:'45.5'},{district:'a'},{description:'short'}])assert.ok(validateEmailRegistration({...input,...patch} as EmailRegistrationInput,true));
});
test('registration computes exact age and enforces each new password requirement',()=>{
 const today=new Date(2026,11,15);
 assert.equal(ageFromBirthDate('2011-12-15',today),15);
 assert.equal(ageFromBirthDate('2011-12-16',today),14);
 assert.equal(ageFromBirthDate('2010-02-29',today),undefined);
 for(const password of ['A1!aaaa','tirmo!2026','Tirmo!abcd','Tirmo2026','Tirmo 2026'])assert.ok(validateEmailRegistration({...input,password},false));
 assert.equal(validateEmailRegistration({...input,password:''},false,true),null);
});
test('auth error messages avoid leaking account existence in login failures',()=>{
 assert.equal(emailAccountError({code:'auth/user-not-found'}),emailAccountError({code:'auth/wrong-password'}));assert.equal(emailAccountError({code:'auth/invalid-credential'}),emailAccountError({code:'auth/wrong-password'}));assert.ok(emailAccountError({code:'permission-denied'}));
});
