import {DATA} from '../i18n/dataValues.ts';
export const BRAND_NAME = 'Tirmo';
export const BRAND_STORAGE_PREFIX = BRAND_NAME.toLowerCase();
export const STORAGE_KEYS = {
 language: `${BRAND_STORAGE_PREFIX}-lang`,
 chatMuted: `${BRAND_STORAGE_PREFIX}-chat-muted`,
 chatGreeted: `${BRAND_STORAGE_PREFIX}-chat-greeted`,
 chatHistory: (scope:string)=>`${BRAND_STORAGE_PREFIX}-chat-history:${scope}`,
 notifications: (uid:string,scope:'owner'|'customer')=>`${BRAND_STORAGE_PREFIX}-notifications:v1:${scope}:${encodeURIComponent(uid)}`,
};
/** Only for system-generated legacy text, never merchant-authored names/descriptions. */
export function displayBrandText(value:string):string {return value.replace(/\b(?:salonbook|trimo)\b/gi,BRAND_NAME);}
export function displayLegacyProfileName(value:string):string {
 return ([DATA.d9167f4b20e,DATA.d20b5d7376c,DATA.d9167f4b20e.replace('SalonBook','Trimo'),DATA.d20b5d7376c.replace('SalonBook','Trimo')] as readonly string[]).includes(value)?displayBrandText(value):value;
}
