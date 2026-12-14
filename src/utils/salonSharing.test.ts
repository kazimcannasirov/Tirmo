import test from 'node:test';
import assert from 'node:assert/strict';
import {canShareSalon,salonShareUrl,shareAddressKind,salonQrFilename} from './salonSharing';
import {parseHashToAppView} from './customerProfile';
test('sharing links retain base deployment path but remove search/auth and old hashes',()=>{
 assert.equal(salonShareUrl('https://example.com/app/?token=private#profilim','salon-one'),'https://example.com/app/#salon/salon-one');
 const url=salonShareUrl('https://example.com/','əla salon/one?x#hash');assert.deepEqual(parseHashToAppView(new URL(url).hash),{name:'profile',salonSlug:'əla salon/one?x#hash'});
 for(const selection of [{initialStaffId:'staff-one'},{initialServiceId:'service-one'}]){
  const bookingLink=salonShareUrl('https://example.com/app/?token=private#sahib-paneli','salon-one',selection);
  assert.equal(new URL(bookingLink).search,'');
  assert.deepEqual(parseHashToAppView(new URL(bookingLink).hash),{name:'profile',salonSlug:'salon-one',...selection});
 }
 for(const base of ['javascript:alert(1)','data:text/html,test','https://user:pass@example.com/'])assert.throws(()=>salonShareUrl(base,'salon'));
 assert.throws(()=>salonShareUrl('https://example.com/',' '));
});
test('only approved real salons share; old public slugs and stored data stay unchanged',()=>{
 const s={approvalStatus:'approved' as const,isDemo:false,slug:'barber-one'};const before=JSON.stringify(s);assert.equal(canShareSalon(s),true);
 for(const bad of [{...s,isDemo:true},{...s,approvalStatus:'pending' as const},{...s,approvalStatus:undefined},{...s,slug:''}])assert.equal(canShareSalon(bad),false);
 assert.equal(JSON.stringify(s),before);
});
test('local and temporary links are distinguished from permanent domains; download names are safe',()=>{
 for(const url of ['http://localhost:3000','http://192.168.0.197:3000','http://127.0.0.1','http://[::1]','http://172.20.1.1'])assert.equal(shareAddressKind(url),'local');
 assert.equal(shareAddressKind('https://test.trycloudflare.com'),'temporary');assert.equal(shareAddressKind('https://tirmo.example'),'public');assert.equal(shareAddressKind('https://trycloudflare.com.evil.test'),'public');
 assert.ok(!salonQrFilename('../../bad:slug').includes('/'));assert.ok(salonQrFilename('one').endsWith('-QR.png'));
});
