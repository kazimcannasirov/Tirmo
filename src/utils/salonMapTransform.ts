import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import type { StaffDayKey, WorkingHoursDay } from '../types/salon';
import { STAFF_WEEK_DAYS } from './salonScheduling';

export const VALID_FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
export const STRICT_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const SALON_HOURS_RANGE_REGEX =
  /^\s*((?:[01]\d|2[0-3]):[0-5]\d)\s*[-–—]\s*((?:[01]\d|2[0-3]):[0-5]\d)\s*$/;

export const MAX_TRANSFORM_SERVICES = 20;
export const MAX_TRANSFORM_STAFF = 20;
export const MIN_SERVICE_DURATION_MINUTES = 10;
export const MAX_SERVICE_DURATION_MINUTES = 240;
export const MIN_SERVICE_PRICE_AZN = 1;
export const MAX_SERVICE_PRICE_AZN = 10000;

export interface SalonServiceMapEntry {
  id: string;
  salonId: string;
  category: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceAzn: number;
  isActive: boolean;
}

export interface StaffDayScheduleMinutes {
  dayKey: StaffDayKey;
  isDayOff: boolean;
  startMin: number;
  endMin: number;
  hasBreak: boolean;
  breakStartMin: number;
  breakEndMin: number;
}

export type StaffScheduleByDay = Record<StaffDayKey, StaffDayScheduleMinutes>;

export interface StaffMemberMapEntry {
  id: string;
  salonId: string;
  fullName: string;
  role: string;
  experienceYears: number;
  rating: number;
  isActive: boolean;
  allowOutsideSalonHours: boolean;
  qualifiedServiceIds: string[];
  scheduleByDay: StaffScheduleByDay;
}

export type TransformIssueSeverity = 'error' | 'warning';

export type TransformIssueCode =
  | 'INVALID_SALON_ID'
  | 'MISSING_SERVICES'
  | 'EMPTY_SERVICES'
  | 'TOO_MANY_SERVICES'
  | 'INVALID_SERVICE_ENTRY'
  | 'MISSING_SERVICE_ID'
  | 'INVALID_SERVICE_ID'
  | 'DUPLICATE_SERVICE_ID'
  | 'SERVICE_SALON_ID_MISMATCH'
  | 'INVALID_SERVICE_NAME'
  | 'INVALID_SERVICE_DURATION'
  | 'INVALID_SERVICE_PRICE'
  | 'INVALID_SERVICE_ACTIVE_FLAG'
  | 'NO_ACTIVE_SERVICES'
  | 'INVALID_STAFF_LIST'
  | 'TOO_MANY_STAFF'
  | 'INVALID_STAFF_ENTRY'
  | 'MISSING_STAFF_ID'
  | 'INVALID_STAFF_ID'
  | 'DUPLICATE_STAFF_ID'
  | 'STAFF_SALON_ID_MISMATCH'
  | 'INVALID_STAFF_NAME'
  | 'INVALID_STAFF_ROLE'
  | 'INVALID_STAFF_EXPERIENCE'
  | 'INVALID_STAFF_RATING'
  | 'INVALID_STAFF_ACTIVE_FLAG'
  | 'INVALID_OUTSIDE_HOURS_FLAG'
  | 'INVALID_QUALIFIED_SERVICE_IDS'
  | 'DUPLICATE_QUALIFIED_SERVICE_ID'
  | 'UNKNOWN_QUALIFIED_SERVICE_ID'
  | 'NO_ACTIVE_QUALIFIED_SERVICES'
  | 'MISSING_STAFF_SCHEDULE'
  | 'INVALID_STAFF_SCHEDULE_LENGTH'
  | 'INVALID_SCHEDULE_DAY_KEY'
  | 'DUPLICATE_SCHEDULE_DAY'
  | 'MISSING_SCHEDULE_DAY'
  | 'CONFLICTING_DAY_LABEL_AND_KEY'
  | 'INVALID_DAY_OFF_FLAG'
  | 'INVALID_WORK_TIME_FORMAT'
  | 'INVALID_WORK_TIME_ORDER'
  | 'INVALID_BREAK_FLAG'
  | 'INVALID_BREAK_TIME_FORMAT'
  | 'INVALID_BREAK_TIME_ORDER'
  | 'BREAK_OUTSIDE_SHIFT'
  | 'BREAK_IGNORED_ON_DAY_OFF'
  | 'ACTIVE_STAFF_NO_WORKING_DAYS'
  | 'MISSING_SALON_WORKING_HOURS'
  | 'CONFLICTING_SALON_WORKING_HOURS'
  | 'AMBIGUOUS_SALON_WORKING_HOURS'
  | 'INCOMPLETE_SALON_WORKING_HOURS'
  | 'STAFF_SHIFT_EXCEEDS_SALON_HOURS';

export interface TransformValidationIssue {
  severity: TransformIssueSeverity;
  code: TransformIssueCode;
  path: string;
  message: string;
}

export interface ServicesMapTransformResult {
  isValid: boolean;
  servicesById: Record<string, SalonServiceMapEntry>;
  issues: TransformValidationIssue[];
  errors: TransformValidationIssue[];
  warnings: TransformValidationIssue[];
}

export interface ScheduleTransformResult {
  isValid: boolean;
  scheduleByDay: StaffScheduleByDay | null;
  issues: TransformValidationIssue[];
  errors: TransformValidationIssue[];
  warnings: TransformValidationIssue[];
}

export interface StaffMapTransformResult {
  isValid: boolean;
  staffById: Record<string, StaffMemberMapEntry>;
  issues: TransformValidationIssue[];
  errors: TransformValidationIssue[];
  warnings: TransformValidationIssue[];
}

export interface SalonWorkingHoursMapResult {
  isValid: boolean;
  salonScheduleByDay: StaffScheduleByDay | null;
  issues: TransformValidationIssue[];
  errors: TransformValidationIssue[];
  warnings: TransformValidationIssue[];
}

export interface SalonMapTransformResult {
  isValid: boolean;
  requiresManualReview: boolean;
  salonId: string;
  servicesById: Record<string, SalonServiceMapEntry>;
  staffById: Record<string, StaffMemberMapEntry>;
  salonScheduleByDay: StaffScheduleByDay | null;
  issues: TransformValidationIssue[];
  errors: TransformValidationIssue[];
  warnings: TransformValidationIssue[];
}

export interface NormalizeScheduleOptions {
  pathPrefix?: string;
  requireWorkingDayForActiveStaff?: boolean;
  isStaffActive?: boolean;
  salonScheduleByDay?: StaffScheduleByDay | null;
  allowSalonScheduleFallback?: boolean;
  enforceStaffWithinSalonHours?: boolean;
}

export interface TransformStaffOptions {
  salonId: string;
  servicesById: Record<string, SalonServiceMapEntry>;
  salonScheduleByDay?: StaffScheduleByDay | null;
  salonAllowOutsideSalonHours?: boolean;
  allowSalonScheduleFallback?: boolean;
  enforceStaffWithinSalonHours?: boolean;
}

export interface TransformSalonOptions {
  allowSalonScheduleFallback?: boolean;
  enforceStaffWithinSalonHours?: boolean;
}

const VALID_DAY_KEYS: StaffDayKey[] = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function splitIssues(issues: TransformValidationIssue[]) {
  return {
    errors: issues.filter((i) => i.severity === 'error'),
    warnings: issues.filter((i) => i.severity === 'warning'),
  };
}

export function parseStrictHHMMToMinutes(value: unknown): number | null {
  if (typeof value !== 'string' || !STRICT_HHMM_REGEX.test(value)) {
    return null;
  }
  const [hhStr, mmStr] = value.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  return hh * 60 + mm;
}

function resolveDayKeysFromWorkingHoursLabel(dayLabel: string): StaffDayKey[] {
  const normalized = dayLabel.toLocaleLowerCase('az-AZ').trim();
  if (!normalized) return [];

  if (normalized === DATA.d52a3e877dd || normalized === DATA.d974cf32ff8) {
    return [...VALID_DAY_KEYS];
  }

  const exactMatch = STAFF_WEEK_DAYS.find(
    (d) => d.dayLabel.toLocaleLowerCase('az-AZ') === normalized
  );
  if (exactMatch) {
    return [exactMatch.dayKey];
  }

  const rangeParts = normalized.split(/[-–—]/).map((p) => p.trim());
  if (rangeParts.length === 2) {
    const startIdx = STAFF_WEEK_DAYS.findIndex(
      (d) => d.dayLabel.toLocaleLowerCase('az-AZ') === rangeParts[0]
    );
    const endIdx = STAFF_WEEK_DAYS.findIndex(
      (d) => d.dayLabel.toLocaleLowerCase('az-AZ') === rangeParts[1]
    );
    if (startIdx >= 0 && endIdx >= 0) {
      if (startIdx <= endIdx) {
        return STAFF_WEEK_DAYS.slice(startIdx, endIdx + 1).map((d) => d.dayKey);
      }
      return [
        ...STAFF_WEEK_DAYS.slice(startIdx),
        ...STAFF_WEEK_DAYS.slice(0, endIdx + 1),
      ].map((d) => d.dayKey);
    }
  }

  return [];
}

/**
 * Strictly parses a salon's workingHours[] array into a canonical 7-day numeric minute map.
 * Never invents missing days or parses ambiguous free-text hours.
 */
export function parseSalonWorkingHoursToDayMap(
  workingHours: unknown
): SalonWorkingHoursMapResult {
  const issues: TransformValidationIssue[] = [];

  if (!Array.isArray(workingHours) || workingHours.length === 0) {
    issues.push({
      severity: 'error',
      code: 'MISSING_SALON_WORKING_HOURS',
      path: 'workingHours',
      message: tx("admin.m07d945ed53"),
    });
    const { errors, warnings } = splitIssues(issues);
    return { isValid: false, salonScheduleByDay: null, issues, errors, warnings };
  }

  const resolved: Partial<StaffScheduleByDay> = {};

  workingHours.forEach((rawDay, idx) => {
    const path = `workingHours[${idx}]`;
    if (!isRecord(rawDay)) {
      issues.push({
        severity: 'error',
        code: 'AMBIGUOUS_SALON_WORKING_HOURS',
        path,
        message: tx("admin.mfb2538ce84"),
      });
      return;
    }

    const dayLabel = typeof rawDay.dayLabel === 'string' ? rawDay.dayLabel : '';
    const targetKeys = resolveDayKeysFromWorkingHoursLabel(dayLabel);
    if (targetKeys.length === 0) {
      issues.push({
        severity: 'error',
        code: 'AMBIGUOUS_SALON_WORKING_HOURS',
        path: `${path}.dayLabel`,
        message: tx("admin.m534570ed16", {v0: dayLabel}),
      });
      return;
    }

    if (
      rawDay.isClosed !== undefined &&
      typeof rawDay.isClosed !== 'boolean'
    ) {
      issues.push({
        severity: 'error',
        code: 'INVALID_DAY_OFF_FLAG',
        path: `${path}.isClosed`,
        message: tx("admin.m11cb65f5c4"),
      });
      return;
    }

    const isClosed = rawDay.isClosed === true;
    let entryTemplate: Omit<StaffDayScheduleMinutes, 'dayKey'>;

    if (isClosed) {
      entryTemplate = {
        isDayOff: true,
        startMin: 0,
        endMin: 0,
        hasBreak: false,
        breakStartMin: 0,
        breakEndMin: 0,
      };
    } else {
      const hoursStr = typeof rawDay.hours === 'string' ? rawDay.hours : '';
      const match = hoursStr.match(SALON_HOURS_RANGE_REGEX);
      if (!match) {
        issues.push({
          severity: 'error',
          code: 'AMBIGUOUS_SALON_WORKING_HOURS',
          path: `${path}.hours`,
          message: tx("admin.m6d1e2834c2", {v0: hoursStr}),
        });
        return;
      }

      const startMin = parseStrictHHMMToMinutes(match[1]);
      const endMin = parseStrictHHMMToMinutes(match[2]);
      if (startMin === null || endMin === null || startMin >= endMin) {
        issues.push({
          severity: 'error',
          code: 'INVALID_WORK_TIME_ORDER',
          path: `${path}.hours`,
          message: tx("admin.md3b353e22d", {v0: hoursStr}),
        });
        return;
      }

      entryTemplate = {
        isDayOff: false,
        startMin,
        endMin,
        hasBreak: false,
        breakStartMin: 0,
        breakEndMin: 0,
      };
    }

    for (const dayKey of targetKeys) {
      if (resolved[dayKey]) {
        issues.push({
          severity: 'error',
          code: 'CONFLICTING_SALON_WORKING_HOURS',
          path,
          message: tx("admin.mf3229527f2", {v0: dayKey}),
        });
      } else {
        resolved[dayKey] = { dayKey, ...entryTemplate };
      }
    }
  });

  for (const dayKey of VALID_DAY_KEYS) {
    if (!resolved[dayKey]) {
      issues.push({
        severity: 'error',
        code: 'INCOMPLETE_SALON_WORKING_HOURS',
        path: 'workingHours',
        message: tx("admin.mf58e2023b2", {v0: dayKey}),
      });
    }
  }

  const { errors, warnings } = splitIssues(issues);
  const isValid = errors.length === 0;
  return {
    isValid,
    salonScheduleByDay: isValid ? (resolved as StaffScheduleByDay) : null,
    issues,
    errors,
    warnings,
  };
}

/**
 * Pure transformer: services[] -> keyed servicesById map.
 * Rejects missing/invalid/duplicate IDs, invalid prices, and out-of-range/non-integer durations.
 */
export function transformServicesArrayToMap(
  services: unknown,
  salonId: string
): ServicesMapTransformResult {
  const issues: TransformValidationIssue[] = [];
  const servicesById: Record<string, SalonServiceMapEntry> = {};

  if (!VALID_FIRESTORE_ID_REGEX.test(salonId)) {
    issues.push({
      severity: 'error',
      code: 'INVALID_SALON_ID',
      path: 'salonId',
      message: tx("admin.mc95fe6c1d2", {v0: salonId}),
    });
  }

  if (!Array.isArray(services)) {
    issues.push({
      severity: 'error',
      code: 'MISSING_SERVICES',
      path: 'services',
      message: tx("admin.mb7f74567a2"),
    });
    const { errors, warnings } = splitIssues(issues);
    return { isValid: false, servicesById, issues, errors, warnings };
  }

  if (services.length === 0) {
    issues.push({
      severity: 'error',
      code: 'EMPTY_SERVICES',
      path: 'services',
      message: tx("admin.m01d9a1b98d"),
    });
  } else if (services.length > MAX_TRANSFORM_SERVICES) {
    issues.push({
      severity: 'error',
      code: 'TOO_MANY_SERVICES',
      path: 'services',
      message: tx("admin.maed2a83165", {v0: MAX_TRANSFORM_SERVICES}),
    });
  }

  const seenIds = new Set<string>();

  services.forEach((raw, idx) => {
    const path = `services[${idx}]`;
    if (!isRecord(raw)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_SERVICE_ENTRY',
        path,
        message: tx("admin.meda258711f"),
      });
      return;
    }

    const rawId = raw.id;
    if (typeof rawId !== 'string' || rawId.length === 0) {
      issues.push({
        severity: 'error',
        code: 'MISSING_SERVICE_ID',
        path: `${path}.id`,
        message: tx("admin.m0e724751da"),
      });
      return;
    }

    if (!VALID_FIRESTORE_ID_REGEX.test(rawId)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_SERVICE_ID',
        path: `${path}.id`,
        message: tx("admin.m000442cfe8", {v0: rawId}),
      });
      return;
    }

    if (seenIds.has(rawId)) {
      issues.push({
        severity: 'error',
        code: 'DUPLICATE_SERVICE_ID',
        path: `${path}.id`,
        message: tx("admin.m9e525bd46f", {v0: rawId}),
      });
      return;
    }
    seenIds.add(rawId);

    if (
      raw.salonId !== undefined &&
      (typeof raw.salonId !== 'string' || raw.salonId !== salonId)
    ) {
      issues.push({
        severity: 'error',
        code: 'SERVICE_SALON_ID_MISMATCH',
        path: `${path}.salonId`,
        message: tx("admin.m56d17163a3", {v0: String(raw.salonId), v1: salonId}),
      });
    }

    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (name.length < 2 || name.length > 100) {
      issues.push({
        severity: 'error',
        code: 'INVALID_SERVICE_NAME',
        path: `${path}.name`,
        message: tx("admin.m37aad5ef95"),
      });
    }

    const duration = raw.durationMinutes;
    if (
      typeof duration !== 'number' ||
      !Number.isInteger(duration) ||
      duration < MIN_SERVICE_DURATION_MINUTES ||
      duration > MAX_SERVICE_DURATION_MINUTES
    ) {
      issues.push({
        severity: 'error',
        code: 'INVALID_SERVICE_DURATION',
        path: `${path}.durationMinutes`,
        message: tx("admin.m50c3d6bfce", {v0: MIN_SERVICE_DURATION_MINUTES, v1: MAX_SERVICE_DURATION_MINUTES, v2: String(duration)}),
      });
    }

    const price = raw.priceAzn;
    if (
      typeof price !== 'number' ||
      !Number.isFinite(price) ||
      price < MIN_SERVICE_PRICE_AZN ||
      price > MAX_SERVICE_PRICE_AZN
    ) {
      issues.push({
        severity: 'error',
        code: 'INVALID_SERVICE_PRICE',
        path: `${path}.priceAzn`,
        message: tx("admin.m107349363e", {v0: MIN_SERVICE_PRICE_AZN, v1: MAX_SERVICE_PRICE_AZN, v2: String(price)}),
      });
    }

    if (raw.isActive !== undefined && typeof raw.isActive !== 'boolean') {
      issues.push({
        severity: 'error',
        code: 'INVALID_SERVICE_ACTIVE_FLAG',
        path: `${path}.isActive`,
        message: tx("admin.m587608af67"),
      });
    }

    const category =
      typeof raw.category === 'string' && raw.category.trim().length > 0
        ? raw.category.trim().slice(0, 60)
        : tx("admin.m06c0b90642");
    const description =
      typeof raw.description === 'string'
        ? raw.description.trim().slice(0, 300)
        : '';

    servicesById[rawId] = {
      id: rawId,
      salonId,
      category,
      name,
      description,
      durationMinutes: typeof duration === 'number' ? duration : 0,
      priceAzn: typeof price === 'number' ? price : 0,
      isActive: raw.isActive !== false,
    };
  });

  const activeCount = Object.values(servicesById).filter(
    (s) => s.isActive
  ).length;
  if (Object.keys(servicesById).length > 0 && activeCount === 0) {
    issues.push({
      severity: 'warning',
      code: 'NO_ACTIVE_SERVICES',
      path: 'services',
      message: tx("admin.ma70d739e4f"),
    });
  }

  const { errors, warnings } = splitIssues(issues);
  return {
    isValid: errors.length === 0,
    servicesById,
    issues,
    errors,
    warnings,
  };
}

/**
 * Pure normalizer: 7-day weeklySchedule[] -> keyed scheduleByDay map with numeric minutes.
 * Never silently invents missing or invalid times.
 */
export function normalizeStaffScheduleToMap(
  weeklySchedule: unknown,
  options: NormalizeScheduleOptions = {}
): ScheduleTransformResult {
  const issues: TransformValidationIssue[] = [];
  const pathPrefix = options.pathPrefix ?? 'weeklySchedule';
  const isStaffActive = options.isStaffActive ?? true;
  const requireWorkingDay =
    options.requireWorkingDayForActiveStaff ?? isStaffActive;

  // Handle missing/empty weeklySchedule cleanly without guessing
  if (!Array.isArray(weeklySchedule) || weeklySchedule.length === 0) {
    if (options.allowSalonScheduleFallback && options.salonScheduleByDay) {
      const cloned: Partial<StaffScheduleByDay> = {};
      for (const dayKey of VALID_DAY_KEYS) {
        cloned[dayKey] = { ...options.salonScheduleByDay[dayKey] };
      }
      const fallbackMap = cloned as StaffScheduleByDay;
      const hasAnyWorkingDay = Object.values(fallbackMap).some(
        (d) => !d.isDayOff
      );
      if (requireWorkingDay && !hasAnyWorkingDay) {
        issues.push({
          severity: 'error',
          code: 'ACTIVE_STAFF_NO_WORKING_DAYS',
          path: pathPrefix,
          message:
            tx("admin.mbed6655413"),
        });
      }
      const { errors, warnings } = splitIssues(issues);
      return {
        isValid: errors.length === 0,
        scheduleByDay: errors.length === 0 ? fallbackMap : null,
        issues,
        errors,
        warnings,
      };
    }

    issues.push({
      severity: 'error',
      code: 'MISSING_STAFF_SCHEDULE',
      path: pathPrefix,
      message:
        tx("admin.m3afa4440d0"),
    });
    const { errors, warnings } = splitIssues(issues);
    return { isValid: false, scheduleByDay: null, issues, errors, warnings };
  }

  if (weeklySchedule.length !== 7) {
    issues.push({
      severity: 'error',
      code: 'INVALID_STAFF_SCHEDULE_LENGTH',
      path: pathPrefix,
      message: tx("admin.mbb7756cfa1", {v0: weeklySchedule.length}),
    });
  }

  const resolved: Partial<StaffScheduleByDay> = {};
  const seenDays = new Set<StaffDayKey>();

  weeklySchedule.forEach((rawDay, idx) => {
    const dayPath = `${pathPrefix}[${idx}]`;
    if (!isRecord(rawDay)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_SCHEDULE_DAY_KEY',
        path: dayPath,
        message: tx("admin.mbd5344c31b"),
      });
      return;
    }

    const dayKey = rawDay.dayKey;
    if (
      typeof dayKey !== 'string' ||
      !VALID_DAY_KEYS.includes(dayKey as StaffDayKey)
    ) {
      issues.push({
        severity: 'error',
        code: 'INVALID_SCHEDULE_DAY_KEY',
        path: `${dayPath}.dayKey`,
        message: tx("admin.m119bc579fe", {v0: String(dayKey)}),
      });
      return;
    }
    const typedDayKey = dayKey as StaffDayKey;

    if (seenDays.has(typedDayKey)) {
      issues.push({
        severity: 'error',
        code: 'DUPLICATE_SCHEDULE_DAY',
        path: `${dayPath}.dayKey`,
        message: tx("admin.m3dc872857c", {v0: typedDayKey}),
      });
      return;
    }
    seenDays.add(typedDayKey);

    if (typeof rawDay.dayLabel === 'string' && rawDay.dayLabel.trim()) {
      const matchedLabelMeta = STAFF_WEEK_DAYS.find(
        (d) =>
          d.dayLabel.toLocaleLowerCase('az-AZ') ===
          rawDay.dayLabel!.toString().toLocaleLowerCase('az-AZ').trim()
      );
      if (matchedLabelMeta && matchedLabelMeta.dayKey !== typedDayKey) {
        issues.push({
          severity: 'error',
          code: 'CONFLICTING_DAY_LABEL_AND_KEY',
          path: dayPath,
          message: tx("admin.me463da0a93", {v0: typedDayKey, v1: rawDay.dayLabel}),
        });
      }
    }

    if (typeof rawDay.isDayOff !== 'boolean') {
      issues.push({
        severity: 'error',
        code: 'INVALID_DAY_OFF_FLAG',
        path: `${dayPath}.isDayOff`,
        message: tx("admin.m1e708845ce"),
      });
      return;
    }

    if (
      rawDay.hasBreak !== undefined &&
      typeof rawDay.hasBreak !== 'boolean'
    ) {
      issues.push({
        severity: 'error',
        code: 'INVALID_BREAK_FLAG',
        path: `${dayPath}.hasBreak`,
        message: tx("admin.md36fe77718"),
      });
      return;
    }

    if (rawDay.isDayOff) {
      if (rawDay.hasBreak === true) {
        issues.push({
          severity: 'warning',
          code: 'BREAK_IGNORED_ON_DAY_OFF',
          path: `${dayPath}.hasBreak`,
          message: tx("admin.mdbfa9d844a", {v0: typedDayKey}),
        });
      }
      resolved[typedDayKey] = {
        dayKey: typedDayKey,
        isDayOff: true,
        startMin: 0,
        endMin: 0,
        hasBreak: false,
        breakStartMin: 0,
        breakEndMin: 0,
      };
      return;
    }

    const startMin = parseStrictHHMMToMinutes(rawDay.startTime);
    const endMin = parseStrictHHMMToMinutes(rawDay.endTime);

    if (startMin === null || endMin === null) {
      issues.push({
        severity: 'error',
        code: 'INVALID_WORK_TIME_FORMAT',
        path: dayPath,
        message: tx("admin.m3cc6132e50", {v0: typedDayKey}),
      });
      return;
    }

    if (startMin >= endMin) {
      issues.push({
        severity: 'error',
        code: 'INVALID_WORK_TIME_ORDER',
        path: dayPath,
        message: tx("admin.mc572b5ff26", {v0: typedDayKey, v1: rawDay.endTime, v2: rawDay.startTime}),
      });
      return;
    }

    let hasBreak = false;
    let breakStartMin = 0;
    let breakEndMin = 0;

    if (rawDay.hasBreak === true) {
      const bStart = parseStrictHHMMToMinutes(rawDay.breakStart);
      const bEnd = parseStrictHHMMToMinutes(rawDay.breakEnd);
      if (bStart === null || bEnd === null) {
        issues.push({
          severity: 'error',
          code: 'INVALID_BREAK_TIME_FORMAT',
          path: dayPath,
          message: tx("admin.mf18d8b4ed4", {v0: typedDayKey}),
        });
        return;
      }
      if (bStart >= bEnd) {
        issues.push({
          severity: 'error',
          code: 'INVALID_BREAK_TIME_ORDER',
          path: dayPath,
          message: tx("admin.ma2189c614f", {v0: typedDayKey, v1: rawDay.breakEnd, v2: rawDay.breakStart}),
        });
        return;
      }
      if (bStart <= startMin || bEnd >= endMin) {
        issues.push({
          severity: 'error',
          code: 'BREAK_OUTSIDE_SHIFT',
          path: dayPath,
          message: tx("admin.m235e5bd5a3", {v0: typedDayKey, v1: rawDay.breakStart, v2: rawDay.breakEnd, v3: rawDay.startTime, v4: rawDay.endTime}),
        });
        return;
      }
      hasBreak = true;
      breakStartMin = bStart;
      breakEndMin = bEnd;
    }

    // Optional conflict check against parsed salon workingHours
    if (options.enforceStaffWithinSalonHours && options.salonScheduleByDay) {
      const salonDay = options.salonScheduleByDay[typedDayKey];
      if (salonDay.isDayOff) {
        issues.push({
          severity: 'error',
          code: 'STAFF_SHIFT_EXCEEDS_SALON_HOURS',
          path: dayPath,
          message: tx("admin.m05342483dc", {v0: typedDayKey}),
        });
      } else if (startMin < salonDay.startMin || endMin > salonDay.endMin) {
        issues.push({
          severity: 'error',
          code: 'STAFF_SHIFT_EXCEEDS_SALON_HOURS',
          path: dayPath,
          message: tx("admin.m12e6c21689", {v0: typedDayKey, v1: rawDay.startTime, v2: rawDay.endTime}),
        });
      }
    }

    resolved[typedDayKey] = {
      dayKey: typedDayKey,
      isDayOff: false,
      startMin,
      endMin,
      hasBreak,
      breakStartMin,
      breakEndMin,
    };
  });

  for (const dayKey of VALID_DAY_KEYS) {
    if (!seenDays.has(dayKey)) {
      issues.push({
        severity: 'error',
        code: 'MISSING_SCHEDULE_DAY',
        path: pathPrefix,
        message: tx("admin.m3715eb6b82", {v0: dayKey}),
      });
    }
  }

  const workingDaysCount = Object.values(resolved).filter(
    (d) => d && !d.isDayOff
  ).length;
  if (
    requireWorkingDay &&
    seenDays.size === 7 &&
    workingDaysCount === 0
  ) {
    issues.push({
      severity: 'error',
      code: 'ACTIVE_STAFF_NO_WORKING_DAYS',
      path: pathPrefix,
      message: tx("admin.m93a9cb4176"),
    });
  }

  const { errors, warnings } = splitIssues(issues);
  const allDaysPresent = VALID_DAY_KEYS.every((k) => Boolean(resolved[k]));
  return {
    isValid: errors.length === 0 && allDaysPresent,
    scheduleByDay:
      errors.length === 0 && allDaysPresent
        ? (resolved as StaffScheduleByDay)
        : null,
    issues,
    errors,
    warnings,
  };
}

/**
 * Pure transformer: staff[] -> keyed staffById map with normalized scheduleByDay.
 */
export function transformStaffArrayToMap(
  staff: unknown,
  options: TransformStaffOptions
): StaffMapTransformResult {
  const issues: TransformValidationIssue[] = [];
  const staffById: Record<string, StaffMemberMapEntry> = {};

  if (!VALID_FIRESTORE_ID_REGEX.test(options.salonId)) {
    issues.push({
      severity: 'error',
      code: 'INVALID_SALON_ID',
      path: 'salonId',
      message: tx("admin.mc95fe6c1d2", {v0: options.salonId}),
    });
  }

  if (!Array.isArray(staff)) {
    issues.push({
      severity: 'error',
      code: 'INVALID_STAFF_LIST',
      path: 'staff',
      message: tx("admin.m4bd9c9caee"),
    });
    const { errors, warnings } = splitIssues(issues);
    return { isValid: false, staffById, issues, errors, warnings };
  }

  if (staff.length > MAX_TRANSFORM_STAFF) {
    issues.push({
      severity: 'error',
      code: 'TOO_MANY_STAFF',
      path: 'staff',
      message: tx("admin.m2a6e696fd7", {v0: MAX_TRANSFORM_STAFF}),
    });
  }

  const seenIds = new Set<string>();

  staff.forEach((raw, idx) => {
    const path = `staff[${idx}]`;
    if (!isRecord(raw)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_STAFF_ENTRY',
        path,
        message: tx("admin.m077f870fee"),
      });
      return;
    }

    const rawId = raw.id;
    if (typeof rawId !== 'string' || rawId.length === 0) {
      issues.push({
        severity: 'error',
        code: 'MISSING_STAFF_ID',
        path: `${path}.id`,
        message: tx("admin.m99cb5fe048"),
      });
      return;
    }

    if (!VALID_FIRESTORE_ID_REGEX.test(rawId)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_STAFF_ID',
        path: `${path}.id`,
        message: tx("admin.m033748e206", {v0: rawId}),
      });
      return;
    }

    if (seenIds.has(rawId)) {
      issues.push({
        severity: 'error',
        code: 'DUPLICATE_STAFF_ID',
        path: `${path}.id`,
        message: tx("admin.md531a7f795", {v0: rawId}),
      });
      return;
    }
    seenIds.add(rawId);

    if (
      raw.salonId !== undefined &&
      (typeof raw.salonId !== 'string' || raw.salonId !== options.salonId)
    ) {
      issues.push({
        severity: 'error',
        code: 'STAFF_SALON_ID_MISMATCH',
        path: `${path}.salonId`,
        message: tx("admin.mcb06a8d5ab", {v0: String(raw.salonId), v1: options.salonId}),
      });
    }

    const fullName =
      typeof raw.fullName === 'string' ? raw.fullName.trim() : '';
    if (fullName.length < 2 || fullName.length > 80) {
      issues.push({
        severity: 'error',
        code: 'INVALID_STAFF_NAME',
        path: `${path}.fullName`,
        message: tx("admin.m4a61cd8094"),
      });
    }

    const role = typeof raw.role === 'string' ? raw.role.trim() : '';
    if (role.length < 2 || role.length > 80) {
      issues.push({
        severity: 'error',
        code: 'INVALID_STAFF_ROLE',
        path: `${path}.role`,
        message: tx("admin.m6239a32c06"),
      });
    }

    const exp = raw.experienceYears;
    if (
      exp !== undefined &&
      (typeof exp !== 'number' || !Number.isFinite(exp) || exp < 0 || exp > 60)
    ) {
      issues.push({
        severity: 'error',
        code: 'INVALID_STAFF_EXPERIENCE',
        path: `${path}.experienceYears`,
        message: tx("admin.mfa007420ab"),
      });
    }

    const rating = raw.rating;
    if (
      rating !== undefined &&
      (typeof rating !== 'number' ||
        !Number.isFinite(rating) ||
        rating < 0 ||
        rating > 5)
    ) {
      issues.push({
        severity: 'error',
        code: 'INVALID_STAFF_RATING',
        path: `${path}.rating`,
        message: tx("admin.mee7b2bf716"),
      });
    }

    if (raw.isActive !== undefined && typeof raw.isActive !== 'boolean') {
      issues.push({
        severity: 'error',
        code: 'INVALID_STAFF_ACTIVE_FLAG',
        path: `${path}.isActive`,
        message: tx("admin.ma61479836a"),
      });
    }
    const isActive = raw.isActive !== false;

    if (
      raw.allowOutsideSalonHours !== undefined &&
      typeof raw.allowOutsideSalonHours !== 'boolean'
    ) {
      issues.push({
        severity: 'error',
        code: 'INVALID_OUTSIDE_HOURS_FLAG',
        path: `${path}.allowOutsideSalonHours`,
        message: tx("admin.m1b61f093fd"),
      });
    }
    const allowOutsideSalonHours =
      typeof raw.allowOutsideSalonHours === 'boolean'
        ? raw.allowOutsideSalonHours
        : Boolean(options.salonAllowOutsideSalonHours);

    // Preserve and validate qualifiedServiceIds if defined
    const qualifiedServiceIds: string[] = [];
    if (raw.qualifiedServiceIds !== undefined) {
      if (!Array.isArray(raw.qualifiedServiceIds)) {
        issues.push({
          severity: 'error',
          code: 'INVALID_QUALIFIED_SERVICE_IDS',
          path: `${path}.qualifiedServiceIds`,
          message: tx("admin.mbd168b3f09"),
        });
      } else {
        const seenQualified = new Set<string>();
        raw.qualifiedServiceIds.forEach((srvId, qIdx) => {
          if (typeof srvId !== 'string' || !VALID_FIRESTORE_ID_REGEX.test(srvId)) {
            issues.push({
              severity: 'error',
              code: 'INVALID_QUALIFIED_SERVICE_IDS',
              path: `${path}.qualifiedServiceIds[${qIdx}]`,
              message: tx("admin.m2bc8bd9352", {v0: String(srvId)}),
            });
            return;
          }
          if (seenQualified.has(srvId)) {
            issues.push({
              severity: 'error',
              code: 'DUPLICATE_QUALIFIED_SERVICE_ID',
              path: `${path}.qualifiedServiceIds[${qIdx}]`,
              message: tx("admin.mae748ecb19", {v0: srvId}),
            });
            return;
          }
          seenQualified.add(srvId);
          if (!options.servicesById[srvId]) {
            issues.push({
              severity: 'error',
              code: 'UNKNOWN_QUALIFIED_SERVICE_ID',
              path: `${path}.qualifiedServiceIds[${qIdx}]`,
              message: tx("admin.m24f6fea624", {v0: srvId}),
            });
            return;
          }
          qualifiedServiceIds.push(srvId);
        });

        if (
          isActive &&
          qualifiedServiceIds.length > 0 &&
          qualifiedServiceIds.every((id) => !options.servicesById[id]?.isActive)
        ) {
          issues.push({
            severity: 'warning',
            code: 'NO_ACTIVE_QUALIFIED_SERVICES',
            path: `${path}.qualifiedServiceIds`,
            message:
              tx("admin.mce1e489bf1"),
          });
        }
      }
    }

    const scheduleResult = normalizeStaffScheduleToMap(raw.weeklySchedule, {
      pathPrefix: `${path}.weeklySchedule`,
      isStaffActive: isActive,
      requireWorkingDayForActiveStaff: isActive,
      salonScheduleByDay: options.salonScheduleByDay,
      allowSalonScheduleFallback: options.allowSalonScheduleFallback,
      enforceStaffWithinSalonHours: options.enforceStaffWithinSalonHours,
    });

    issues.push(...scheduleResult.issues);

    if (scheduleResult.scheduleByDay) {
      staffById[rawId] = {
        id: rawId,
        salonId: options.salonId,
        fullName,
        role,
        experienceYears: typeof exp === 'number' ? Math.round(exp) : 1,
        rating: typeof rating === 'number' ? Math.round(rating * 10) / 10 : 5.0,
        isActive,
        allowOutsideSalonHours,
        qualifiedServiceIds,
        scheduleByDay: scheduleResult.scheduleByDay,
      };
    }
  });

  const { errors, warnings } = splitIssues(issues);
  return {
    isValid: errors.length === 0,
    staffById,
    issues,
    errors,
    warnings,
  };
}

/**
 * Full pure salon transformation validator for migration readiness.
 * Converts services[], staff[], workingHours[] -> servicesById, staffById, scheduleByDay
 * without mutating input or guessing missing/ambiguous hours.
 */
export function transformSalonToKeyedMaps(
  salonInput: {
    id: string;
    allowOutsideSalonHours?: unknown;
    workingHours?: unknown;
    services?: unknown;
    staff?: unknown;
  },
  options: TransformSalonOptions = {}
): SalonMapTransformResult {
  const issues: TransformValidationIssue[] = [];
  const salonId = typeof salonInput.id === 'string' ? salonInput.id : '';

  if (
    salonInput.allowOutsideSalonHours !== undefined &&
    typeof salonInput.allowOutsideSalonHours !== 'boolean'
  ) {
    issues.push({
      severity: 'error',
      code: 'INVALID_OUTSIDE_HOURS_FLAG',
      path: 'allowOutsideSalonHours',
      message: tx("admin.m9a0c5df128"),
    });
  }
  const salonAllowOutsideSalonHours =
    salonInput.allowOutsideSalonHours === true;

  const workingHoursResult = parseSalonWorkingHoursToDayMap(
    salonInput.workingHours
  );
  issues.push(...workingHoursResult.issues);

  const servicesResult = transformServicesArrayToMap(
    salonInput.services,
    salonId
  );
  issues.push(...servicesResult.issues);

  const staffResult = transformStaffArrayToMap(salonInput.staff, {
    salonId,
    servicesById: servicesResult.servicesById,
    salonScheduleByDay: workingHoursResult.salonScheduleByDay,
    salonAllowOutsideSalonHours,
    allowSalonScheduleFallback: options.allowSalonScheduleFallback ?? false,
    enforceStaffWithinSalonHours:
      options.enforceStaffWithinSalonHours ?? false,
  });
  issues.push(...staffResult.issues);

  const { errors, warnings } = splitIssues(issues);
  const isValid = errors.length === 0;

  return {
    isValid,
    requiresManualReview: errors.length > 0 || warnings.length > 0,
    salonId,
    servicesById: servicesResult.servicesById,
    staffById: staffResult.staffById,
    salonScheduleByDay: workingHoursResult.salonScheduleByDay,
    issues,
    errors,
    warnings,
  };
}
