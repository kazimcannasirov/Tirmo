import test from 'node:test';
import assert from 'node:assert/strict';
import {serviceDisplayText} from './serviceDisplay';
import {i18n} from '../i18n/core';
import {DATA} from '../i18n/dataValues';
test('built-in service defaults relocalize live while merchant text and canonical storage stay unchanged',async()=>{
 const before=JSON.stringify(DATA);
 try{for(const [lang,label,description]of [['az','Əsas xidmət','Peşəkar salon xidməti.'],['en','General service','Professional salon service.'],['ru','Основная услуга','Профессиональные услуги салона.'],['tr','Temel hizmet','Profesyonel salon hizmeti.']]){
  await i18n.changeLanguage(lang);assert.equal(serviceDisplayText(DATA.d06c0b90642),label);assert.equal(serviceDisplayText(DATA.d5a1bc33d9f),description);assert.equal(serviceDisplayText('Salona özəl saç xidməti'),'Salona özəl saç xidməti');assert.equal(JSON.stringify(DATA),before);
 }}finally{await i18n.changeLanguage('az');}
});
