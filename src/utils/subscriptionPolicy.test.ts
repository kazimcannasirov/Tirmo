import test from 'node:test';
import assert from 'node:assert/strict';
import {subscriptionState,oneCalendarMonthAfter,TRIAL_DAYS,MONTHLY_PRICE_AZN,type SalonSubscription} from './subscriptionPolicy';
const at=Date.parse('2026-01-01T00:00:00Z');
const a:SalonSubscription={salonId:'s',ownerUid:'o',trialStartedAtIso:new Date(at).toISOString(),trialEndsAtIso:new Date(at+14*86400000).toISOString(),paidUntilIso:null};
test('trial is exactly 14 days, expires at boundary, and missing access fails closed',()=>{
 assert.equal(TRIAL_DAYS,14);assert.equal(MONTHLY_PRICE_AZN,49.99);
 assert.equal(subscriptionState(null,at).status,'unconfigured');
 assert.equal(subscriptionState(a,at+14*86400000-1).status,'trial');
 assert.equal(subscriptionState(a,at+14*86400000).status,'expired');
 assert.equal(subscriptionState({...a,paidUntilIso:'invalid',trialEndsAtIso:'bad'},at).accessUntil,0);
 assert.equal(subscriptionState({...a,paidUntilIso:new Date(at+30*86400000).toISOString()},at+15*86400000).status,'active');
});
test('calendar month preserves Baku time and clips month-end including leap year',()=>{
 for(const [from,to] of [['2026-01-31T23:30:00+04:00','2026-02-28T23:30:00+04:00'],['2028-01-31T23:30:00+04:00','2028-02-29T23:30:00+04:00'],['2026-12-31T01:00:00+04:00','2027-01-31T01:00:00+04:00']])assert.equal(oneCalendarMonthAfter(Date.parse(from)),Date.parse(to));
});
