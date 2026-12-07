import {displayDate,displayDateParts} from '../utils/displayDate';
import {BRAND_NAME,STORAGE_KEYS,displayBrandText} from '../config/brand';
import {readMigratedStorage,LEGACY_STORAGE_KEYS} from '../utils/storageMigration';
import i18next from 'i18next';
import az from '../locales/az.json';
import en from '../locales/en.json';
import ru from '../locales/ru.json';
import tr from '../locales/tr.json';

export const LANGUAGES = ['az', 'en', 'ru', 'tr'] as const;
export type Language = typeof LANGUAGES[number];
export const LOCALES: Record<Language, string> = {az:'az-AZ', en:'en-GB', ru:'ru-RU', tr:'tr-TR'};
export function validLanguage(value: unknown): value is Language { return LANGUAGES.includes(value as Language); }
export function initialLanguage(): Language {
  if (typeof window === 'undefined') return 'az';
  try { const saved = readMigratedStorage('local',STORAGE_KEYS.language,LEGACY_STORAGE_KEYS.language); if (validLanguage(saved)) return saved; } catch { /* Storage may be disabled. */ }
  const detected = window.navigator.language?.split('-')[0].toLowerCase();
  return validLanguage(detected) ? detected : 'az';
}
export const i18n = i18next.createInstance();
void i18n.init({resources:{az:{translation:az},en:{translation:en},ru:{translation:ru},tr:{translation:tr}},lng:initialLanguage(),fallbackLng:'az',supportedLngs:LANGUAGES,initAsync:false,interpolation:{escapeValue:false,defaultVariables:{brand:BRAND_NAME}},returnNull:false,saveMissing:true,missingKeyHandler:(_languages,_namespace,key)=>{if(typeof window!=='undefined'&&(import.meta as ImportMeta & {env?:{DEV?:boolean}}).env?.DEV)console.warn('['+BRAND_NAME+' i18n] Missing key:',key);}});
export function tx(key: string, variables?: Record<string, unknown>): string { return String(i18n.t(key, variables ?? {})); }
export function activeLanguage(): Language { return validLanguage(i18n.language) ? i18n.language : 'az'; }
export function activeLocale(): string { return LOCALES[activeLanguage()]; }
const reverse = new Map<string,string>();
const patterns: Array<{key:string;regex:RegExp;variables:string[]}> = [];
const escapeRegex=(value:string)=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
for (const catalog of [az,en,ru,tr]) for (const [section,entries] of Object.entries(catalog)) for (const [key,value] of Object.entries(entries)) {
 if(typeof value!=='string')continue;
 const displayValue=value.replaceAll('{{brand}}',BRAND_NAME);
 if(!displayValue.includes('{{'))reverse.set(displayValue,section+'.'+key);
 else {const variables:string[]=[];let source='',last=0;for(const match of displayValue.matchAll(/{{\s*(\w+)\s*}}/g)){source+=escapeRegex(displayValue.slice(last,match.index))+'(.*?)';last=match.index!+match[0].length;variables.push(match[1]);}source+=escapeRegex(displayValue.slice(last));if(variables.length)patterns.push({key:section+'.'+key,regex:new RegExp('^'+source+'$','u'),variables});}
}
patterns.sort((a,b)=>b.regex.source.replace(/\(\.\*\?\)/g,'').length-a.regex.source.replace(/\(\.\*\?\)/g,'').length);
const displayCache = new Map<string,string>();
/** Translate only system-generated labels/errors, never salon/customer supplied content. */
export function systemText(value: unknown): string {
 const text=displayBrandText(String(value??'')),cacheKey=activeLanguage()+':'+text;
 if(displayCache.has(cacheKey))return displayCache.get(cacheKey)!;
 let result=text;const key=reverse.get(text);
 if(key)result=tx(key);
 else if(text.length<=4000){for(const pattern of patterns){const match=pattern.regex.exec(text);if(match){result=tx(pattern.key,Object.fromEntries(pattern.variables.map((name,index)=>[name,match[index+1]])));break;}}
 // Legacy working-hour ranges keep their stored labels; translate each display endpoint only.
 if(result===text&&text.includes(' – ')){const parts=text.split(' – ');if(parts.length===2&&parts.every(part=>reverse.has(part)))result=parts.map(part=>tx(reverse.get(part)!)).join(' – ');}
 }
 if(displayCache.size>2000)displayCache.clear();displayCache.set(cacheKey,result);return result;
}
export function localizedApiError(status:string|undefined,message:string|undefined):string {
 const localized=message?systemText(message):'';if(message&&localized!==message)return localized;
 const key='errors.'+String(status??'');return i18n.exists(key)?tx(key):(message??tx('booking.m594025ad88'));
}
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {return new Intl.NumberFormat(activeLocale(),options).format(value);}
export function formatMoney(value: number): string {return new Intl.NumberFormat(activeLocale(),{style:'currency',currency:'AZN',maximumFractionDigits:2}).format(value);}
export function formatDate(value: Date, options?: Intl.DateTimeFormatOptions): string {return displayDate(value,activeLanguage(),options);}
function syncLanguage() {
  if (typeof document === 'undefined') return;
  const lang=activeLanguage();document.documentElement.lang=lang;document.title=tx('common.documentTitle');
  const description=tx('common.documentDescription');
  document.querySelector('meta[name="description"]')?.setAttribute('content',description);
  document.querySelector('meta[property="og:title"]')?.setAttribute('content',document.title);
  document.querySelector('meta[property="og:description"]')?.setAttribute('content',description);
  try { window.localStorage.setItem(STORAGE_KEYS.language,lang); } catch { /* Keep in-memory selection. */ }
}
i18n.on('languageChanged',syncLanguage);syncLanguage();
export function setLanguage(lang: Language) {return i18n.changeLanguage(lang);}

export function formatClock(input:string|null|undefined):string {
 const value=input??'';
 if(/([0-2]\d:[0-5]\d)\s*[–—-]\s*([0-2]\d:[0-5]\d)/.test(value))return value.replace(/([0-2]\d:[0-5]\d)\s*[–—-]\s*([0-2]\d:[0-5]\d)/g,'$1–$2');
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return value;
 const [hour,minute]=value.split(':').map(Number);
 return new Intl.DateTimeFormat(activeLocale(),{timeZone:'UTC',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(Date.UTC(2026,0,1,hour,minute)));
}
/** Display old generated review dates without rewriting Firestore's dateLabel field. */
export function formatLegacyDateLabel(value:string):string {
 const match=/^(\d{1,2})\s+([\p{L}.]+)\s+(\d{4})$/u.exec(value.trim());if(!match)return value;
 const months=Array.from({length:12},(_,index)=>displayDateParts(new Date(Date.UTC(2026,index,1,12)),'az')!.monthName.toLocaleLowerCase('az-AZ'));
 const month=months.indexOf(match[2].toLocaleLowerCase('az-AZ'));if(month<0)return value;
 return formatDate(new Date(Date.UTC(Number(match[3]),month,Number(match[1]),12)),{day:'numeric',month:'long',year:'numeric'});
}
