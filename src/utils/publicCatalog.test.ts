import test from 'node:test';
import assert from 'node:assert/strict';
import { publicCatalogSalons } from './publicCatalog';
import type { Salon } from '../types/salon';
const DEMO_SALONS = [{id:'demo-one',isDemo:true},{id:'demo-two',isDemo:true}] as Salon[];
const real={id:'real',slug:'real',name:'Real salon',isDemo:false,approvalStatus:'approved'} as Salon;
test('public discovery requires explicit approval and excludes sample, pending and rejected salons',()=>{
 const rows=[{...real,id:'pending',approvalStatus:'pending' as const},{...real,id:'rejected',approvalStatus:'rejected' as const},{...real,id:'missing',approvalStatus:undefined}, {...real,id:'demo',isDemo:true},...DEMO_SALONS,real];
 assert.deepEqual(publicCatalogSalons(rows).map(s=>s.id),['real']);
 assert.equal(rows.length,DEMO_SALONS.length+5,'does not mutate source list');
});
test('empty catalog stays empty; duplicate ids do not inflate public counts',()=>{
 assert.deepEqual(publicCatalogSalons([]),[]);
 assert.deepEqual(publicCatalogSalons([real,{...real,name:'Duplicate'}]),[real]);
 assert.deepEqual(publicCatalogSalons([{...real,approvalStatus:'pending'},real]),[real]);
});
