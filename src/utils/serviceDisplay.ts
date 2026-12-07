import {DATA} from '../i18n/dataValues';
import {tx} from '../i18n/core';
/** Localize canonical app defaults only. Merchant-authored service text stays verbatim. */
export function serviceDisplayText(value:string|null|undefined):string {
 if(value===DATA.d06c0b90642)return tx('common.m06c0b90642');
 if(value===DATA.d5a1bc33d9f)return tx('common.serviceDefaultDescription');
 return value??'';
}
