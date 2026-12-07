import test from 'node:test';
import assert from 'node:assert/strict';
import {PhotoMemoryCache} from './photoMemoryCache';
test('photo cache evicts the least recently used data within entry and byte budgets',()=>{
 const cache=new PhotoMemoryCache(40,2);cache.set('a',{x:'1234'});cache.set('b',{x:'1234'});assert.ok(cache.get('a'));cache.set('c',{x:'1234'});assert.equal(cache.get('b'),undefined);assert.ok(cache.get('a'));cache.set('large',{x:'x'.repeat(25)});assert.equal(cache.get('large'),undefined);
 const bytes=new PhotoMemoryCache(16,10);bytes.set('a',{x:'1234'});bytes.set('b',{x:'1234'});assert.equal(bytes.get('a'),undefined);assert.ok(bytes.get('b'));
});
test('photo cache expires and invalidates entries without reviving old timestamps',()=>{
 let now=0;const cache=new PhotoMemoryCache(1024,10,100,()=>now);cache.set('a',{cover:'photo'});now=99;assert.ok(cache.get('a'));now=100;assert.equal(cache.get('a'),undefined);cache.set('a',{cover:'new'});cache.delete('a');assert.equal(cache.get('a'),undefined);
});
