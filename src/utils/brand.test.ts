import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BRAND_NAME,STORAGE_KEYS,displayLegacyProfileName} from '../config/brand';
import {readMigratedStorage,LEGACY_STORAGE_KEYS} from './storageMigration';
import {i18n,tx,initialLanguage} from '../i18n/core';
import {salonQrFilename,salonShareUrl} from './salonSharing';
import {BACKUP_SCHEMA_VERSION,BOOKINGS_BACKUP_SCHEMA_VERSION} from './migrationBackup';
import {buildInitialCustomerProfilePayload} from './customerProfile';
function mockStorage(initial:Record<string,string>,blocked=false){const values=new Map(Object.entries(initial));return {values,getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{if(blocked)throw Error('quota');values.set(k,v);},removeItem:(k:string)=>values.delete(k)};}
function withStorage(kind:'localStorage'|'sessionStorage',storage:unknown,run:()=>void){const previous=Object.getOwnPropertyDescriptor(globalThis,kind);try{Object.defineProperty(globalThis,kind,{value:storage,configurable:true});run();}finally{if(previous)Object.defineProperty(globalThis,kind,previous);else Reflect.deleteProperty(globalThis,kind);}}

test('legacy preferences/history/notification keys migrate once and never overwrite a newer choice',()=>{
 for(const [kind,newKey,oldKey,value]of [
  ['local',STORAGE_KEYS.language,LEGACY_STORAGE_KEYS.language,'ru'],
  ['local',STORAGE_KEYS.chatMuted,LEGACY_STORAGE_KEYS.chatMuted,'true'],
  ['session',STORAGE_KEYS.chatGreeted,LEGACY_STORAGE_KEYS.chatGreeted,'true'],
  ['session',STORAGE_KEYS.chatHistory('uid'),LEGACY_STORAGE_KEYS.chatHistory('uid'),'[{"role":"user","content":"original"}]'],
  ['local',STORAGE_KEYS.notifications('uid','owner'),LEGACY_STORAGE_KEYS.notifications('uid','owner'),'["old-event"]'],
 ]as const){const storage=mockStorage({[oldKey]:value});withStorage(kind==='local'?'localStorage':'sessionStorage',storage,()=>{assert.equal(readMigratedStorage(kind,newKey,oldKey),value);assert.equal(storage.getItem(newKey),value);assert.equal(storage.getItem(oldKey),null);storage.setItem(newKey,'new-choice');storage.setItem(oldKey,'stale');assert.equal(readMigratedStorage(kind,newKey,oldKey),'new-choice');});}
});
test('blocked or silent storage never deletes old data and language can use migrated choice',()=>{
 const storage=mockStorage({[LEGACY_STORAGE_KEYS.chatMuted]:'true'},true);withStorage('localStorage',storage,()=>{assert.equal(readMigratedStorage('local',STORAGE_KEYS.chatMuted,LEGACY_STORAGE_KEYS.chatMuted),'true');assert.equal(storage.getItem(LEGACY_STORAGE_KEYS.chatMuted),'true');});
 const silent={...mockStorage({[LEGACY_STORAGE_KEYS.chatMuted]:'true'}),setItem(){}};withStorage('localStorage',silent,()=>{readMigratedStorage('local',STORAGE_KEYS.chatMuted,LEGACY_STORAGE_KEYS.chatMuted);assert.equal(silent.getItem(LEGACY_STORAGE_KEYS.chatMuted),'true');});
 const previous=Object.getOwnPropertyDescriptor(globalThis,'window');try{Object.defineProperty(globalThis,'window',{configurable:true,value:{navigator:{language:'en-GB'}}});const storage=mockStorage({[LEGACY_STORAGE_KEYS.language]:'tr'});withStorage('localStorage',storage,()=>assert.equal(initialLanguage(),'tr'));}finally{if(previous)Object.defineProperty(globalThis,'window',previous);else Reflect.deleteProperty(globalThis,'window');}
});
test('brand in four locales comes from constant; URLs, schema IDs and custom names remain compatible',async()=>{
 try{for(const language of ['az','en','ru','tr']){await i18n.changeLanguage(language);for(const key of ['common.documentTitle','chat.m9855079f2f','footer.me150a50fc4','salon.mf70662d4e6']){const text=tx(key);assert.ok(text.includes(BRAND_NAME),key);assert.ok(!/salonbook|салонбук|салонbook/i.test(text));}}
 assert.equal(BRAND_NAME,'Tirmo');assert.equal(buildInitialCustomerProfilePayload({uid:'new'}).displayName,BRAND_NAME+' Müştərisi');assert.equal(displayLegacyProfileName('SalonBook Müştərisi'),BRAND_NAME+' Müştərisi');assert.equal(displayLegacyProfileName('User-defined name'),'User-defined name');
 assert.equal(salonQrFilename('barber'),BRAND_NAME+'-barber-QR.png');assert.equal(salonShareUrl('https://example.com/','same-slug'),'https://example.com/#salon/same-slug');assert.equal(BACKUP_SCHEMA_VERSION,'salonbook-backup-v1');assert.equal(BOOKINGS_BACKUP_SCHEMA_VERSION,'salonbook-bookings-backup-v1');
 const cfg=JSON.parse(fs.readFileSync('firebase-applet-config.json','utf8'));assert.equal(cfg.projectId,'top-sentry-wd997');assert.equal(cfg.firestoreDatabaseId,'ai-studio-salonbook-8d8e4fef-e69e-4b4b-af28-ef8650a9b76c');assert.equal(JSON.parse(fs.readFileSync('package.json','utf8')).name,'tirmo');assert.equal(JSON.parse(fs.readFileSync('metadata.json','utf8')).name,BRAND_NAME);
 }finally{await i18n.changeLanguage('az');}
});

 test('Tirmo preserves Trimo preferences and prefers the newest brand value',()=>{
 for(const [kind,key,value] of [['local',STORAGE_KEYS.language,'en'],['local',STORAGE_KEYS.chatMuted,'true'],['session',STORAGE_KEYS.chatGreeted,'true'],['session',STORAGE_KEYS.chatHistory('uid'),'[]'],['local',STORAGE_KEYS.notifications('uid','customer'),'["event"]']] as const){
 const old='trimo-'+key.slice(6);const storage=mockStorage({[old]:value});withStorage(kind==='local'?'localStorage':'sessionStorage',storage,()=>{assert.equal(readMigratedStorage(kind,key,'salonbook-unused'),value);assert.equal(storage.getItem(key),value);assert.equal(storage.getItem(old),null);storage.setItem(key,'latest');storage.setItem(old,'stale');assert.equal(readMigratedStorage(kind,key,old),'latest');});
 }
});
