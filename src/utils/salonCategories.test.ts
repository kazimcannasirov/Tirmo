import test from 'node:test';
import assert from 'node:assert/strict';
import { SALON_CATEGORY_OPTIONS, normalizeSalonCategories, salonClassification, validSalonCategories } from './salonCategories';
import { CATEGORY_OPTIONS, filterAndSortSalons } from './salonFilters';
import { buildNewSalonCreatePayload, buildOwnerSalonUpdatePayload, DEFAULT_WORKING_HOURS, validateSalonStep1 } from './salonRegistration';
import type { Salon, SalonFilterState } from '../types/salon';

test('legacy single categories normalize without mutation and primary category uses the first selection', () => {
  for (const [legacy, expected] of Object.entries({barber:'barber',hair:'womens-hair',nails:'nails',spa:'spa',beauty:'cosmetology'})) {
    const input={category:legacy};assert.deepEqual(normalizeSalonCategories(undefined,input.category),[expected]);assert.deepEqual(input,{category:legacy});
  }
  assert.deepEqual(salonClassification({categories:['nails','womens-hair'],category:'beauty',unisex:true}),{categories:['nails','womens-hair'],category:'nails',categoryLabel:'Manikür və pedikür',unisex:true});
  assert.deepEqual(normalizeSalonCategories(['nails','nails','bad'],'hair'),['nails']);
  assert.deepEqual(normalizeSalonCategories([], 'hair'),['womens-hair']);
  assert.equal(salonClassification({category:'barber',salonType:'both'}).unisex,true);
  assert.equal(salonClassification({category:'barber',salonType:'both',unisex:false}).unisex,false);
});

test('secondary category and independent unisex filter combine with search, location and sorting', () => {
  const base:Salon={id:'base',slug:'base',tenantId:'tenant',ownerUid:'owner',name:'Test',categories:['barber'],unisex:false,description:'Test salon description',phone:'+994501234567',instagramHandle:'',startingPriceAzn:10,todayHours:'09:00 – 20:00',isFeatured:false,coverImageKey:'barberLounge',coverImage:'',galleryImages:[],highlights:[],workingHours:[],staff:[],reviews:[],availableDates:[],availableTimeSlots:[],category:'barber',categoryLabel:'Kişi bərbərxanası',city:'Bakı',district:'Nəsimi',address:'Test küçəsi',tagline:'Peşəkar xidmət',services:[],isOpenNow:true,rating:5,reviewCount:1};const a={...base,id:'a',name:'İşıq',categories:['womens-hair','nails'] as const,unisex:true,startingPriceAzn:50};
  const salons=[{...a,categories:[...a.categories]}, {...a,id:'b',categories:[...a.categories],unisex:false,startingPriceAzn:10}];
  const filters:SalonFilterState={query:'isiq',category:'nails',location:base.city,onlyOpenNow:false,sortBy:'price-asc',unisexOnly:true};
  assert.deepEqual(filterAndSortSalons(salons,filters).map(s=>s.id),['a']);
  assert.deepEqual(filterAndSortSalons(salons,{...filters,unisexOnly:false}).map(s=>s.id),['b','a']);
  assert.equal(filterAndSortSalons(salons,{...filters,category:'spa'}).length,0);
  assert.equal(filterAndSortSalons(salons,{...filters,location:'olmayan yer'}).length,0);
  assert.equal(filterAndSortSalons(salons,{...filters,query:'Manikür'}).length,1);
});

const draft={name:'Test salon',salonType:'barber' as const,categories:['nails','womens-hair'] as ('nails'|'womens-hair')[],unisex:true,tagline:'Peşəkar xidmət',description:'Peşəkar xidmət və rahat məkan.',city:'Bakı' as const,district:'Nəsimi',address:'Test küçəsi 10',businessPhone:'+994501234567',instagramHandle:'',coverImageKey:'barberLounge' as const,workingHours:DEFAULT_WORKING_HOURS,services:[{id:'s',category:'Əsas xidmət',name:'Test xidmət',description:'Keyfiyyətli xidmət',durationMinutes:30,priceAzn:10}]};
test('create and owner update persist chosen categories, keep service categories unchanged, reject malformed selections',()=>{
  for(const result of [buildNewSalonCreatePayload(draft,'owner','salon'),buildOwnerSalonUpdatePayload({...draft,isOpenNow:true},'salon')]){
    assert.deepEqual(result.categories,['nails','womens-hair']);assert.equal(result.category,'nails');assert.equal(result.categoryLabel,'Manikür və pedikür');assert.equal(result.unisex,true);assert.equal(result.services[0].category,'Əsas xidmət');
  }
  for(const value of [[],['bad'],['nails','nails'],Array(9).fill('spa'),null,'nails']){
    assert.equal(validSalonCategories(value),false);
    const invalid={...draft,categories:value as typeof draft.categories};assert.equal(validateSalonStep1(invalid).isValid,false);assert.throws(()=>buildNewSalonCreatePayload(invalid,'owner','salon'));
  }
  assert.equal(CATEGORY_OPTIONS[0].value,'all');assert.equal(CATEGORY_OPTIONS[0].label,'Hamısı');
  assert.equal(validSalonCategories(SALON_CATEGORY_OPTIONS.map(o=>o.value)),true);
});
