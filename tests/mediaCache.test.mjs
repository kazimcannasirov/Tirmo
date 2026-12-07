import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import {build} from 'esbuild';
async function fixture(){
 const result=await build({entryPoints:[path.resolve('src/services/salonMediaService.ts')],bundle:true,platform:'node',format:'cjs',write:false,plugins:[{name:'isolated-media',setup(b){
 b.onResolve({filter:/^firebase\/firestore$/},()=>({path:'firestore',namespace:'mock'}));b.onResolve({filter:/^\.\.\/firebase$/},()=>({path:'firebase',namespace:'mock'}));b.onResolve({filter:/i18n\/core$/},()=>({path:'i18n',namespace:'mock'}));
 b.onLoad({filter:/.*/,namespace:'mock'},({path:p})=>({contents:p==='firebase'?`export const db={};export const auth=globalThis.auth;`:p==='i18n'?`export const tx=key=>key;`:`export const collection=(...args)=>args.slice(1).join('/');export const doc=(base,...args)=>[base,...args].join('/');export const getDoc=ref=>globalThis.read(ref);export const getDocs=async ref=>({docs:[await globalThis.read(ref)]});export const setDoc=async()=>{};export const deleteDoc=async()=>{};export const serverTimestamp=()=>0;`,loader:'js'}));
 }}]});
 const module={exports:{}};const context={module,exports:module.exports,URL,console,auth:{currentUser:{uid:'first'}},read:async()=>photo('https://example.com/a.jpg'),window:{dispatchEvent(){}},CustomEvent:class{constructor(type,options){this.detail=options.detail;}}};vm.runInNewContext(result.outputFiles[0].text,context);return {api:module.exports,state:context};
}
const photo=src=>({id:'cover',exists:()=>true,data:()=>({src})});
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
test('photo reads deduplicate and never reuse another account cache or late result',async()=>{
 const {api,state}=await fixture();let calls=0;state.read=async()=>{calls++;return photo('https://example.com/a.jpg')};await Promise.all([api.loadSalonPhotos('a'),api.loadSalonPhotos('a')]);assert.equal(calls,1);assert.equal(api.getCachedSalonPhotos('a').cover,'https://example.com/a.jpg');state.auth.currentUser={uid:'second'};assert.equal(api.getCachedSalonPhotos('a'),undefined);
 let release;state.read=()=>new Promise(resolve=>{release=resolve});const pending=api.loadSalonPhotos('private');await tick();state.auth.currentUser={uid:'third'};release(photo('https://example.com/private.jpg'));assert.equal(Object.keys(await pending).length,0);assert.equal(api.getCachedSalonPhotos('private'),undefined);
});
test('a pre-upload read cannot overwrite the new photo or remove a newer in-flight request',async()=>{
 const {api,state}=await fixture();let release;state.read=()=>new Promise(resolve=>{release=resolve});const old=api.loadSalonPhotos('race');await tick();await api.saveSalonPhoto('race','cover','https://example.com/new.jpg');state.read=async()=>photo('https://example.com/new.jpg');const fresh=api.loadSalonPhotos('race');release(photo('https://example.com/old.jpg'));assert.equal((await fresh).cover,'https://example.com/new.jpg');assert.equal((await old).cover,'https://example.com/new.jpg');assert.equal(api.getCachedSalonPhotos('race').cover,'https://example.com/new.jpg');
});
