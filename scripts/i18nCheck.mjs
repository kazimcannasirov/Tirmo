import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse} from '@babel/parser';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const languages=['az','en','ru','tr'];
export function flatten(value,prefix='',out={}) {
 for(const [key,item]of Object.entries(value)){const full=prefix?prefix+'.'+key:key;if(item&&typeof item==='object'&&!Array.isArray(item))flatten(item,full,out);else out[full]=item;}return out;
}
const variables=value=>[...String(value).matchAll(/{{\s*([\w]+)\s*}}/g)].map(match=>match[1]).sort().join('|');
export function auditCatalogs(catalogs){
 const errors=[],base=flatten(catalogs.az),keys=Object.keys(base).sort();
 for(const language of languages){const actual=flatten(catalogs[language]??{}),actualKeys=Object.keys(actual).sort();
  for(const key of new Set([...keys,...actualKeys])){if(!(key in base))errors.push(language+': extra key '+key);else if(!(key in actual))errors.push(language+': missing key '+key);else if(typeof actual[key]!=='string'||!actual[key].trim())errors.push(language+': empty/non-string '+key);else if(variables(base[key])!==variables(actual[key]))errors.push(language+': interpolation mismatch '+key);}
 }return errors;
}
const allowlist={
 'src/utils/displayDate.ts':{reason:'Explicit localized month/weekday names in the locale-specific ICU fallback table.',values:['Şubat','Mayıs','Ağustos','Eylül','Kasım','Aralık','bazar ertəsi','çərşənbə axşamı','çərşənbə','cümə axşamı','cümə','şənbə','Salı','Çarşamba','Perşembe']},
 'src/i18n/dataValues.ts':{reason:'Canonical persisted values and Azerbaijani parsing tokens. Kept unchanged in every language.',values:null},
 'src/types/salon.ts':{reason:'Firestore CityName union values are storage keys.',values:['Bakı','Gəncə','Sumqayıt']},
 'src/components/EmailRegistrationForm.tsx':{reason:'The city default is the canonical Firestore CityName storage key.',values:['Bakı']},
 'src/utils/emailRegistration.ts':{reason:'Canonical Firestore CityName values used by registration validation.',values:['Bakı','Gəncə','Sumqayıt']},
 'src/components/LanguageSwitcher.tsx':{reason:'Languages are always named in their own language.',values:['Azərbaycanca','Türkçe']},
};
export function untranslatedStrings(source,file){
 if(file.startsWith('src/locales/')||file.startsWith('src/data/')||/\.(?:test|spec)\./.test(file))return [];
 const found=[],allowed=allowlist[file];
 const ast=parse(source,{sourceType:'module',plugins:['typescript',...(file.endsWith('.tsx')?['jsx']:[])]});
 function visit(node){if(!node||typeof node!=='object')return;
  if(['StringLiteral','JSXText','TemplateElement'].includes(node.type)){const value=node.type==='TemplateElement'?node.value.cooked:node.value;
   if(typeof value==='string'&&/[əışçğöüƏİŞÇĞÖÜ]/.test(value)&&!(allowed&&(allowed.values===null||allowed.values.includes(value))))found.push(file+':'+node.loc.start.line+': '+value.trim().slice(0,180));
  }
  for(const [key,value]of Object.entries(node)){if(['loc','comments','leadingComments','trailingComments','innerComments','tokens'].includes(key))continue;if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')visit(value);}
 }visit(ast.program);return found;
}
export function checkProject(projectRoot=root){
 const catalogs=Object.fromEntries(languages.map(l=>[l,JSON.parse(fs.readFileSync(path.join(projectRoot,'src/locales/'+l+'.json'),'utf8'))]));const errors=auditCatalogs(catalogs);
 function walk(directory){for(const entry of fs.readdirSync(directory,{withFileTypes:true})){const full=path.join(directory,entry.name);if(entry.isDirectory())walk(full);else if(/\.tsx?$/.test(entry.name))errors.push(...untranslatedStrings(fs.readFileSync(full,'utf8'),path.relative(projectRoot,full).split(path.sep).join('/')));}}
 walk(path.join(projectRoot,'src'));return {errors,keys:Object.keys(flatten(catalogs.az)).length};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const {errors,keys}=checkProject();if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log(`i18n OK: ${keys} matching non-empty keys in az/en/ru/tr; interpolation and source scan passed.`);
}
