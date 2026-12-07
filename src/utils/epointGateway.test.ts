import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {EpointGateway} from '../../server/epoint';
const config={publicKey:'synthetic-public',privateKey:'synthetic-private',publicUrl:'https://tirmo.example'};
test('Epoint signature matches documented SHA1/base64 construction and rejects altered callback',()=>{
 const gateway=new EpointGateway(config);
 const data=Buffer.from(JSON.stringify({order_id:'order',amount:49.99})).toString('base64');
 const signature=createHash('sha1').update(config.privateKey+data+config.privateKey).digest('base64');
 assert.equal(gateway.signature(data),signature);assert.equal(gateway.verify(data,signature).order_id,'order');
 assert.throws(()=>gateway.verify(data+'A',signature));assert.throws(()=>gateway.verify(data,'fake'));
 for(const publicUrl of ['http://tirmo.example','https://user:pass@tirmo.example','https://tirmo.example/path','https://tirmo.example/?secret=x',''])assert.equal(new EpointGateway({...config,publicUrl}).configured(),false);
 assert.equal(new EpointGateway({...config,privateKey:''}).configured(),false);
});
test('Epoint request signs fixed AZN quote; transport failures and unsafe checkout URL fail closed',async()=>{
 let body:any;
 const gateway=new EpointGateway(config,async(url,init)=>{
  assert.equal(url,'https://epoint.az/api/1/request');
  const form=new URLSearchParams(String(init?.body));const data=form.get('data')!;assert.equal(form.get('signature'),gateway.signature(data));
  body=JSON.parse(Buffer.from(data,'base64').toString('utf8'));
  return new Response(JSON.stringify({status:'success',transaction:'synthetic-transaction',redirect_url:'https://checkout.example/pay'}));
 });
 assert.equal((await gateway.create('order-1')).transaction,'synthetic-transaction');
 assert.equal(body.amount,49.99);assert.equal(body.currency,'AZN');assert.equal(body.language,'az');assert.equal(body.order_id,'order-1');
 assert.match(body.success_redirect_url,/^https:\/\/tirmo\.example\//);
 const failed=new EpointGateway(config,async()=>{throw Error('private transport detail')});
 await assert.rejects(failed.create('order'),e=>e instanceof Error&&!e.message.includes('private transport detail'));
 const unsafe=new EpointGateway(config,async()=>new Response(JSON.stringify({status:'success',transaction:'x',redirect_url:'javascript:alert(1)'})));
 await assert.rejects(unsafe.create('order'));
});
