import test from 'node:test';
import assert from 'node:assert/strict';
import {displayCalendarMonth,displayDate,displayDateParts} from './displayDate';
import {formatIsoDateAz} from './availability';
import {i18n,formatClock,formatLegacyDateLabel} from '../i18n/core';
test('display dates follow each selected locale with complete month/weekday names and Baku rollover',async()=>{
 const names={az:['Noyabr','Çərşənbə'],en:['November','Wednesday'],ru:['ноября','среда'],tr:['Kasım','Çarşamba']};
 for(const [lang,[month,weekday]] of Object.entries(names)){
  await i18n.changeLanguage(lang);
  const label=formatIsoDateAz('2026-11-18').longLabel;
  assert.equal(label,`18 ${month} 2026, ${weekday}`);
  assert.equal(displayDate(new Date('2026-11-17T21:00:00Z'),lang),label);
  assert.doesNotMatch(label,/M11|Wed\b/);
  assert.equal(`${formatClock('16:00')}–${formatClock('16:45')}`,'16:00–16:45');
  assert.ok(formatLegacyDateLabel('18 noyabr 2026').includes(month));
 }
 assert.equal(displayDate(new Date('invalid'),'az'),'—');
 assert.equal(displayDateParts(new Date('invalid'),'az'),null);
 await i18n.changeLanguage('az');
});

test('calendar headings use full standalone month names across languages',()=>{
 const azMonths = ['Yanvar','Fevral','Mart','Aprel','May','İyun','İyul','Avqust','Sentyabr','Oktyabr','Noyabr','Dekabr'];
 assert.deepEqual(azMonths.map((_,index)=>displayCalendarMonth(2026,index+1,'az')),azMonths.map(month=>month+' 2026'));
 assert.equal(displayCalendarMonth(2027,1,'ru'),'Январь 2027');
 assert.equal(displayCalendarMonth(2026,12,'en'),'December 2026');
 assert.equal(displayCalendarMonth(2026,12,'tr'),'Aralık 2026');
});
