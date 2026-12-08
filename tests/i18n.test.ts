import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {i18n,tx,activeLocale,initialLanguage,systemText,localizedApiError} from '../src/i18n/core';
import {auditCatalogs,untranslatedStrings} from '../scripts/i18nCheck.mjs';
import {CITY_OPTIONS,DEFAULT_WORKING_HOURS,buildNewSalonCreatePayload,type SalonRegistrationDraft} from '../src/utils/salonRegistration';
import {buildInitialCustomerProfilePayload,parseHashToAppView,appViewToHash} from '../src/utils/customerProfile';
import {salonClassification,salonCategoryLabel} from '../src/utils/salonCategories';
import {formatDurationAz,formatPriceAzn,filterAndSortSalons} from '../src/utils/salonFilters';
import {calculateStaffAvailableSlots,getBakuClock,formatIsoDateAz} from '../src/utils/availability';
import type {Salon} from '../src/types/salon';
const DEMO_SALONS=[{id:'demo',slug:'demo',tenantId:'demo',ownerUid:'owner',category:'barber',categoryLabel:'Kişi bərbərxanası',instagramHandle:'',rating:5,reviewCount:0,startingPriceAzn:30,isOpenNow:true,todayHours:'09:00 – 20:00',isFeatured:false,coverImage:'',galleryImages:[],availableDates:[],availableTimeSlots:[],name:'Original salon',isDemo:true,approvalStatus:'approved',tagline:'Original tagline',description:'Təbii xına və ya boya ilə korreksiya.',city:'Bakı',district:'Səbail',address:'Nizami 48',phone:'+994501234567',coverImageKey:'barberLounge',categories:['barber'],unisex:false,workingHours:DEFAULT_WORKING_HOURS,highlights:[],services:[{id:'service',salonId:'demo',name:'Klassik və ya müasir saç kəsimi',description:'Başın yuyulması, fərdi kəsim, fön və yekun üslublaşdırma daxildir.',category:'Əsas xidmət',durationMinutes:45,priceAzn:30}],staff:[{id:'specialist',salonId:'demo',fullName:'Original specialist',role:'Specialist',experienceYears:5,rating:5}],reviews:[]} as Salon];
import {localizeDemoSalon} from '../src/data/demoTranslations';
import {validateChatBody} from '../server/chat/route';
import {faqReply} from '../server/chat/knowledge';
const languages=['az','en','ru','tr'] as const;
const catalogs=Object.fromEntries(languages.map(l=>[l,JSON.parse(fs.readFileSync(new URL('../src/locales/'+l+'.json',import.meta.url),'utf8'))]));
test.afterEach(async()=>{await i18n.changeLanguage('az');});

test('catalog guard rejects missing, extra, empty and mismatched interpolation; source allowlist is narrow',()=>{
 assert.deepEqual(auditCatalogs(catalogs),[]);
 for(const change of ['missing','extra','empty','variable']){const broken=structuredClone(catalogs);if(change==='missing')delete broken.en.common.language;if(change==='extra')broken.en.common.extra='x';if(change==='empty')broken.en.common.language=' ';if(change==='variable')broken.en.booking.durationCombined='{{wrong}}';assert.ok(auditCatalogs(broken).length>0,change);}
 assert.equal(untranslatedStrings('const a="Randevu təsdiqləndi";','src/components/Example.tsx').length,1);
 assert.equal(untranslatedStrings('const a="Türkçe";','src/components/Example.tsx').length,1);
 assert.equal(untranslatedStrings('const a="Türkçe";','src/components/LanguageSwitcher.tsx').length,0);
});
test('initial language respects saved choice, defaults to Azerbaijani regardless of browser language',()=>{
 const saved=Object.getOwnPropertyDescriptor(globalThis,'window');
 try{for(const [storage,browser,expected]of [['ru','en-US','ru'],[null,'tr-TR','az'],[null,'fr-FR','az'],['invalid','en-US','az']]){Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage:{getItem:()=>storage},navigator:{language:browser}}});assert.equal(initialLanguage(),expected);}
 Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage:{getItem:()=>{throw Error('blocked')}},navigator:{language:'ru-RU'}}});assert.equal(initialLanguage(),'az');
 }finally{if(saved)Object.defineProperty(globalThis,'window',saved);else Reflect.deleteProperty(globalThis,'window');}
});
test('four locales, Russian plural forms, interpolation and unchanged routes',async()=>{
 for(const l of languages){await i18n.changeLanguage(l);assert.equal(activeLocale(),{az:'az-AZ',en:'en-GB',ru:'ru-RU',tr:'tr-TR'}[l]);assert.equal(appViewToHash({name:'directory'}),'#salonlar');assert.deepEqual(parseHashToAppView('#profilim'),{name:'customerProfile'});assert.ok(!tx('booking.durationCombined',{hours:1,minutes:15}).includes('{{'));}
 await i18n.changeLanguage('ru');assert.equal(tx('booking.count',{count:1}),'1 запись');assert.equal(tx('booking.count',{count:2}),'2 записи');assert.equal(tx('booking.count',{count:5}),'5 записей');assert.equal(tx('booking.count',{count:21}),'21 запись');
});
test('storage payload, category keys, canonical days and profile defaults never change with UI language',async()=>{
 const d=DEMO_SALONS[0];const draft:SalonRegistrationDraft={name:d.name,salonType:'barber',categories:['barber','nails'],unisex:true,tagline:d.tagline,description:d.description,city:d.city,district:d.district,address:d.address,businessPhone:d.phone,instagramHandle:d.instagramHandle??'',coverImageKey:d.coverImageKey,workingHours:DEFAULT_WORKING_HOURS,services:d.services};
 const before=buildNewSalonCreatePayload(draft,'owner','stable-id');const profile=buildInitialCustomerProfilePayload({uid:'customer'});const cities=[...CITY_OPTIONS],days=structuredClone(DEFAULT_WORKING_HOURS);
 for(const lang of languages){await i18n.changeLanguage(lang);assert.deepEqual(buildNewSalonCreatePayload(draft,'owner','stable-id'),before);assert.deepEqual(buildInitialCustomerProfilePayload({uid:'customer'}),profile);assert.deepEqual(CITY_OPTIONS,cities);assert.deepEqual(DEFAULT_WORKING_HOURS,days);assert.deepEqual(salonClassification({category:'hair'}).categories,['womens-hair']);assert.equal(salonClassification({category:'hair'}).categoryLabel,'Qadın saç salonu');if(lang==='en')assert.equal(salonCategoryLabel('cosmetology'),'Cosmetology');}
});
test('slot computation and search are language invariant, display dates and prices use Intl',async()=>{
 const d=DEMO_SALONS[0],member={...d.staff[0],isActive:true};const clock=getBakuClock(new Date('2026-11-16T08:15:00Z'));
 const params={member,salonId:d.id,salonWorkingHours:DEFAULT_WORKING_HOURS,dateIso:'2026-11-17',durationMinutes:30,realBookings:[],activeStaffCount:1,bakuClock:clock};const slots=calculateStaffAvailableSlots(params).slots;
 const filters={query:d.name,category:'all' as const,location:'all',onlyOpenNow:false,unisexOnly:false,sortBy:'recommended' as const};
 for(const lang of languages){await i18n.changeLanguage(lang);assert.deepEqual(calculateStaffAvailableSlots(params).slots,slots);assert.equal(formatPriceAzn(49.99),new Intl.NumberFormat(activeLocale(),{style:'currency',currency:'AZN',maximumFractionDigits:2}).format(49.99));assert.ok(!formatDurationAz(75).includes('{{'));assert.deepEqual(filterAndSortSalons([d],filters).map(s=>s.id),[d.id]);}
 await i18n.changeLanguage('en');assert.equal(formatIsoDateAz('2026-11-17').weekdayFull,'Tuesday');await i18n.changeLanguage('ru');assert.equal(formatIsoDateAz('2026-11-17').weekdayFull,'вторник');
});
test('existing errors relocalize, unknown messages retain fallback, user content is not automatically translated',async()=>{
 await i18n.changeLanguage('en');assert.equal(systemText('Salonlarım'),'My salons');assert.equal(localizedApiError('unauthenticated','unrecognized'),'Please sign in.');assert.equal(localizedApiError('new-status','Original diagnostic'),'Original diagnostic');const message=tx('booking.durationCombined',{hours:1,minutes:30});await i18n.changeLanguage('ru');assert.equal(systemText(message),'1 ч 30 мин');const real={...DEMO_SALONS[0],isDemo:false};assert.equal(localizeDemoSalon(real),real);
});
test('demo descriptions and services localize without mutating seed scheduling or real salon data',async()=>{
 const d=DEMO_SALONS[0],before=JSON.stringify(d);await i18n.changeLanguage('en');const localized=localizeDemoSalon(d);assert.notEqual(localized.description,d.description);assert.notEqual(localized.services[0].name,d.services[0].name);assert.equal(localized.name,d.name);assert.deepEqual(localized.workingHours,d.workingHours);assert.deepEqual(localized.services.map(s=>[s.id,s.durationMinutes,s.priceAzn]),d.services.map(s=>[s.id,s.durationMinutes,s.priceAzn]));assert.equal(JSON.stringify(d),before);
});
test('chat accepts optional language without breaking old clients, rejects unsupported values, and FAQ supports all four',()=>{
 const messages=[{role:'user' as const,content:'book'}];assert.deepEqual(validateChatBody({messages}),messages);
 for(const lang of languages){assert.deepEqual(validateChatBody({messages,lang}),messages);const answer=faqReply(messages,lang);assert.equal(answer.language,lang);assert.ok(answer.reply.text.length<=500);assert.ok(answer.reply.text.length>30);}
 for(const lang of ['de',null,42,{},['en']])assert.equal(validateChatBody({messages,lang}),null);
 const tr=faqReply([{role:'user',content:'Nasıl randevu alırım?'}],'tr');assert.equal(tr.language,'tr');assert.ok(tr.reply.text.includes('randevu'));
});

test('legacy generated review dates and times are display-only Intl values',async()=>{
 const {formatClock,formatLegacyDateLabel}=await import('../src/i18n/core');await i18n.changeLanguage('en');assert.equal(formatClock('10:30'),'10:30');assert.equal(formatClock('invalid'),'invalid');assert.equal(formatLegacyDateLabel('3 noyabr 2026'),'3 November 2026');assert.equal(formatLegacyDateLabel('Customer text'),'Customer text');await i18n.changeLanguage('ru');assert.equal(tx('salon.reviewCount',{count:5}),'5 отзывов');
});
