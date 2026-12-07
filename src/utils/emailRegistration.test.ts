import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateEmailRegistration,emailAccountError,type EmailRegistrationInput} from './emailRegistration';
const input:EmailRegistrationInput={displayName:'Test User',email:'test@example.com',phone:'+994501234567',password:'long-password',salonName:'Test Salon',city:'Bakı',district:'Nəsimi',address:'Test street 10',categories:['barber'],businessPhone:'+994501234567',description:'Test salon description',serviceName:'Saç kəsimi',servicePrice:'30',serviceDuration:'45'};
test('registration validates both roles without accepting malformed or unbounded salon data',()=>{
 assert.equal(validateEmailRegistration(input,false),null);assert.equal(validateEmailRegistration(input,true),null);
 for(const patch of [{password:'123'},{phone:'abc'},{email:'invalid'},{displayName:''}])assert.ok(validateEmailRegistration({...input,...patch},false));
 for(const patch of [{categories:[]},{categories:['invalid']},{categories:['barber','barber']},{businessPhone:'+123456789'},{servicePrice:'NaN'},{servicePrice:'0'},{serviceDuration:'3'},{serviceDuration:'45.5'},{district:'a'},{description:'short'}])assert.ok(validateEmailRegistration({...input,...patch} as EmailRegistrationInput,true));
});
test('auth error messages avoid leaking account existence in login failures',()=>{
 assert.equal(emailAccountError({code:'auth/user-not-found'}),emailAccountError({code:'auth/wrong-password'}));assert.equal(emailAccountError({code:'auth/invalid-credential'}),emailAccountError({code:'auth/wrong-password'}));assert.ok(emailAccountError({code:'permission-denied'}));
});
