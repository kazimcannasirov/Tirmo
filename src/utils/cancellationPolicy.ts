import { tx } from "../i18n/core";
export const CANCELLATION_NOTICE_HOURS = [0,1,2,6,24] as const;
export function cancellationNoticeHours(value: unknown): number {
  if (value === undefined) return 0;
  if (typeof value !== 'number' || !(CANCELLATION_NOTICE_HOURS as readonly number[]).includes(value)) throw Error(tx("booking.m727e21faf5"));
  return value;
}
export function cancellationPolicyLabel(value: unknown): string {
  const hours = cancellationNoticeHours(value);
  return hours === 0 ? tx("booking.m7d7d67ecc4") :
    tx('booking.noticePolicy', {count:hours});
}
export function customerChangeAllowed(booking: {appointmentDate: string; appointmentTime: string; cancellationNoticeHours?: unknown}, now = Date.now()): boolean {
  const hours = cancellationNoticeHours(booking.cancellationNoticeHours);
  if (!hours) return true;
  const appointment = Date.parse(`${booking.appointmentDate}T${booking.appointmentTime}:00+04:00`);
  return Number.isFinite(appointment) && now <= appointment - hours*3_600_000;
}
