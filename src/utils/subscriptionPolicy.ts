export const TRIAL_DAYS = 14;
export const MONTHLY_PRICE_AZN = 49.99;
export interface SalonSubscription {
  salonId: string; ownerUid: string;
  trialStartedAtIso: string | null; trialEndsAtIso: string | null;
  paidUntilIso: string | null;
}
const stamp = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;
export function subscriptionState(data: SalonSubscription | null, now = Date.now()) {
  if (!data) return {status:'unconfigured' as const,accessUntil:0};
  const trial=stamp(data.trialEndsAtIso),paid=stamp(data.paidUntilIso);
  const accessUntil=Math.max(trial,paid);
  return {status:paid>now?'active' as const:trial>now?'trial' as const:'expired' as const,accessUntil};
}
export function oneCalendarMonthAfter(start: number): number {
  const offset=4*3_600_000;
  const d=new Date(start+offset),day=d.getUTCDate();
  d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);
  const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  d.setUTCDate(Math.min(day,last));return d.getTime()-offset;
}
