/** Display only. Database dates and reservation clocks stay unchanged. */
const LOCALES = {az:'az-AZ',en:'en-GB',ru:'ru-RU',tr:'tr-TR'} as const;
type Language = keyof typeof LOCALES;
const MONTHS: Record<Language, readonly string[]> = {
 az:['yanvar','fevral','mart','aprel','may','iyun','iyul','avqust','sentyabr','oktyabr','noyabr','dekabr'],
 en:['January','February','March','April','May','June','July','August','September','October','November','December'],
 ru:['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'],
 tr:['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'],
};
const WEEKDAYS: Record<Language, readonly string[]> = {
 az:['bazar','bazar ertəsi','çərşənbə axşamı','çərşənbə','cümə axşamı','cümə','şənbə'],
 en:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],
 ru:['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'],
 tr:['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'],
};
const cached = new Map<string,Intl.DateTimeFormat>();
function formatter(lang:Language,options:Intl.DateTimeFormatOptions) {
 const key=lang+JSON.stringify(options);let value=cached.get(key);
 if(!value){value=new Intl.DateTimeFormat(LOCALES[lang],{timeZone:'Asia/Baku',calendar:'gregory',numberingSystem:'latn',...options});cached.set(key,value);}return value;
}
function capitalize(value:string,lang:Language) {return value.charAt(0).toLocaleUpperCase(LOCALES[lang])+value.slice(1);}
const RUSSIAN_MONTH_HEADINGS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
export function displayCalendarMonth(year:number, month:number, language:string):string {
 const lang:Language=Object.hasOwn(LOCALES,language)?language as Language:'az';
 const name=lang==='ru'?RUSSIAN_MONTH_HEADINGS[month-1]:MONTHS[lang][month-1];
 return `${capitalize(name,lang)} ${year}`;
}
export function displayDateParts(value:Date,language:string) {
 const lang:Language=language in LOCALES?language as Language:'az';
 if(!Number.isFinite(value.getTime()))return null;
 const parts=formatter(lang,{year:'numeric',month:'long',day:'numeric',weekday:'long'}).formatToParts(value);
 const get=(type:string)=>parts.find(p=>p.type===type)?.value??'';
 const baku=new Date(value.getTime()+4*3600000);
 const wrongLocale=!formatter(lang,{}).resolvedOptions().locale.toLowerCase().startsWith(lang);
 let monthName=get('month'),weekdayFull=get('weekday');
 // Some mobile ICU builds expose M11/English weekday names for unsupported locales.
 if(wrongLocale||!monthName||/^M\d+$/i.test(monthName))monthName=MONTHS[lang][baku.getUTCMonth()];
 if(wrongLocale||!weekdayFull||(lang!=='en'&&/^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/i.test(weekdayFull)))weekdayFull=WEEKDAYS[lang][baku.getUTCDay()];
 if(lang==='az'||lang==='tr'){monthName=capitalize(monthName,lang);weekdayFull=capitalize(weekdayFull,lang);}
 let monthShort=formatter(lang,{month:'short'}).format(value),weekdayShort=formatter(lang,{weekday:'short'}).format(value);
 if(wrongLocale||/^M\d+$/i.test(monthShort))monthShort=monthName.slice(0,3);
 if(wrongLocale||(lang!=='en'&&/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/i.test(weekdayShort)))weekdayShort=weekdayFull.slice(0,3);
 return {dayNumber:Number(get('day'))||baku.getUTCDate(),year:get('year')||String(baku.getUTCFullYear()),monthName,monthShort,weekdayFull,weekdayShort};
}
export function displayDate(value:Date,language:string,options?:Intl.DateTimeFormatOptions) {
 const p=displayDateParts(value,language);if(!p)return '—';
 const base=`${p.dayNumber} ${options?.month==='short'?p.monthShort:p.monthName}${options?.year===undefined&&options?'':' '+p.year}`;
 const date=base+(options?.weekday||!options?`, ${p.weekdayFull}`:'');
 return options?.hour||options?.timeStyle?date+`, ${formatter(language in LOCALES?language as Language:'az',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(value)}`:date;
}
