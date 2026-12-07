import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import type {
  CityName,
  CoverImageKey,
  SalonCategory,
  SalonService,
  SalonType,
  StaffDayKey,
  StaffMember,
  StaffWorkingDay,
  WorkingHoursDay,
} from '../types/salon';
import {
  VALID_FIRESTORE_ID_REGEX,
  parseSalonWorkingHoursToDayMap,
  transformServicesArrayToMap,
  transformStaffArrayToMap,
  type SalonServiceMapEntry,
  type StaffMemberMapEntry,
  type StaffScheduleByDay,
  type TransformValidationIssue,
} from './salonMapTransform';
import {
  buildSalonSlug,
  clampText,
  computeTodayHoursSummary,
  classificationForWrite,
  validateSalonRegistrationAll,
  validateSalonStep1,
  validateSalonStep2,
  validateSalonStep3,
  type SalonEditInput,
  type SalonRegistrationDraft,
  type SalonServiceDraft,
} from './salonRegistration';
import {
  STAFF_WEEK_DAYS,
  computeStartingPriceFromServices,
  validateSalonSchedulingDraft,
} from './salonScheduling';

export const DUAL_WRITE_SCHEMA_VERSION = '2026-11-salon-maps-v1' as const;

export type DualWriteStaffInput = StaffMember & {
  qualifiedServiceIds?: string[];
};

export interface DualWriteLegacyStaffEntry extends StaffMember {
  qualifiedServiceIds: string[];
  allowOutsideSalonHours: boolean;
  isActive: boolean;
  weeklySchedule: StaffWorkingDay[];
}

export interface DualWriteIssue {
  severity: 'error' | 'warning';
  code:
    | TransformValidationIssue['code']
    | 'STALE_SALON_STATE'
    | 'CANONICAL_DRIFT_DETECTED'
    | 'BUSINESS_FIELD_VALIDATION_FAILED'
    | 'WORKING_HOURS_VALIDATION_FAILED'
    | 'PAYLOAD_CONSISTENCY_MISMATCH'
    | 'UNDEFINED_FIELD_DETECTED'
    | 'MISSING_OWNER_UID';
  path: string;
  message: string;
}

export interface DualWriteBaselineSnapshot {
  salonId: string;
  canonicalRevision?: number;
  updatedAtMs?: number;
  salonOwnerUid?: string;
  allowOutsideSalonHours?: boolean;
  workingHours?: WorkingHoursDay[];
  services?: SalonService[];
  staff?: DualWriteStaffInput[];
  servicesById?: Record<string, SalonServiceMapEntry>;
  staffById?: Record<string, StaffMemberMapEntry>;
  salonScheduleByDay?: StaffScheduleByDay;
}

export interface DualWriteConcurrencyExpectation {
  expectedCanonicalRevision?: number;
  expectedUpdatedAtMs?: number;
  /**
   * Optional snapshot of canonical maps held by the editing client before the save.
   * Used exclusively to detect stale client state — stale maps are NEVER copied over newer data.
   */
  clientLoadedServicesById?: Record<string, SalonServiceMapEntry>;
  clientLoadedStaffById?: Record<string, StaffMemberMapEntry>;
}

export interface DualWriteCreatePayload {
  id: string;
  slug: string;
  tenantId: string;
  ownerUid: string;
  approvalStatus: 'pending';
  salonType: SalonType;
  name: string;
  categories: SalonCategory[];
  unisex: boolean;
  category: SalonCategory;
  categoryLabel: string;
  tagline: string;
  description: string;
  city: CityName;
  district: string;
  address: string;
  businessPhone: string;
  instagramHandle: string;
  rating: number;
  reviewCount: number;
  startingPriceAzn: number;
  isOpenNow: boolean;
  todayHours: string;
  isFeatured: boolean;
  coverImageKey: CoverImageKey;
  highlights: string[];
  allowOutsideSalonHours: boolean;
  workingHours: WorkingHoursDay[];
  services: SalonService[];
  staff: DualWriteLegacyStaffEntry[];
  servicesById: Record<string, SalonServiceMapEntry>;
  staffById: Record<string, StaffMemberMapEntry>;
  salonScheduleByDay: StaffScheduleByDay;
  schemaVersion: typeof DUAL_WRITE_SCHEMA_VERSION;
  canonicalRevision: number;
  canonicalFingerprint: string;
  availableDates: string[];
  availableTimeSlots: string[];
}

export interface DualWriteSchedulingUpdatePayload {
  services: SalonService[];
  staff: DualWriteLegacyStaffEntry[];
  workingHours: WorkingHoursDay[];
  allowOutsideSalonHours: boolean;
  startingPriceAzn: number;
  todayHours: string;
  servicesById: Record<string, SalonServiceMapEntry>;
  staffById: Record<string, StaffMemberMapEntry>;
  salonScheduleByDay: StaffScheduleByDay;
  schemaVersion: typeof DUAL_WRITE_SCHEMA_VERSION;
  canonicalRevision: number;
  canonicalFingerprint: string;
}

export interface DualWriteOwnerSalonUpdatePayload {
  name: string;
  salonType: SalonType;
  categories: SalonCategory[];
  unisex: boolean;
  category: SalonCategory;
  categoryLabel: string;
  tagline: string;
  description: string;
  city: CityName;
  district: string;
  address: string;
  businessPhone: string;
  instagramHandle: string;
  startingPriceAzn: number;
  isOpenNow: boolean;
  todayHours: string;
  coverImageKey: CoverImageKey;
  allowOutsideSalonHours: boolean;
  workingHours: WorkingHoursDay[];
  services: SalonService[];
  staff: DualWriteLegacyStaffEntry[];
  servicesById: Record<string, SalonServiceMapEntry>;
  staffById: Record<string, StaffMemberMapEntry>;
  salonScheduleByDay: StaffScheduleByDay;
  schemaVersion: typeof DUAL_WRITE_SCHEMA_VERSION;
  canonicalRevision: number;
  canonicalFingerprint: string;
}

export type DualWriteBuildResult<TPayload> =
  | {
      isValid: true;
      payload: TPayload;
      errors: [];
      warnings: DualWriteIssue[];
    }
  | {
      isValid: false;
      payload: null;
      errors: DualWriteIssue[];
      warnings: DualWriteIssue[];
    };

export class DualWriteValidationError extends Error {
  readonly issues: DualWriteIssue[];

  constructor(issues: DualWriteIssue[]) {
    const primary =
      issues.find((i) => i.severity === 'error')?.message ??
      tx("admin.m5b2f31625b");
    super(primary);
    this.name = 'DualWriteValidationError';
    this.issues = issues;
  }
}

export interface FirestoreRuleRestrictionFinding {
  id: string;
  severity: 'blocker' | 'gap';
  ruleLocation: string;
  blockedFields: string[];
  summaryAz: string;
  requiredRuleChange: string;
}

/**
 * Documents the exact restrictions in current firestore.rules that reject dual-write
 * salon payloads today, plus gaps that must be closed before dual-writing or rules-side
 * booking enforcement is enabled.
 */
export const EXISTING_FIRESTORE_RULES_BLOCKERS: ReadonlyArray<FirestoreRuleRestrictionFinding> =
  [
    {
      id: 'SALON_SCHEMA_HAS_ONLY_REJECTS_MAPS',
      severity: 'blocker',
      ruleLocation: 'firestore.rules:43-60 (isValidSalon -> data.keys().hasOnly)',
      blockedFields: [
        'servicesById',
        'staffById',
        'salonScheduleByDay',
        'allowOutsideSalonHours',
        'schemaVersion',
        'canonicalRevision',
        'canonicalFingerprint',
      ],
      get summaryAz() { return tx("admin.m0722326be5"); },
      get requiredRuleChange() { return tx("admin.m1606617cf1"); },
    },
    {
      id: 'OWNER_SCHEDULING_UPDATE_AFFECTED_KEYS_BLOCKS_MAPS',
      severity: 'blocker',
      get ruleLocation() { return tx("admin.m9b61d3ee40"); },
      blockedFields: [
        'servicesById',
        'staffById',
        'salonScheduleByDay',
        'allowOutsideSalonHours',
        'schemaVersion',
        'canonicalRevision',
        'canonicalFingerprint',
      ],
      get summaryAz() { return tx("admin.m50c0bb16fa"); },
      get requiredRuleChange() { return tx("admin.mc99d51ab8f"); },
    },
    {
      id: 'OWNER_PROFILE_EDIT_BLOCKS_STAFF_AND_MAPS',
      severity: 'blocker',
      get ruleLocation() { return tx("admin.mba29d9e44d"); },
      blockedFields: [
        'staff',
        'servicesById',
        'staffById',
        'salonScheduleByDay',
        'allowOutsideSalonHours',
        'schemaVersion',
        'canonicalRevision',
        'canonicalFingerprint',
      ],
      get summaryAz() { return tx("admin.mcac9664cb8"); },
      get requiredRuleChange() { return tx("admin.mf3da37dafa"); },
    },
    {
      id: 'NO_OPTIMISTIC_CONCURRENCY_ENFORCEMENT_IN_RULES',
      severity: 'gap',
      ruleLocation: 'firestore.rules:315-353 (match /salons/{salonId} -> allow update)',
      blockedFields: ['canonicalRevision'],
      get summaryAz() { return tx("admin.m1c9b368526"); },
      get requiredRuleChange() { return tx("admin.m752e39fe5f"); },
    },
    {
      id: 'BOOKING_RULES_DO_NOT_VERIFY_CANONICAL_MAPS_YET',
      severity: 'gap',
      ruleLocation:
        'firestore.rules:202-205, 395-416 (isApprovedBookingSalon / bookings allow create)',
      blockedFields: ['servicesById', 'staffById', 'scheduleByDay'],
      get summaryAz() { return tx("admin.ma305405135"); },
      get requiredRuleChange() { return tx("admin.m14a9db34e6"); },
    },
  ] as const;

export const PHASE_2C_ACTIVATION_PREREQUISITES: ReadonlyArray<string> = [
  tx("admin.m99d87d0804"),
  tx("admin.m521d2fc57f"),
  tx("admin.mbfa5b90810"),
  tx("admin.mc1a2571758"),
  tx("admin.m96c35e6521"),
  tx("admin.mc6c8569514"),
  tx("admin.m822a9eda41"),
] as const;

function minutesToHHMM(totalMinutes: number): string {
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function stableJsonStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableJsonStringify(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj).sort();
  return `{${sortedKeys
    .map((k) => `${JSON.stringify(k)}:${stableJsonStringify(obj[k])}`)
    .join(',')}}`;
}

function computeCanonicalFingerprint(canonicalState: {
  allowOutsideSalonHours: boolean;
  servicesById: Record<string, SalonServiceMapEntry>;
  staffById: Record<string, StaffMemberMapEntry>;
  salonScheduleByDay: StaffScheduleByDay;
}): string {
  const serialized = stableJsonStringify(canonicalState);
  // Deterministic 64-bit FNV-1a hex digest (pure synchronous, browser + Node compatible)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < serialized.length; i++) {
    const c = serialized.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + ((i & 255) << 1);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `fnv1a-${h1.toString(16).padStart(8, '0')}${h2
    .toString(16)
    .padStart(8, '0')}`;
}

function findFirstUndefinedPath(
  value: unknown,
  currentPath: string
): string | null {
  if (value === undefined) {
    return currentPath;
  }
  if (value === null || typeof value !== 'object') {
    return null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const found = findFirstUndefinedPath(value[i], `${currentPath}[${i}]`);
      if (found) return found;
    }
    return null;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const found = findFirstUndefinedPath(record[key], `${currentPath}.${key}`);
    if (found) return found;
  }
  return null;
}

function sanitizeWorkingHoursForDualWrite(
  workingHours: WorkingHoursDay[]
): WorkingHoursDay[] {
  return workingHours.slice(0, 7).map((wh) => ({
    dayLabel: String(wh.dayLabel ?? '').trim().slice(0, 40),
    hours:
      wh.isClosed === true
        ? DATA.d631f9d704e
        : String(wh.hours ?? '').trim().slice(0, 40),
    isClosed: Boolean(wh.isClosed),
  }));
}

function buildCanonicalAndLegacyServices(
  servicesInput: ReadonlyArray<SalonServiceDraft | SalonService>,
  salonId: string
): {
  issues: DualWriteIssue[];
  services: SalonService[];
  servicesById: Record<string, SalonServiceMapEntry>;
} {
  // Pass unmutated key fields (id, durationMinutes, priceAzn, isActive) to strict transformer
  const preparedInput = servicesInput.map((srv) => ({
    id: srv.id,
    salonId: 'salonId' in srv && srv.salonId !== undefined ? srv.salonId : salonId,
    category:
      typeof srv.category === 'string' && srv.category.trim().length > 0
        ? srv.category.trim().slice(0, 60)
        : DATA.d06c0b90642,
    name: typeof srv.name === 'string' ? srv.name.trim() : srv.name,
    description:
      typeof srv.description === 'string'
        ? srv.description.trim().slice(0, 300)
        : tx("admin.m5a1bc33d9f"),
    durationMinutes: srv.durationMinutes,
    priceAzn: srv.priceAzn,
    isActive: srv.isActive === undefined ? true : srv.isActive,
  }));

  const res = transformServicesArrayToMap(preparedInput, salonId);
  const issues: DualWriteIssue[] = res.issues.map((i) => ({ ...i }));

  if (!res.isValid) {
    return { issues, services: [], servicesById: {} };
  }

  const services: SalonService[] = preparedInput.map((item) => {
    const mapped = res.servicesById[item.id];
    return {
      id: mapped.id,
      salonId: mapped.salonId,
      category: mapped.category,
      name: mapped.name,
      description: mapped.description,
      durationMinutes: mapped.durationMinutes,
      priceAzn: mapped.priceAzn,
      isActive: mapped.isActive,
    };
  });

  return { issues, services, servicesById: res.servicesById };
}

function buildCanonicalAndLegacyStaff(
  staffInput: ReadonlyArray<DualWriteStaffInput>,
  options: {
    salonId: string;
    servicesById: Record<string, SalonServiceMapEntry>;
    salonScheduleByDay: StaffScheduleByDay | null;
    salonAllowOutsideSalonHours: boolean;
  }
): {
  issues: DualWriteIssue[];
  staff: DualWriteLegacyStaffEntry[];
  staffById: Record<string, StaffMemberMapEntry>;
} {
  const preparedInput = staffInput.map((member) => ({
    id: member.id,
    salonId: member.salonId !== undefined ? member.salonId : options.salonId,
    fullName:
      typeof member.fullName === 'string'
        ? member.fullName.trim()
        : member.fullName,
    role: typeof member.role === 'string' ? member.role.trim() : member.role,
    experienceYears: member.experienceYears,
    rating: member.rating,
    isActive: member.isActive === undefined ? true : member.isActive,
    allowOutsideSalonHours:
      member.allowOutsideSalonHours === undefined
        ? options.salonAllowOutsideSalonHours
        : member.allowOutsideSalonHours,
    qualifiedServiceIds: member.qualifiedServiceIds ?? [],
    weeklySchedule: member.weeklySchedule,
  }));

  const res = transformStaffArrayToMap(preparedInput, {
    salonId: options.salonId,
    servicesById: options.servicesById,
    salonScheduleByDay: options.salonScheduleByDay,
    salonAllowOutsideSalonHours: options.salonAllowOutsideSalonHours,
    allowSalonScheduleFallback: false,
    enforceStaffWithinSalonHours: false,
  });

  const issues: DualWriteIssue[] = res.issues.map((i) => ({ ...i }));
  if (!res.isValid) {
    return { issues, staff: [], staffById: {} };
  }

  const staff: DualWriteLegacyStaffEntry[] = preparedInput.map((raw) => {
    const mapped = res.staffById[raw.id];
    const weeklySchedule: StaffWorkingDay[] = STAFF_WEEK_DAYS.map((dayMeta) => {
      const d = mapped.scheduleByDay[dayMeta.dayKey];
      const rawDay = Array.isArray(raw.weeklySchedule)
        ? raw.weeklySchedule.find((w) => w.dayKey === dayMeta.dayKey)
        : undefined;
      return {
        dayKey: dayMeta.dayKey,
        dayLabel: dayMeta.dayLabel,
        isDayOff: d.isDayOff,
        startTime: d.isDayOff
          ? rawDay?.startTime && typeof rawDay.startTime === 'string'
            ? rawDay.startTime
            : '09:00'
          : minutesToHHMM(d.startMin),
        endTime: d.isDayOff
          ? rawDay?.endTime && typeof rawDay.endTime === 'string'
            ? rawDay.endTime
            : '18:00'
          : minutesToHHMM(d.endMin),
        hasBreak: d.hasBreak,
        breakStart: d.hasBreak
          ? minutesToHHMM(d.breakStartMin)
          : rawDay?.breakStart && typeof rawDay.breakStart === 'string'
          ? rawDay.breakStart
          : '13:00',
        breakEnd: d.hasBreak
          ? minutesToHHMM(d.breakEndMin)
          : rawDay?.breakEnd && typeof rawDay.breakEnd === 'string'
          ? rawDay.breakEnd
          : '14:00',
      };
    });

    return {
      id: mapped.id,
      salonId: mapped.salonId,
      fullName: mapped.fullName,
      role: mapped.role,
      experienceYears: mapped.experienceYears,
      rating: mapped.rating,
      isActive: mapped.isActive,
      allowOutsideSalonHours: mapped.allowOutsideSalonHours,
      qualifiedServiceIds: [...mapped.qualifiedServiceIds],
      weeklySchedule,
    };
  });

  return { issues, staff, staffById: res.staffById };
}

/**
 * Verifies stale client expectations and checks whether a server baseline document
 * already has divergence between legacy arrays and canonical maps.
 * Prevents stale canonical maps from silently overwriting newer edits.
 */
export function validateDualWriteConcurrencyAndBaseline(
  baseline: DualWriteBaselineSnapshot,
  expectation?: DualWriteConcurrencyExpectation
): DualWriteIssue[] {
  const issues: DualWriteIssue[] = [];

  if (!VALID_FIRESTORE_ID_REGEX.test(baseline.salonId)) {
    issues.push({
      severity: 'error',
      code: 'INVALID_SALON_ID',
      path: 'baseline.salonId',
      message: tx("admin.mc95fe6c1d2", {v0: baseline.salonId}),
    });
    return issues;
  }

  if (
    expectation?.expectedCanonicalRevision !== undefined &&
    baseline.canonicalRevision !== undefined &&
    expectation.expectedCanonicalRevision !== baseline.canonicalRevision
  ) {
    issues.push({
      severity: 'error',
      code: 'STALE_SALON_STATE',
      path: 'canonicalRevision',
      message: tx("admin.mb23dcecd77", {v0: expectation.expectedCanonicalRevision, v1: baseline.canonicalRevision}),
    });
  }

  if (
    expectation?.expectedUpdatedAtMs !== undefined &&
    baseline.updatedAtMs !== undefined &&
    expectation.expectedUpdatedAtMs !== baseline.updatedAtMs
  ) {
    issues.push({
      severity: 'error',
      code: 'STALE_SALON_STATE',
      path: 'updatedAt',
      message:
        tx("admin.m1b76a28ee8"),
    });
  }

  // If the client supplies cached canonical maps alongside an expectation, verify they
  // haven't gone stale compared to the current authoritative baseline canonical maps.
  if (
    expectation?.clientLoadedServicesById &&
    baseline.servicesById &&
    stableJsonStringify(expectation.clientLoadedServicesById) !==
      stableJsonStringify(baseline.servicesById)
  ) {
    issues.push({
      severity: 'error',
      code: 'STALE_SALON_STATE',
      path: 'servicesById',
      message:
        tx("admin.m95d62c613b"),
    });
  }

  if (
    expectation?.clientLoadedStaffById &&
    baseline.staffById &&
    stableJsonStringify(expectation.clientLoadedStaffById) !==
      stableJsonStringify(baseline.staffById)
  ) {
    issues.push({
      severity: 'error',
      code: 'STALE_SALON_STATE',
      path: 'staffById',
      message:
        tx("admin.mdb6f526067"),
    });
  }

  // Detect pre-existing drift inside the server baseline document if both legacy and
  // canonical fields exist on the baseline (e.g., an external partial edit touched only one side).
  if (baseline.services && baseline.servicesById) {
    const derived = transformServicesArrayToMap(
      baseline.services,
      baseline.salonId
    );
    if (
      !derived.isValid ||
      stableJsonStringify(derived.servicesById) !==
        stableJsonStringify(baseline.servicesById)
    ) {
      issues.push({
        severity: 'error',
        code: 'CANONICAL_DRIFT_DETECTED',
        path: 'baseline.servicesById',
        message:
          tx("admin.mea2250378a"),
      });
    }
  }

  if (baseline.staff && baseline.staffById) {
    const whRes = parseSalonWorkingHoursToDayMap(baseline.workingHours);
    const servicesForStaff = baseline.services
      ? transformServicesArrayToMap(baseline.services, baseline.salonId)
          .servicesById
      : baseline.servicesById ?? {};
    const derivedStaff = transformStaffArrayToMap(baseline.staff, {
      salonId: baseline.salonId,
      servicesById: servicesForStaff,
      salonScheduleByDay: whRes.salonScheduleByDay,
      salonAllowOutsideSalonHours: baseline.allowOutsideSalonHours === true,
      allowSalonScheduleFallback: false,
      enforceStaffWithinSalonHours: false,
    });
    if (
      !derivedStaff.isValid ||
      stableJsonStringify(derivedStaff.staffById) !==
        stableJsonStringify(baseline.staffById)
    ) {
      issues.push({
        severity: 'error',
        code: 'CANONICAL_DRIFT_DETECTED',
        path: 'baseline.staffById',
        message:
          tx("admin.m266ad6132e"),
      });
    }
  }

  return issues;
}

/**
 * Verifies exact 1-to-1 structural synchronization between legacy arrays and canonical maps
 * inside any dual-write payload, ensuring zero silent data loss, ID drift, or undefined values.
 */
export function verifyDualWritePayloadConsistency(payload: {
  salonId: string;
  startingPriceAzn: number;
  services: ReadonlyArray<SalonService>;
  staff: ReadonlyArray<DualWriteLegacyStaffEntry>;
  workingHours: ReadonlyArray<WorkingHoursDay>;
  servicesById: Record<string, SalonServiceMapEntry>;
  staffById: Record<string, StaffMemberMapEntry>;
  salonScheduleByDay: StaffScheduleByDay;
}): DualWriteIssue[] {
  const issues: DualWriteIssue[] = [];

  const undefinedPath = findFirstUndefinedPath(payload, 'payload');
  if (undefinedPath) {
    issues.push({
      severity: 'error',
      code: 'UNDEFINED_FIELD_DETECTED',
      path: undefinedPath,
      message: tx("admin.m0c9e5d2914", {v0: undefinedPath}),
    });
  }

  const serviceMapKeys = Object.keys(payload.servicesById);
  if (serviceMapKeys.length !== payload.services.length) {
    issues.push({
      severity: 'error',
      code: 'PAYLOAD_CONSISTENCY_MISMATCH',
      path: 'servicesById',
      message: tx("admin.mce4a322ef9", {v0: payload.services.length, v1: serviceMapKeys.length}),
    });
  }

  for (let i = 0; i < payload.services.length; i++) {
    const s = payload.services[i];
    const m = payload.servicesById[s.id];
    if (
      !m ||
      m.id !== s.id ||
      m.salonId !== payload.salonId ||
      s.salonId !== payload.salonId ||
      m.name !== s.name ||
      m.category !== s.category ||
      m.description !== s.description ||
      m.durationMinutes !== s.durationMinutes ||
      m.priceAzn !== s.priceAzn ||
      m.isActive !== (s.isActive !== false)
    ) {
      issues.push({
        severity: 'error',
        code: 'PAYLOAD_CONSISTENCY_MISMATCH',
        path: `servicesById.${s.id}`,
        message: tx("admin.mce7dc58844", {v0: s.name || s.id}),
      });
    }
  }

  const parsedWh = parseSalonWorkingHoursToDayMap(payload.workingHours);
  if (
    !parsedWh.isValid ||
    !parsedWh.salonScheduleByDay ||
    stableJsonStringify(parsedWh.salonScheduleByDay) !==
      stableJsonStringify(payload.salonScheduleByDay)
  ) {
    issues.push({
      severity: 'error',
      code: 'PAYLOAD_CONSISTENCY_MISMATCH',
      path: 'salonScheduleByDay',
      message:
        tx("admin.meeb7e1bf22"),
    });
  }

  const expectedStartingPrice = Math.max(
    1,
    computeStartingPriceFromServices([...payload.services])
  );
  if (payload.startingPriceAzn !== expectedStartingPrice) {
    issues.push({
      severity: 'error',
      code: 'PAYLOAD_CONSISTENCY_MISMATCH',
      path: 'startingPriceAzn',
      message: tx("admin.m7b7b413c22", {v0: payload.startingPriceAzn, v1: expectedStartingPrice}),
    });
  }

  const staffMapKeys = Object.keys(payload.staffById);
  if (staffMapKeys.length !== payload.staff.length) {
    issues.push({
      severity: 'error',
      code: 'PAYLOAD_CONSISTENCY_MISMATCH',
      path: 'staffById',
      message: tx("admin.mbb1c027b76", {v0: payload.staff.length, v1: staffMapKeys.length}),
    });
  }

  for (let i = 0; i < payload.staff.length; i++) {
    const m = payload.staff[i];
    const mapped = payload.staffById[m.id];
    if (
      !mapped ||
      mapped.id !== m.id ||
      mapped.salonId !== payload.salonId ||
      m.salonId !== payload.salonId ||
      mapped.fullName !== m.fullName ||
      mapped.role !== m.role ||
      mapped.experienceYears !== m.experienceYears ||
      mapped.rating !== m.rating ||
      mapped.isActive !== m.isActive ||
      mapped.allowOutsideSalonHours !== m.allowOutsideSalonHours ||
      stableJsonStringify(mapped.qualifiedServiceIds) !==
        stableJsonStringify(m.qualifiedServiceIds)
    ) {
      issues.push({
        severity: 'error',
        code: 'PAYLOAD_CONSISTENCY_MISMATCH',
        path: `staffById.${m.id}`,
        message: tx("admin.m0feebba6b7", {v0: m.fullName || m.id}),
      });
      continue;
    }

    for (const qId of mapped.qualifiedServiceIds) {
      if (!payload.servicesById[qId]) {
        issues.push({
          severity: 'error',
          code: 'UNKNOWN_QUALIFIED_SERVICE_ID',
          path: `staffById.${m.id}.qualifiedServiceIds`,
          message: tx("admin.m96b1616eb8", {v0: m.fullName, v1: qId}),
        });
      }
    }

    const dayKeys: StaffDayKey[] = [
      'mon',
      'tue',
      'wed',
      'thu',
      'fri',
      'sat',
      'sun',
    ];
    for (const dayKey of dayKeys) {
      const legacyDay = m.weeklySchedule.find((d) => d.dayKey === dayKey);
      const mapDay = mapped.scheduleByDay[dayKey];
      if (!legacyDay || !mapDay) {
        issues.push({
          severity: 'error',
          code: 'PAYLOAD_CONSISTENCY_MISMATCH',
          path: `staffById.${m.id}.scheduleByDay.${dayKey}`,
          message: tx("admin.me972544434", {v0: m.fullName, v1: dayKey}),
        });
        continue;
      }

      if (legacyDay.isDayOff !== mapDay.isDayOff) {
        issues.push({
          severity: 'error',
          code: 'PAYLOAD_CONSISTENCY_MISMATCH',
          path: `staffById.${m.id}.scheduleByDay.${dayKey}.isDayOff`,
          message: tx("admin.mcf400f61e9", {v0: m.fullName, v1: dayKey}),
        });
      } else if (!legacyDay.isDayOff) {
        if (
          minutesToHHMM(mapDay.startMin) !== legacyDay.startTime ||
          minutesToHHMM(mapDay.endMin) !== legacyDay.endTime ||
          mapDay.hasBreak !== legacyDay.hasBreak ||
          (mapDay.hasBreak &&
            (minutesToHHMM(mapDay.breakStartMin) !== legacyDay.breakStart ||
              minutesToHHMM(mapDay.breakEndMin) !== legacyDay.breakEnd))
        ) {
          issues.push({
            severity: 'error',
            code: 'PAYLOAD_CONSISTENCY_MISMATCH',
            path: `staffById.${m.id}.scheduleByDay.${dayKey}`,
            message: tx("admin.m861050762f", {v0: m.fullName, v1: dayKey}),
          });
        }
      }
    }
  }

  return issues;
}

/**
 * PHASE 2C Preparation Builder #1:
 * Creates a fully validated dual-write payload for new salon registration.
 * Does NOT write to Firestore.
 */
export function buildDualWriteNewSalonCreatePayload(input: {
  draft: SalonRegistrationDraft;
  authenticatedUid: string;
  salonId: string;
  allowOutsideSalonHours?: boolean;
}): DualWriteBuildResult<DualWriteCreatePayload> {
  const issues: DualWriteIssue[] = [];
  const salonId = input.salonId.trim();
  const ownerUid = input.authenticatedUid.trim();

  if (!VALID_FIRESTORE_ID_REGEX.test(salonId)) {
    issues.push({
      severity: 'error',
      code: 'INVALID_SALON_ID',
      path: 'salonId',
      message: tx("admin.mc95fe6c1d2", {v0: input.salonId}),
    });
  }
  if (!VALID_FIRESTORE_ID_REGEX.test(ownerUid)) {
    issues.push({
      severity: 'error',
      code: 'MISSING_OWNER_UID',
      path: 'ownerUid',
      message: tx("admin.m5d7f80c6d1"),
    });
  }

  const regValidation = validateSalonRegistrationAll(input.draft);
  if (!regValidation.isValid) {
    Object.entries(regValidation.errors).forEach(([field, msg]) => {
      if (msg) {
        issues.push({
          severity: 'error',
          code: 'BUSINESS_FIELD_VALIDATION_FAILED',
          path: field,
          message: msg,
        });
      }
    });
  }

  const cleanHours = sanitizeWorkingHoursForDualWrite(input.draft.workingHours);
  const whResult = parseSalonWorkingHoursToDayMap(cleanHours);
  issues.push(...whResult.issues);

  const servicesResult = buildCanonicalAndLegacyServices(
    input.draft.services,
    salonId
  );
  issues.push(...servicesResult.issues);

  const errorsBeforeConsistency = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  if (errorsBeforeConsistency.length > 0 || !whResult.salonScheduleByDay) {
    return {
      isValid: false,
      payload: null,
      errors: errorsBeforeConsistency,
      warnings,
    };
  }

  const allowOutsideSalonHours = Boolean(input.allowOutsideSalonHours);
  const classification = classificationForWrite(input.draft);
  const startingPriceAzn = Math.max(
    1,
    computeStartingPriceFromServices(servicesResult.services)
  );
  const staffById: Record<string, StaffMemberMapEntry> = {};
  const staff: DualWriteLegacyStaffEntry[] = [];

  const canonicalFingerprint = computeCanonicalFingerprint({
    allowOutsideSalonHours,
    servicesById: servicesResult.servicesById,
    staffById,
    salonScheduleByDay: whResult.salonScheduleByDay,
  });

  const payload: DualWriteCreatePayload = {
    id: salonId,
    slug: buildSalonSlug(input.draft.name, salonId.slice(-4)),
    tenantId: `tenant-${salonId}`.slice(0, 128),
    ownerUid,
    approvalStatus: 'pending',
    salonType: input.draft.salonType,
    name: clampText(input.draft.name, 100),
    ...classification,
    tagline: clampText(input.draft.tagline, 200),
    description: clampText(input.draft.description, 1500),
    city: input.draft.city,
    district: clampText(input.draft.district, 80),
    address: clampText(input.draft.address, 180),
    businessPhone: clampText(input.draft.businessPhone, 30),
    instagramHandle: clampText(input.draft.instagramHandle || '', 60),
    rating: 0,
    reviewCount: 0,
    startingPriceAzn,
    isOpenNow: true,
    todayHours: computeTodayHoursSummary(cleanHours),
    isFeatured: false,
    coverImageKey: input.draft.coverImageKey,
    highlights: [
      DATA.d5815ff7e0f,
      DATA.d273b7ae0a1,
    ],
    allowOutsideSalonHours,
    workingHours: cleanHours,
    services: servicesResult.services,
    staff,
    servicesById: servicesResult.servicesById,
    staffById,
    salonScheduleByDay: whResult.salonScheduleByDay,
    schemaVersion: DUAL_WRITE_SCHEMA_VERSION,
    canonicalRevision: 1,
    canonicalFingerprint,
    availableDates: [],
    availableTimeSlots: [],
  };

  const consistencyIssues = verifyDualWritePayloadConsistency({
    salonId,
    startingPriceAzn: payload.startingPriceAzn,
    services: payload.services,
    staff: payload.staff,
    workingHours: payload.workingHours,
    servicesById: payload.servicesById,
    staffById: payload.staffById,
    salonScheduleByDay: payload.salonScheduleByDay,
  });

  if (consistencyIssues.length > 0) {
    return {
      isValid: false,
      payload: null,
      errors: consistencyIssues,
      warnings,
    };
  }

  return {
    isValid: true,
    payload,
    errors: [],
    warnings,
  };
}

/**
 * PHASE 2C Preparation Builder #2:
 * Synchronizes services[], staff[], workingHours[] with servicesById, staffById, and
 * salonScheduleByDay for scheduling/catalog saves while guarding against stale edits.
 * Does NOT write to Firestore.
 */
export function buildDualWriteSchedulingUpdatePayload(input: {
  baseline: DualWriteBaselineSnapshot;
  services: ReadonlyArray<SalonServiceDraft | SalonService>;
  staff: ReadonlyArray<DualWriteStaffInput>;
  workingHours: WorkingHoursDay[];
  allowOutsideSalonHours?: boolean;
  concurrency?: DualWriteConcurrencyExpectation;
}): DualWriteBuildResult<DualWriteSchedulingUpdatePayload> {
  const issues: DualWriteIssue[] = [];
  const salonId = input.baseline.salonId;

  issues.push(
    ...validateDualWriteConcurrencyAndBaseline(input.baseline, input.concurrency)
  );

  // Structural draft validation (length limits, min 1 service, open day check)
  const draftCheck = validateSalonSchedulingDraft({
    services: input.services.map((s) => ({
      id: s.id,
      category: s.category,
      name: s.name,
      description: s.description,
      durationMinutes: s.durationMinutes,
      priceAzn: s.priceAzn,
      isActive: s.isActive,
    })),
    staff: input.staff.map((m) => ({ ...m })),
    workingHours: input.workingHours,
  });

  if (!draftCheck.isValid) {
    if (draftCheck.servicesError) {
      issues.push({
        severity: 'error',
        code: 'BUSINESS_FIELD_VALIDATION_FAILED',
        path: 'services',
        message: draftCheck.servicesError,
      });
    }
    if (draftCheck.workingHoursError) {
      issues.push({
        severity: 'error',
        code: 'WORKING_HOURS_VALIDATION_FAILED',
        path: 'workingHours',
        message: draftCheck.workingHoursError,
      });
    }
    for (const [staffId, staffErr] of Object.entries(draftCheck.staffErrors)) {
      const firstMsg =
        staffErr.fullName ||
        staffErr.role ||
        staffErr.experienceYears ||
        staffErr.schedule;
      if (firstMsg) {
        issues.push({
          severity: 'error',
          code: 'BUSINESS_FIELD_VALIDATION_FAILED',
          path: `staff.${staffId}`,
          message: firstMsg,
        });
      }
    }
  }

  const cleanHours = sanitizeWorkingHoursForDualWrite(input.workingHours);
  const whResult = parseSalonWorkingHoursToDayMap(cleanHours);
  issues.push(...whResult.issues);

  const servicesResult = buildCanonicalAndLegacyServices(input.services, salonId);
  issues.push(...servicesResult.issues);

  const allowOutsideSalonHours =
    input.allowOutsideSalonHours !== undefined
      ? Boolean(input.allowOutsideSalonHours)
      : Boolean(input.baseline.allowOutsideSalonHours);

  const staffResult = buildCanonicalAndLegacyStaff(input.staff, {
    salonId,
    servicesById: servicesResult.servicesById,
    salonScheduleByDay: whResult.salonScheduleByDay,
    salonAllowOutsideSalonHours: allowOutsideSalonHours,
  });
  issues.push(...staffResult.issues);

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  if (errors.length > 0 || !whResult.salonScheduleByDay) {
    return {
      isValid: false,
      payload: null,
      errors,
      warnings,
    };
  }

  const startingPriceAzn = Math.max(
    1,
    computeStartingPriceFromServices(servicesResult.services)
  );
  const nextRevision = (input.baseline.canonicalRevision ?? 0) + 1;
  const canonicalFingerprint = computeCanonicalFingerprint({
    allowOutsideSalonHours,
    servicesById: servicesResult.servicesById,
    staffById: staffResult.staffById,
    salonScheduleByDay: whResult.salonScheduleByDay,
  });

  const payload: DualWriteSchedulingUpdatePayload = {
    services: servicesResult.services,
    staff: staffResult.staff,
    workingHours: cleanHours,
    allowOutsideSalonHours,
    startingPriceAzn,
    todayHours: computeTodayHoursSummary(cleanHours),
    servicesById: servicesResult.servicesById,
    staffById: staffResult.staffById,
    salonScheduleByDay: whResult.salonScheduleByDay,
    schemaVersion: DUAL_WRITE_SCHEMA_VERSION,
    canonicalRevision: nextRevision,
    canonicalFingerprint,
  };

  const consistencyIssues = verifyDualWritePayloadConsistency({
    salonId,
    startingPriceAzn: payload.startingPriceAzn,
    services: payload.services,
    staff: payload.staff,
    workingHours: payload.workingHours,
    servicesById: payload.servicesById,
    staffById: payload.staffById,
    salonScheduleByDay: payload.salonScheduleByDay,
  });

  if (consistencyIssues.length > 0) {
    return {
      isValid: false,
      payload: null,
      errors: consistencyIssues,
      warnings,
    };
  }

  return {
    isValid: true,
    payload,
    errors: [],
    warnings,
  };
}

/**
 * PHASE 2C Preparation Builder #3:
 * Builds a complete dual-write payload for owner general profile edits while preserving and
 * re-validating existing staff[], staffById, and qualifiedServiceIds from the authoritative baseline.
 * Does NOT write to Firestore.
 */
export function buildDualWriteOwnerSalonUpdatePayload(input: {
  baseline: DualWriteBaselineSnapshot;
  editInput: SalonEditInput;
  allowOutsideSalonHours?: boolean;
  concurrency?: DualWriteConcurrencyExpectation;
}): DualWriteBuildResult<DualWriteOwnerSalonUpdatePayload> {
  const issues: DualWriteIssue[] = [];
  const salonId = input.baseline.salonId;

  issues.push(
    ...validateDualWriteConcurrencyAndBaseline(input.baseline, input.concurrency)
  );

  const step1 = validateSalonStep1(input.editInput);
  const step2 = validateSalonStep2(input.editInput);
  const step3 = validateSalonStep3(input.editInput);
  for (const errMap of [step1.errors, step2.errors, step3.errors]) {
    Object.entries(errMap).forEach(([field, msg]) => {
      if (msg) {
        issues.push({
          severity: 'error',
          code: 'BUSINESS_FIELD_VALIDATION_FAILED',
          path: field,
          message: msg,
        });
      }
    });
  }

  const cleanHours = sanitizeWorkingHoursForDualWrite(
    input.editInput.workingHours
  );
  const whResult = parseSalonWorkingHoursToDayMap(cleanHours);
  issues.push(...whResult.issues);

  const servicesResult = buildCanonicalAndLegacyServices(
    input.editInput.services,
    salonId
  );
  issues.push(...servicesResult.issues);

  const allowOutsideSalonHours =
    input.allowOutsideSalonHours !== undefined
      ? Boolean(input.allowOutsideSalonHours)
      : Boolean(input.baseline.allowOutsideSalonHours);

  const baselineStaff = input.baseline.staff ?? [];
  const staffResult = buildCanonicalAndLegacyStaff(baselineStaff, {
    salonId,
    servicesById: servicesResult.servicesById,
    salonScheduleByDay: whResult.salonScheduleByDay,
    salonAllowOutsideSalonHours: allowOutsideSalonHours,
  });
  issues.push(...staffResult.issues);

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  if (errors.length > 0 || !whResult.salonScheduleByDay) {
    return {
      isValid: false,
      payload: null,
      errors,
      warnings,
    };
  }

  const classification = classificationForWrite(input.editInput);
  const startingPriceAzn = Math.max(
    1,
    computeStartingPriceFromServices(servicesResult.services)
  );
  const nextRevision = (input.baseline.canonicalRevision ?? 0) + 1;
  const canonicalFingerprint = computeCanonicalFingerprint({
    allowOutsideSalonHours,
    servicesById: servicesResult.servicesById,
    staffById: staffResult.staffById,
    salonScheduleByDay: whResult.salonScheduleByDay,
  });

  const payload: DualWriteOwnerSalonUpdatePayload = {
    name: clampText(input.editInput.name, 100),
    salonType: input.editInput.salonType,
    ...classification,
    tagline: clampText(input.editInput.tagline, 200),
    description: clampText(input.editInput.description, 1500),
    city: input.editInput.city,
    district: clampText(input.editInput.district, 80),
    address: clampText(input.editInput.address, 180),
    businessPhone: clampText(input.editInput.businessPhone, 30),
    instagramHandle: clampText(input.editInput.instagramHandle || '', 60),
    startingPriceAzn,
    isOpenNow: Boolean(input.editInput.isOpenNow),
    todayHours: computeTodayHoursSummary(cleanHours),
    coverImageKey: input.editInput.coverImageKey,
    allowOutsideSalonHours,
    workingHours: cleanHours,
    services: servicesResult.services,
    staff: staffResult.staff,
    servicesById: servicesResult.servicesById,
    staffById: staffResult.staffById,
    salonScheduleByDay: whResult.salonScheduleByDay,
    schemaVersion: DUAL_WRITE_SCHEMA_VERSION,
    canonicalRevision: nextRevision,
    canonicalFingerprint,
  };

  const consistencyIssues = verifyDualWritePayloadConsistency({
    salonId,
    startingPriceAzn: payload.startingPriceAzn,
    services: payload.services,
    staff: payload.staff,
    workingHours: payload.workingHours,
    servicesById: payload.servicesById,
    staffById: payload.staffById,
    salonScheduleByDay: payload.salonScheduleByDay,
  });

  if (consistencyIssues.length > 0) {
    return {
      isValid: false,
      payload: null,
      errors: consistencyIssues,
      warnings,
    };
  }

  return {
    isValid: true,
    payload,
    errors: [],
    warnings,
  };
}

/**
 * Convenience helper for single-domain edits (services only, staff only, or schedule only)
 * built against an authoritative baseline document with stale-state protection.
 */
export function buildDualWriteIncrementalEditPayload(params: {
  baseline: DualWriteBaselineSnapshot;
  editedServices?: ReadonlyArray<SalonServiceDraft | SalonService>;
  editedStaff?: ReadonlyArray<DualWriteStaffInput>;
  editedWorkingHours?: WorkingHoursDay[];
  allowOutsideSalonHours?: boolean;
  concurrency?: DualWriteConcurrencyExpectation;
}): DualWriteBuildResult<DualWriteSchedulingUpdatePayload> {
  return buildDualWriteSchedulingUpdatePayload({
    baseline: params.baseline,
    services: params.editedServices ?? params.baseline.services ?? [],
    staff: params.editedStaff ?? params.baseline.staff ?? [],
    workingHours: params.editedWorkingHours ?? params.baseline.workingHours ?? [],
    allowOutsideSalonHours: params.allowOutsideSalonHours,
    concurrency: params.concurrency,
  });
}

/**
 * Assertion helper for future transactional save handlers: throws DualWriteValidationError
 * with Azerbaijani error details if payload validation or stale-state checks fail.
 */
export function assertValidDualWriteResult<TPayload>(
  result: DualWriteBuildResult<TPayload>
): TPayload {
  if (!result.isValid) {
    throw new DualWriteValidationError(result.errors);
  }
  return result.payload;
}
