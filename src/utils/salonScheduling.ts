import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import { cancellationNoticeHours } from './cancellationPolicy';
import { validateStaffTimeOff } from './staffTimeOff';
import type {
  SalonService,
  StaffDayKey,
  StaffMember,
  StaffWorkingDay,
  WorkingHoursDay,
} from '../types/salon';
import {
  DEFAULT_WORKING_HOURS,
  clampText,
  computeTodayHoursSummary,
  sanitizeId,
  sanitizeSalonServices,
  sanitizeWorkingHours,
  type SalonServiceDraft,
} from './salonRegistration';

export const STAFF_WEEK_DAYS: Array<{
  dayKey: StaffDayKey;
  dayLabel: string;
  shortLabel: string;
}> = [
  { dayKey: 'mon', dayLabel: DATA.d399ba3fe18, shortLabel: 'B.e' },
  { dayKey: 'tue', dayLabel: DATA.d8e835dbe84, shortLabel: DATA.d25e5c638d7 },
  { dayKey: 'wed', dayLabel: DATA.d477a8e04ec, shortLabel: DATA.d4b65a7b8ad },
  { dayKey: 'thu', dayLabel: DATA.dc6ffe6e3f6, shortLabel: 'C.a' },
  { dayKey: 'fri', dayLabel: DATA.ddd43cdfb02, shortLabel: 'C' },
  { dayKey: 'sat', dayLabel: DATA.d22a9f6c8a6, shortLabel: DATA.dd31ba5006a },
  { dayKey: 'sun', dayLabel: 'Bazar', shortLabel: 'B' },
];

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidTimeHHMM(value: unknown): value is string {
  return typeof value === 'string' && TIME_HHMM_REGEX.test(value.trim());
}

export function timeToMinutes(value: string): number {
  const [h, m] = value.trim().split(':').map(Number);
  return h * 60 + m;
}

function parseHoursPair(hoursStr: string): { start: string; end: string } | null {
  const matches = hoursStr.match(/([01]\d|2[0-3]):[0-5]\d/g);
  if (matches && matches.length >= 2) {
    if (timeToMinutes(matches[0]) < timeToMinutes(matches[1])) {
      return { start: matches[0], end: matches[1] };
    }
  }
  return null;
}

export function createDefaultStaffWeeklySchedule(
  salonWorkingHours?: WorkingHoursDay[]
): StaffWorkingDay[] {
  return STAFF_WEEK_DAYS.map((day, index) => {
    const salonDay = salonWorkingHours?.[index];
    const parsed = salonDay ? parseHoursPair(salonDay.hours) : null;
    const isDayOff = salonDay ? Boolean(salonDay.isClosed) : day.dayKey === 'sun';
    return {
      dayKey: day.dayKey,
      dayLabel: day.dayLabel,
      isDayOff,
      startTime: parsed?.start ?? '09:00',
      endTime: parsed?.end ?? '19:00',
      hasBreak: false,
      breakStart: '13:00',
      breakEnd: '14:00',
    };
  });
}

export function normalizeStaffWeeklySchedule(
  schedule?: StaffWorkingDay[],
  salonWorkingHours?: WorkingHoursDay[]
): StaffWorkingDay[] {
  const defaults = createDefaultStaffWeeklySchedule(salonWorkingHours);
  return defaults.map((defDay, index) => {
    const match =
      schedule?.find((d) => d.dayKey === defDay.dayKey) ?? schedule?.[index];
    if (!match) return defDay;

    const startTime = isValidTimeHHMM(match.startTime)
      ? match.startTime.trim()
      : defDay.startTime;
    const endTime = isValidTimeHHMM(match.endTime)
      ? match.endTime.trim()
      : defDay.endTime;
    const breakStart = isValidTimeHHMM(match.breakStart)
      ? match.breakStart.trim()
      : '13:00';
    const breakEnd = isValidTimeHHMM(match.breakEnd)
      ? match.breakEnd.trim()
      : '14:00';

    return {
      dayKey: defDay.dayKey,
      dayLabel: defDay.dayLabel,
      isDayOff: Boolean(match.isDayOff),
      startTime,
      endTime,
      hasBreak: Boolean(match.hasBreak),
      breakStart,
      breakEnd,
    };
  });
}

export function createEmptyStaffMember(
  salonId: string,
  salonWorkingHours?: WorkingHoursDay[],
  suffix?: string
): StaffMember {
  const idSuffix =
    suffix || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  return {
    id: sanitizeId(`staff-${idSuffix}`),
    salonId: sanitizeId(salonId),
    fullName: '',
    role: '',
    experienceYears: 3,
    rating: 5.0,
    isActive: true,
    allowOutsideSalonHours: false,
    weeklySchedule: createDefaultStaffWeeklySchedule(salonWorkingHours),
  };
}

export interface StaffValidationErrorItem {
  staffId: string;
  fullName?: string;
  role?: string;
  experienceYears?: string;
  schedule?: string;
}

export interface SalonSchedulingValidationResult {
  isValid: boolean;
  servicesError?: string;
  workingHoursError?: string;
  staffErrors: Record<string, StaffValidationErrorItem>;
}

export interface SalonSchedulingUpdateInput {
  cancellationNoticeHours?: number;
  services: SalonServiceDraft[];
  staff: StaffMember[];
  workingHours: WorkingHoursDay[];
}

export function validateStaffMember(
  member: StaffMember
): StaffValidationErrorItem | null {
  const err: StaffValidationErrorItem = { staffId: member.id };
  const fullName = member.fullName.trim();
  const role = member.role.trim();
  const exp = Number(member.experienceYears);

  if (fullName.length < 2 || fullName.length > 80) {
    err.fullName = tx("mySalons.m4a61cd8094");
  }
  if (role.length < 2 || role.length > 80) {
    err.role = tx("mySalons.m7bc7842564");
  }
  if (Number.isNaN(exp) || exp < 0 || exp > 60) {
    err.experienceYears = tx("mySalons.mfa007420ab");
  }

  const schedule = member.weeklySchedule ?? [];
  if (schedule.length !== 7) {
    err.schedule = tx("mySalons.md699164c3a");
  } else {
    const workingDays = schedule.filter((d) => !d.isDayOff);
    if (member.isActive !== false && workingDays.length === 0) {
      err.schedule = tx("mySalons.m93a9cb4176");
    } else {
      for (const day of workingDays) {
        if (!isValidTimeHHMM(day.startTime) || !isValidTimeHHMM(day.endTime)) {
          err.schedule = tx("mySalons.m80616f2a64", {v0: day.dayLabel});
          break;
        }
        const startMin = timeToMinutes(day.startTime);
        const endMin = timeToMinutes(day.endTime);
        if (startMin >= endMin) {
          err.schedule = tx("mySalons.ma0e10cb1b1", {v0: day.dayLabel});
          break;
        }
        if (day.hasBreak) {
          if (
            !isValidTimeHHMM(day.breakStart) ||
            !isValidTimeHHMM(day.breakEnd)
          ) {
            err.schedule = tx("mySalons.m8606cf1660", {v0: day.dayLabel});
            break;
          }
          const bStart = timeToMinutes(day.breakStart);
          const bEnd = timeToMinutes(day.breakEnd);
          if (bStart >= bEnd) {
            err.schedule = tx("mySalons.m9b4ca3735c", {v0: day.dayLabel});
            break;
          }
          if (bStart <= startMin || bEnd >= endMin) {
            err.schedule = tx("mySalons.m99d8c10404", {v0: day.dayLabel});
            break;
          }
        }
      }
    }
  }

  const timeOffError = validateStaffTimeOff(member.timeOff);
  if (timeOffError) err.schedule = timeOffError;

  if (err.fullName || err.role || err.experienceYears || err.schedule) {
    return err;
  }
  return null;
}

export function validateSalonSchedulingDraft(
  input: SalonSchedulingUpdateInput
): SalonSchedulingValidationResult {
  let servicesError: string | undefined;
  let workingHoursError: string | undefined;
  const staffErrors: Record<string, StaffValidationErrorItem> = {};

  if (!Array.isArray(input.services) || input.services.length === 0) {
    servicesError = tx("mySalons.m06e2502988");
  } else if (input.services.length > 20) {
    servicesError = tx("mySalons.m7c9300138f");
  } else {
    const badService = input.services.find(
      (srv) =>
        srv.name.trim().length < 2 ||
        srv.name.trim().length > 100 ||
        srv.category.trim().length < 2 ||
        srv.category.trim().length > 60 ||
        Number(srv.durationMinutes) < 10 ||
        Number(srv.durationMinutes) > 360 ||
        Number(srv.priceAzn) < 1 ||
        Number(srv.priceAzn) > 10000
    );
    if (badService) {
      servicesError =
        tx("mySalons.mb8d8d88926");
    }
  }

  if (!Array.isArray(input.workingHours) || input.workingHours.length === 0) {
    workingHoursError = tx("mySalons.m79a3a6db20");
  } else if (input.workingHours.length > 7) {
    workingHoursError = tx("mySalons.mb95def723b");
  } else if (!input.workingHours.some((d) => !d.isClosed)) {
    workingHoursError = tx("mySalons.m4390944bca");
  } else {
    const badDay = input.workingHours.find(
      (d) =>
        d.dayLabel.trim().length < 2 ||
        (!d.isClosed && d.hours.trim().length < 3)
    );
    if (badDay) {
      workingHoursError =
        tx("mySalons.m0cac57d396");
    }
  }

  if (Array.isArray(input.staff)) {
    if (input.staff.length > 20) {
      staffErrors.__limit = {
        staffId: '__limit',
        schedule: tx("mySalons.m17aec8bcd5"),
      };
    } else {
      for (const member of input.staff) {
        const err = validateStaffMember(member);
        if (err) {
          staffErrors[member.id] = err;
        }
      }
    }
  }

  return {
    isValid:
      !servicesError &&
      !workingHoursError &&
      Object.keys(staffErrors).length === 0,
    servicesError,
    workingHoursError,
    staffErrors,
  };
}

export function sanitizeStaffMembers(
  staff: StaffMember[],
  salonId: string,
  salonWorkingHours?: WorkingHoursDay[]
): StaffMember[] {
  const cleanSalonId = sanitizeId(salonId);
  return staff.slice(0, 20).map((member, index) => {
    const expRaw = Number(member.experienceYears);
    const exp = Number.isNaN(expRaw)
      ? 1
      : Math.max(0, Math.min(60, Math.round(expRaw)));
    const ratingRaw = Number(member.rating);
    const rating = Number.isNaN(ratingRaw)
      ? 5.0
      : Math.max(0, Math.min(5, Math.round(ratingRaw * 10) / 10));

    return {
      id: sanitizeId(member.id || `staff-${index + 1}`),
      salonId: cleanSalonId,
      fullName: clampText(member.fullName, 80),
      ...(member.bio?.trim()?{bio:clampText(member.bio,600)}:{}),
      ...(member.qualifiedServiceIds?.length?{qualifiedServiceIds:member.qualifiedServiceIds}:{}),
      role: clampText(member.role, 80),
      experienceYears: exp,
      rating,
      isActive: member.isActive !== false,
      allowOutsideSalonHours: member.allowOutsideSalonHours === true,
      timeOff: (member.timeOff ?? []).map(entry => ({ id: entry.id, date: entry.date, allDay: entry.allDay, startTime: entry.startTime, endTime: entry.endTime })),
      weeklySchedule: normalizeStaffWeeklySchedule(
        member.weeklySchedule,
        salonWorkingHours
      ),
    };
  });
}

export function computeStartingPriceFromServices(
  services: SalonService[]
): number {
  const active = services.filter((s) => s.isActive !== false);
  const pool = active.length > 0 ? active : services;
  if (pool.length === 0) return 25;
  return pool.reduce(
    (min, s) => (s.priceAzn < min ? s.priceAzn : min),
    pool[0].priceAzn
  );
}

/**
 * Builds the exact Firestore update payload for services, staff, and schedules.
 * Strictly omits ownership, approval, admin, or immutable metadata fields.
 */
export function buildSalonSchedulingUpdatePayload(
  input: SalonSchedulingUpdateInput,
  salonId: string
) {
  const policy = input.cancellationNoticeHours === undefined ? {} : {cancellationNoticeHours:cancellationNoticeHours(input.cancellationNoticeHours)};
  const cleanId = sanitizeId(salonId);
  const cleanHours = sanitizeWorkingHours(
    input.workingHours.length > 0 ? input.workingHours : DEFAULT_WORKING_HOURS
  );
  const cleanServices = sanitizeSalonServices(input.services, cleanId);
  const cleanStaff = sanitizeStaffMembers(input.staff, cleanId, cleanHours);
  const startingPriceAzn = Math.max(
    1,
    computeStartingPriceFromServices(cleanServices)
  );

  return {
    ...policy,
    services: cleanServices,
    staff: cleanStaff,
    workingHours: cleanHours,
    startingPriceAzn,
    todayHours: computeTodayHoursSummary(cleanHours),
  };
}

export function getPublicActiveServices(
  services: SalonService[]
): SalonService[] {
  return services.filter((s) => s.isActive !== false);
}

export function getPublicActiveStaff(staff: StaffMember[]): StaffMember[] {
  return staff.filter((m) => m.isActive !== false);
}

export function summarizeStaffScheduleAz(schedule?: StaffWorkingDay[]): {
  hasSchedule: boolean;
  workingDaysSummary: string;
  breakSummary: string;
  daysOffSummary: string;
} {
  if (!Array.isArray(schedule) || schedule.length === 0) {
    return {
      hasSchedule: false,
      workingDaysSummary: tx("mySalons.md449c06e51"),
      breakSummary: '',
      daysOffSummary: '',
    };
  }

  const workingDays = schedule.filter((d) => !d.isDayOff);
  const dayOffLabels = schedule
    .filter((d) => d.isDayOff)
    .map((d) => {
      const found = STAFF_WEEK_DAYS.find((w) => w.dayKey === d.dayKey);
      return found?.shortLabel ?? d.dayLabel;
    });

  const hoursSet = new Set(
    workingDays.map((d) => `${d.startTime} – ${d.endTime}`)
  );
  const workingShortLabels = workingDays.map((d) => {
    const found = STAFF_WEEK_DAYS.find((w) => w.dayKey === d.dayKey);
    return found?.shortLabel ?? d.dayLabel;
  });

  const workingDaysSummary =
    workingDays.length === 0
      ? tx("mySalons.mee8a4c3647")
      : hoursSet.size === 1
      ? `${workingShortLabels.join(', ')}: ${Array.from(hoursSet)[0]}`
      : tx("mySalons.m183dfba04a", {v0: workingDays.length, v1: workingDays[0].startTime, v2: workingDays[0].endTime});

  const breakDays = workingDays.filter((d) => d.hasBreak);
  const breakSet = new Set(
    breakDays.map((d) => `${d.breakStart} – ${d.breakEnd}`)
  );
  const breakSummary =
    breakDays.length === 0
      ? ''
      : breakSet.size === 1
      ? tx("mySalons.m3dce63afd5", {v0: Array.from(breakSet)[0]})
      : tx("mySalons.m4cd26754c8");

  const daysOffSummary =
    dayOffLabels.length > 0 ? tx("mySalons.m774a3d83d8", {v0: dayOffLabels.join(', ')}) : '';

  return {
    hasSchedule: true,
    workingDaysSummary,
    breakSummary,
    daysOffSummary,
  };
}

export interface StaffShiftOutsideSalonDayInfo {
  dayKey: StaffDayKey;
  dayLabel: string;
  staffHours: string;
  salonHours: string;
}

/**
 * Identifies working days where a staff member's individual schedule starts earlier,
 * ends later, or runs on a day when the salon's public opening hours mark the salon closed.
 * Informational only — never marks a valid staff schedule invalid.
 */
export function findStaffShiftsOutsideSalonHours(
  member: StaffMember,
  salonWorkingHours: WorkingHoursDay[]
): StaffShiftOutsideSalonDayInfo[] {
  if (!Array.isArray(member.weeklySchedule) || member.weeklySchedule.length === 0) {
    return [];
  }
  const results: StaffShiftOutsideSalonDayInfo[] = [];

  for (const day of member.weeklySchedule) {
    if (day.isDayOff) continue;
    if (!isValidTimeHHMM(day.startTime) || !isValidTimeHHMM(day.endTime)) continue;
    const sStart = timeToMinutes(day.startTime);
    const sEnd = timeToMinutes(day.endTime);
    if (sStart >= sEnd) continue;

    const dayMeta = STAFF_WEEK_DAYS.find((d) => d.dayKey === day.dayKey);
    const salonDay = salonWorkingHours.find((wh) => {
      const norm = wh.dayLabel.toLocaleLowerCase('az-AZ').trim();
      if (norm === DATA.d52a3e877dd || norm === DATA.d974cf32ff8) return true;
      return dayMeta
        ? norm === dayMeta.dayLabel.toLocaleLowerCase('az-AZ')
        : false;
    });
    if (!salonDay) continue;

    if (salonDay.isClosed) {
      results.push({
        dayKey: day.dayKey,
        dayLabel: day.dayLabel,
        staffHours: `${day.startTime} – ${day.endTime}`,
        salonHours: tx("mySalons.m208993833f"),
      });
      continue;
    }

    const parsed = parseHoursPair(salonDay.hours);
    if (!parsed) continue;
    const salonStart = timeToMinutes(parsed.start);
    const salonEnd = timeToMinutes(parsed.end);
    if (sStart < salonStart || sEnd > salonEnd) {
      results.push({
        dayKey: day.dayKey,
        dayLabel: day.dayLabel,
        staffHours: `${day.startTime} – ${day.endTime}`,
        salonHours: `${parsed.start} – ${parsed.end}`,
      });
    }
  }

  return results;
}
