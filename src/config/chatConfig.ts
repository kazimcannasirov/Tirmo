import { tx } from "../i18n/core";
import type { AppView } from '../types/salon';

// Add only verified platform contacts. Never substitute a salon/customer's contacts.
export const CHAT_CONTACTS = { phone: '', whatsapp: '', email: '' };
export const CHAT_ACTIONS = {
  directory: { get label() { return tx("chat.m336c1d2931"); }, view: { name: 'directory' } },
  register: { get label() { return tx("chat.m776d1595ef"); }, view: { name: 'registerSalon' } },
  profile: { get label() { return tx("chat.mfe1e63ffb9"); }, view: { name: 'customerProfile' } },
  mySalons: { get label() { return tx("chat.mf5a3917218"); }, view: { name: 'mySalons' } },
  login: { get label() { return tx("chat.m2e157a51ec"); }, view: { name: 'login' } },
  about: { get label() { return tx("chat.m4b63cc5b24"); }, view: { name: 'about' } },
} satisfies Record<string, { label: string; view: AppView }>;
export type ChatAction = keyof typeof CHAT_ACTIONS;
export type ChatTurn = { role: 'user' | 'assistant'; content: string };
export interface ChatReply { text: string; actions: ChatAction[]; contact: boolean; source: 'faq' | 'gemini' }
export const CHAT_CHIPS = [tx("chat.mc7679d4531"), tx("chat.m8fc602d6c3"), tx("chat.m39ddd99543"), tx("chat.mc4f8583df4"), tx("chat.m546102c6a5")];
export function isChatAction(value: unknown): value is ChatAction {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CHAT_ACTIONS, value);
}
export function chatContactLinks() {
  const result: Array<{label:string;href:string}> = [];
  if (/^\+\d{8,15}$/.test(CHAT_CONTACTS.phone)) result.push({label:tx("chat.mf0241ebaa8"),href:'tel:'+CHAT_CONTACTS.phone});
  if (/^\+?\d{8,15}$/.test(CHAT_CONTACTS.whatsapp)) result.push({label:'WhatsApp',href:'https://wa.me/'+CHAT_CONTACTS.whatsapp.replace('+','')});
  if (/^[a-zA-Z0-9._+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(CHAT_CONTACTS.email)) result.push({label:tx("chat.m5c5ac9c58d"),href:'mailto:'+CHAT_CONTACTS.email});
  return result;
}
