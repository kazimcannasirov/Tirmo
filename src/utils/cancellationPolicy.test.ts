import test from 'node:test';
import assert from 'node:assert/strict';
import { cancellationNoticeHours, cancellationPolicyLabel, customerChangeAllowed } from './cancellationPolicy';

test('legacy defaults and supported notice periods are explicit; invalid inputs rejected',()=>{
 assert.equal(cancellationNoticeHours(undefined),0);
 for (const hours of [0,1,2,6,24]) assert.equal(cancellationNoticeHours(hours),hours);
 for (const value of [null,'2',-1,3,1.5,NaN]) assert.throws(()=>cancellationNoticeHours(value));
 assert.match(cancellationPolicyLabel(2),/ən azı 2 saat/);
 assert.match(cancellationPolicyLabel(0),/məhdudiyyətsiz/);
});
test('Baku deadline allows the exact cutoff and rejects one millisecond later',()=>{
 const booking={appointmentDate:'2099-01-05',appointmentTime:'14:00',cancellationNoticeHours:2};
 const cutoff=Date.parse('2099-01-05T08:00:00Z');
 assert.equal(customerChangeAllowed(booking,cutoff),true);
 assert.equal(customerChangeAllowed(booking,cutoff+1),false);
 assert.equal(customerChangeAllowed(booking,cutoff-1),true);
 assert.equal(customerChangeAllowed({...booking,cancellationNoticeHours:undefined},cutoff+10_000_000),true);
 assert.equal(customerChangeAllowed({...booking,appointmentDate:'invalid'},cutoff),false);
});
