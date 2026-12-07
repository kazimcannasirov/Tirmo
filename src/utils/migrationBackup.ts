import {BRAND_STORAGE_PREFIX} from '../config/brand';
import { tx } from "../i18n/core";
import type { StaffDayKey, WorkingHoursDay } from '../types/salon';
import {
  transformSalonToKeyedMaps,
  type SalonMapTransformResult,
  type SalonServiceMapEntry,
  type StaffMemberMapEntry,
  type StaffScheduleByDay,
  type TransformValidationIssue,
} from './salonMapTransform';
import { STAFF_WEEK_DAYS } from './salonScheduling';

export const BACKUP_SCHEMA_VERSION = 'salonbook-backup-v1' as const;

export type JsonSafePrimitive = string | number | boolean | null;
export type JsonSafeValue =
  | JsonSafePrimitive
  | JsonSafeValue[]
  | { [key: string]: JsonSafeValue };

export interface RawFirestoreSalonDocument {
  id: string;
  rawData: Record<string, unknown>;
}

export interface SerializedBackupDocument {
  id: string;
  path: string;
  data: Record<string, JsonSafeValue>;
}

export type PreservationIssueCode =
  | 'SERVICE_COUNT_MISMATCH'
  | 'LOST_SERVICE_ID'
  | 'MODIFIED_SERVICE_PRICE'
  | 'MODIFIED_SERVICE_DURATION'
  | 'MODIFIED_SERVICE_ACTIVE_STATUS'
  | 'MODIFIED_SERVICE_FIELD'
  | 'STAFF_COUNT_MISMATCH'
  | 'LOST_STAFF_ID'
  | 'MODIFIED_STAFF_FIELD'
  | 'MODIFIED_STAFF_ACTIVE_STATUS'
  | 'LOST_OUTSIDE_HOURS_PERMISSION'
  | 'LOST_OR_CHANGED_QUALIFICATIONS'
  | 'MISSING_PROPOSED_SCHEDULE'
  | 'LOST_OR_CHANGED_SCHEDULE';

export interface PreservationCheckIssue {
  severity: 'error';
  code: PreservationIssueCode;
  path: string;
  message: string;
}

export interface MigrationPreservationResult {
  servicesPreserved: boolean;
  staffPreserved: boolean;
  pricesPreserved: boolean;
  durationsPreserved: boolean;
  schedulesPreserved: boolean;
  qualificationsPreserved: boolean;
  outsideHoursPermissionsPreserved: boolean;
  allPreserved: boolean;
  issues: PreservationCheckIssue[];
}

export interface SalonMigrationPreviewItem {
  salonId: string;
  salonName: string;
  status: 'ready' | 'attention_required';
  existing: {
    allowOutsideSalonHours: boolean | null;
    workingHours: JsonSafeValue;
    services: JsonSafeValue;
    staff: JsonSafeValue;
    serviceCount: number;
    staffCount: number;
  };
  proposed: {
    servicesById: Record<string, SalonServiceMapEntry>;
    staffById: Record<string, StaffMemberMapEntry>;
    salonScheduleByDay: StaffScheduleByDay | null;
  };
  preservation: MigrationPreservationResult;
  transformErrors: TransformValidationIssue[];
  transformWarnings: TransformValidationIssue[];
}

export interface SalonBackupBundle {
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedAtIso: string;
  databaseId: string;
  collection: 'salons';
  documentCount: number;
  integritySummary: {
    totalSalons: number;
    readySalonsCount: number;
    attentionRequiredCount: number;
    preservationErrorsCount: number;
  };
  documents: SerializedBackupDocument[];
}

export interface PreparedBackupAndPreview {
  bundle: SalonBackupBundle;
  jsonString: string;
  byteSize: number;
  suggestedFileName: string;
  previews: SalonMigrationPreviewItem[];
}

const VALID_DAY_KEYS: StaffDayKey[] = STAFF_WEEK_DAYS.map((d) => d.dayKey);

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  // Fallback for environments without btoa
  const BufferCtor = (globalThis as { Buffer?: { from: (arr: Uint8Array) => { toString: (enc: string) => string } } }).Buffer;
  return BufferCtor ? BufferCtor.from(bytes).toString('base64') : '';
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Safely serializes arbitrary Firestore document field values (Timestamps, Dates,
 * GeoPoints, DocumentReferences, Bytes, Maps, Sets, BigInts, non-finite numbers)
 * into deterministic, lossless JSON-safe structures without ever throwing.
 */
export function serializeFirestoreValue(
  value: unknown,
  seen: WeakSet<object> = new WeakSet()
): JsonSafeValue {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    if (Number.isFinite(value)) {
      return Object.is(value, -0) ? 0 : value;
    }
    return {
      __firestoreType: 'NonFiniteNumber',
      value: String(value),
    };
  }

  if (typeof value === 'bigint') {
    return {
      __firestoreType: 'BigInt',
      value: value.toString(),
    };
  }

  if (typeof value === 'function' || typeof value === 'symbol') {
    return null;
  }

  if (value instanceof Date) {
    return {
      __firestoreType: 'Date',
      iso: Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString(),
      ms: Number.isNaN(value.getTime()) ? null : value.getTime(),
    };
  }

  if (typeof value === 'object') {
    if (seen.has(value)) {
      return { __firestoreType: 'CircularReference' };
    }
    seen.add(value);

    try {
      // Firestore Timestamp / Timestamp-like object
      const rec = value as Record<string, unknown>;
      if (
        typeof rec.toDate === 'function' &&
        typeof rec.seconds === 'number' &&
        typeof rec.nanoseconds === 'number'
      ) {
        const dt = (rec.toDate as () => Date)();
        return {
          __firestoreType: 'Timestamp',
          seconds: rec.seconds,
          nanoseconds: rec.nanoseconds,
          iso:
            dt instanceof Date && !Number.isNaN(dt.getTime())
              ? dt.toISOString()
              : null,
        };
      }

      if (
        typeof rec._seconds === 'number' &&
        typeof rec._nanoseconds === 'number' &&
        Object.keys(rec).length <= 3
      ) {
        const ms = rec._seconds * 1000 + Math.floor(rec._nanoseconds / 1e6);
        const dt = new Date(ms);
        return {
          __firestoreType: 'Timestamp',
          seconds: rec._seconds,
          nanoseconds: rec._nanoseconds,
          iso: Number.isNaN(dt.getTime()) ? null : dt.toISOString(),
        };
      }

      // Firestore Bytes / Uint8Array
      if (typeof rec.toBase64 === 'function' && typeof rec.toUint8Array === 'function') {
        return {
          __firestoreType: 'Bytes',
          base64: String((rec.toBase64 as () => string)()),
        };
      }
      if (value instanceof Uint8Array) {
        return {
          __firestoreType: 'Bytes',
          base64: uint8ArrayToBase64(value),
        };
      }

      // Firestore GeoPoint
      if (
        typeof rec.latitude === 'number' &&
        typeof rec.longitude === 'number' &&
        (typeof rec.isEqual === 'function' ||
          Object.keys(rec).every((k) => k === 'latitude' || k === 'longitude'))
      ) {
        return {
          __firestoreType: 'GeoPoint',
          latitude: rec.latitude,
          longitude: rec.longitude,
        };
      }

      // Firestore DocumentReference
      if (
        typeof rec.path === 'string' &&
        typeof rec.id === 'string' &&
        ('firestore' in rec || typeof rec.withConverter === 'function')
      ) {
        return {
          __firestoreType: 'DocumentReference',
          id: rec.id,
          path: rec.path,
        };
      }

      if (Array.isArray(value)) {
        return value.map((item) => serializeFirestoreValue(item, seen));
      }

      if (value instanceof Set) {
        return {
          __firestoreType: 'Set',
          values: Array.from(value).map((item) =>
            serializeFirestoreValue(item, seen)
          ),
        };
      }

      if (value instanceof Map) {
        return {
          __firestoreType: 'Map',
          entries: Array.from(value.entries()).map(([k, v]) => [
            serializeFirestoreValue(k, seen),
            serializeFirestoreValue(v, seen),
          ]),
        };
      }

      // Plain object or other record
      const out: { [key: string]: JsonSafeValue } = {};
      const keys = Object.keys(rec);
      for (const key of keys) {
        const propVal = rec[key];
        if (propVal === undefined || typeof propVal === 'function') {
          continue;
        }
        out[key] = serializeFirestoreValue(propVal, seen);
      }
      // Preserve non-plain prototype marker if it's an unexpected class instance
      if (!isPlainObject(value) && typeof rec.toString === 'function') {
        const protoName = value.constructor?.name;
        if (protoName && protoName !== 'Object' && keys.length === 0) {
          return {
            __firestoreType: protoName,
            value: String(value),
          };
        }
      }
      return out;
    } finally {
      seen.delete(value);
    }
  }

  return String(value);
}

export function serializeFirestoreRecord(
  data: Record<string, unknown>
): Record<string, JsonSafeValue> {
  const result = serializeFirestoreValue(data);
  return isPlainObject(result)
    ? (result as Record<string, JsonSafeValue>)
    : {};
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Verifies lossless equivalence between a salon's existing services[] / staff[] / weeklySchedule[]
 * and the proposed servicesById / staffById / scheduleByDay maps.
 * Reports explicit Azerbaijani errors whenever any ID, price, duration, active flag,
 * schedule boundary, qualification link, or outside-salon-hours permission would be lost or changed.
 */
export function verifyMigrationDataPreservation(
  rawDoc: RawFirestoreSalonDocument,
  transformResult: SalonMapTransformResult
): MigrationPreservationResult {
  const issues: PreservationCheckIssue[] = [];
  const raw = rawDoc.rawData;
  const rawServices = Array.isArray(raw.services) ? raw.services : [];
  const rawStaff = Array.isArray(raw.staff) ? raw.staff : [];
  const salonOutsideFlag = raw.allowOutsideSalonHours === true;

  let servicesPreserved = true;
  let pricesPreserved = true;
  let durationsPreserved = true;

  if (
    rawServices.length !== Object.keys(transformResult.servicesById).length
  ) {
    servicesPreserved = false;
    issues.push({
      severity: 'error',
      code: 'SERVICE_COUNT_MISMATCH',
      path: 'services',
      message: tx("admin.m13a3287819", {v0: rawServices.length, v1: Object.keys(transformResult.servicesById).length}),
    });
  }

  rawServices.forEach((rawItem, idx) => {
    const path = `services[${idx}]`;
    if (!isPlainObject(rawItem) && typeof rawItem !== 'object') {
      servicesPreserved = false;
      issues.push({
        severity: 'error',
        code: 'LOST_SERVICE_ID',
        path,
        message: tx("admin.mab302093d1"),
      });
      return;
    }
    const item = rawItem as Record<string, unknown>;
    const rawId = typeof item.id === 'string' ? item.id : '';
    const mapped = rawId ? transformResult.servicesById[rawId] : undefined;

    if (!mapped) {
      servicesPreserved = false;
      issues.push({
        severity: 'error',
        code: 'LOST_SERVICE_ID',
        path: `${path}.id`,
        message: tx("admin.mcb4a397b8a", {v0: rawId || tx("admin.m22748dcebc")}),
      });
      return;
    }

    const expectedName = typeof item.name === 'string' ? item.name.trim() : '';
    if (mapped.name !== expectedName) {
      servicesPreserved = false;
      issues.push({
        severity: 'error',
        code: 'MODIFIED_SERVICE_FIELD',
        path: `${path}.name`,
        message: tx("admin.m21c87985dd", {v0: expectedName, v1: mapped.name}),
      });
    }

    if (mapped.priceAzn !== item.priceAzn) {
      pricesPreserved = false;
      issues.push({
        severity: 'error',
        code: 'MODIFIED_SERVICE_PRICE',
        path: `${path}.priceAzn`,
        message: tx("admin.mfc30cb2b2a", {v0: mapped.name || rawId, v1: String(item.priceAzn), v2: mapped.priceAzn}),
      });
    }

    if (mapped.durationMinutes !== item.durationMinutes) {
      durationsPreserved = false;
      issues.push({
        severity: 'error',
        code: 'MODIFIED_SERVICE_DURATION',
        path: `${path}.durationMinutes`,
        message: tx("admin.m270afeb4f6", {v0: mapped.name || rawId, v1: String(item.durationMinutes), v2: mapped.durationMinutes}),
      });
    }

    const expectedActive = item.isActive !== false;
    if (mapped.isActive !== expectedActive) {
      servicesPreserved = false;
      issues.push({
        severity: 'error',
        code: 'MODIFIED_SERVICE_ACTIVE_STATUS',
        path: `${path}.isActive`,
        message: tx("admin.mdedccb5899", {v0: mapped.name || rawId}),
      });
    }
  });

  let staffPreserved = true;
  let schedulesPreserved = true;
  let qualificationsPreserved = true;
  let outsideHoursPermissionsPreserved = true;

  if (rawStaff.length !== Object.keys(transformResult.staffById).length) {
    staffPreserved = false;
    issues.push({
      severity: 'error',
      code: 'STAFF_COUNT_MISMATCH',
      path: 'staff',
      message: tx("admin.m17f3455339", {v0: rawStaff.length, v1: Object.keys(transformResult.staffById).length}),
    });
  }

  rawStaff.forEach((rawMember, idx) => {
    const path = `staff[${idx}]`;
    if (typeof rawMember !== 'object' || rawMember === null) {
      staffPreserved = false;
      issues.push({
        severity: 'error',
        code: 'LOST_STAFF_ID',
        path,
        message: tx("admin.m599452d866"),
      });
      return;
    }

    const member = rawMember as Record<string, unknown>;
    const rawId = typeof member.id === 'string' ? member.id : '';
    const mapped = rawId ? transformResult.staffById[rawId] : undefined;
    const rawScheduleForCheck = Array.isArray(member.weeklySchedule)
      ? (member.weeklySchedule as Array<Record<string, unknown>>)
      : [];

    if (!mapped) {
      staffPreserved = false;
      schedulesPreserved = false;
      issues.push({
        severity: 'error',
        code: 'LOST_STAFF_ID',
        path: `${path}.id`,
        message: tx("admin.mcb2bb7274e", {v0: rawId || tx("admin.m22748dcebc")}),
      });
      if (rawScheduleForCheck.length === 0) {
        issues.push({
          severity: 'error',
          code: 'MISSING_PROPOSED_SCHEDULE',
          path: `${path}.weeklySchedule`,
          message: tx("admin.mcf163719c8", {v0: typeof member.fullName === 'string' && member.fullName.trim() ? member.fullName.trim() : rawId || tx("admin.mb535933d2e")}),
        });
      }
      return;
    }

    const expectedFullName =
      typeof member.fullName === 'string' ? member.fullName.trim() : '';
    const expectedRole =
      typeof member.role === 'string' ? member.role.trim() : '';
    if (mapped.fullName !== expectedFullName || mapped.role !== expectedRole) {
      staffPreserved = false;
      issues.push({
        severity: 'error',
        code: 'MODIFIED_STAFF_FIELD',
        path,
        message: tx("admin.m3e406f653f", {v0: rawId}),
      });
    }

    const expectedActive = member.isActive !== false;
    if (mapped.isActive !== expectedActive) {
      staffPreserved = false;
      issues.push({
        severity: 'error',
        code: 'MODIFIED_STAFF_ACTIVE_STATUS',
        path: `${path}.isActive`,
        message: tx("admin.m790e10cf41", {v0: mapped.fullName || rawId}),
      });
    }

    const expectedOutsideAllowed =
      typeof member.allowOutsideSalonHours === 'boolean'
        ? member.allowOutsideSalonHours
        : salonOutsideFlag;
    if (mapped.allowOutsideSalonHours !== expectedOutsideAllowed) {
      outsideHoursPermissionsPreserved = false;
      issues.push({
        severity: 'error',
        code: 'LOST_OUTSIDE_HOURS_PERMISSION',
        path: `${path}.allowOutsideSalonHours`,
        message: tx("admin.mca6239c3c6", {v0: mapped.fullName || rawId, v1: String(expectedOutsideAllowed)}),
      });
    }

    // Qualification links verification
    const rawQuals = Array.isArray(member.qualifiedServiceIds)
      ? member.qualifiedServiceIds
      : [];
    const qualsMatch =
      rawQuals.length === mapped.qualifiedServiceIds.length &&
      rawQuals.every((qId, qIdx) => qId === mapped.qualifiedServiceIds[qIdx]);
    if (!qualsMatch) {
      qualificationsPreserved = false;
      issues.push({
        severity: 'error',
        code: 'LOST_OR_CHANGED_QUALIFICATIONS',
        path: `${path}.qualifiedServiceIds`,
        message: tx("admin.md79d512373", {v0: mapped.fullName || rawId}),
      });
    }

    // 7-day weekly schedule verification
    const rawSchedule = Array.isArray(member.weeklySchedule)
      ? (member.weeklySchedule as Array<Record<string, unknown>>)
      : [];
    if (rawSchedule.length === 0) {
      schedulesPreserved = false;
      issues.push({
        severity: 'error',
        code: 'MISSING_PROPOSED_SCHEDULE',
        path: `${path}.weeklySchedule`,
        message: tx("admin.m65d17ba8d4", {v0: mapped.fullName || rawId}),
      });
    } else {
      for (const dayKey of VALID_DAY_KEYS) {
        const rawDay = rawSchedule.find((d) => d?.dayKey === dayKey);
        const mappedDay = mapped.scheduleByDay[dayKey];
        if (!rawDay || !mappedDay) {
          schedulesPreserved = false;
          issues.push({
            severity: 'error',
            code: 'LOST_OR_CHANGED_SCHEDULE',
            path: `${path}.weeklySchedule.${dayKey}`,
            message: tx("admin.m672832928d", {v0: mapped.fullName || rawId, v1: dayKey}),
          });
          continue;
        }

        const rawIsOff = rawDay.isDayOff === true;
        if (mappedDay.isDayOff !== rawIsOff) {
          schedulesPreserved = false;
          issues.push({
            severity: 'error',
            code: 'LOST_OR_CHANGED_SCHEDULE',
            path: `${path}.weeklySchedule.${dayKey}.isDayOff`,
            message: tx("admin.m8b8b1ce8f8", {v0: mapped.fullName || rawId, v1: dayKey}),
          });
          continue;
        }

        if (!rawIsOff) {
          const rawStart =
            typeof rawDay.startTime === 'string' ? rawDay.startTime.trim() : '';
          const rawEnd =
            typeof rawDay.endTime === 'string' ? rawDay.endTime.trim() : '';
          if (
            minutesToHHMM(mappedDay.startMin) !== rawStart ||
            minutesToHHMM(mappedDay.endMin) !== rawEnd
          ) {
            schedulesPreserved = false;
            issues.push({
              severity: 'error',
              code: 'LOST_OR_CHANGED_SCHEDULE',
              path: `${path}.weeklySchedule.${dayKey}`,
              message: tx("admin.m888996d2d7", {v0: mapped.fullName || rawId, v1: dayKey, v2: rawStart, v3: rawEnd}),
            });
          }

          const rawHasBreak = rawDay.hasBreak === true;
          if (mappedDay.hasBreak !== rawHasBreak) {
            schedulesPreserved = false;
            issues.push({
              severity: 'error',
              code: 'LOST_OR_CHANGED_SCHEDULE',
              path: `${path}.weeklySchedule.${dayKey}.hasBreak`,
              message: tx("admin.m791f57cc39", {v0: mapped.fullName || rawId, v1: dayKey}),
            });
          } else if (rawHasBreak) {
            const rawBStart =
              typeof rawDay.breakStart === 'string'
                ? rawDay.breakStart.trim()
                : '';
            const rawBEnd =
              typeof rawDay.breakEnd === 'string' ? rawDay.breakEnd.trim() : '';
            if (
              minutesToHHMM(mappedDay.breakStartMin) !== rawBStart ||
              minutesToHHMM(mappedDay.breakEndMin) !== rawBEnd
            ) {
              schedulesPreserved = false;
              issues.push({
                severity: 'error',
                code: 'LOST_OR_CHANGED_SCHEDULE',
                path: `${path}.weeklySchedule.${dayKey}.break`,
                message: tx("admin.m4490b150b9", {v0: mapped.fullName || rawId, v1: dayKey, v2: rawBStart, v3: rawBEnd}),
              });
            }
          }
        }
      }
    }
  });

  const allPreserved =
    servicesPreserved &&
    staffPreserved &&
    pricesPreserved &&
    durationsPreserved &&
    schedulesPreserved &&
    qualificationsPreserved &&
    outsideHoursPermissionsPreserved &&
    issues.length === 0;

  return {
    servicesPreserved,
    staffPreserved,
    pricesPreserved,
    durationsPreserved,
    schedulesPreserved,
    qualificationsPreserved,
    outsideHoursPermissionsPreserved,
    allPreserved,
    issues,
  };
}

/**
 * Builds a strictly read-only migration preview showing existing arrays alongside
 * proposed keyed maps + preservation verification for every salon document.
 * Does NOT include private owner/customer PII (phone, email, ownerUid).
 */
export function buildSalonsMigrationPreview(
  rawDocs: ReadonlyArray<RawFirestoreSalonDocument>
): SalonMigrationPreviewItem[] {
  return rawDocs.map((docItem, index) => {
    const raw = docItem.rawData;
    const salonId = docItem.id || tx("admin.mf2eb5865b9", {v0: index + 1});
    const salonName =
      typeof raw.name === 'string' && raw.name.trim().length > 0
        ? raw.name.trim()
        : tx("admin.m373ff15c32");

    const transformResult = transformSalonToKeyedMaps({
      id: salonId,
      allowOutsideSalonHours: raw.allowOutsideSalonHours,
      workingHours: raw.workingHours,
      services: raw.services,
      staff: raw.staff,
    });

    const preservation = verifyMigrationDataPreservation(
      docItem,
      transformResult
    );

    const isReady =
      transformResult.isValid &&
      !transformResult.requiresManualReview &&
      preservation.allPreserved;

    const existingServices = Array.isArray(raw.services) ? raw.services : [];
    const existingStaff = Array.isArray(raw.staff) ? raw.staff : [];
    const existingHours = Array.isArray(raw.workingHours)
      ? (raw.workingHours as WorkingHoursDay[])
      : [];

    return {
      salonId,
      salonName,
      status: isReady ? 'ready' : 'attention_required',
      existing: {
        allowOutsideSalonHours:
          typeof raw.allowOutsideSalonHours === 'boolean'
            ? raw.allowOutsideSalonHours
            : null,
        workingHours: serializeFirestoreValue(existingHours),
        services: serializeFirestoreValue(existingServices),
        staff: serializeFirestoreValue(existingStaff),
        serviceCount: existingServices.length,
        staffCount: existingStaff.length,
      },
      proposed: {
        servicesById: transformResult.servicesById,
        staffById: transformResult.staffById,
        salonScheduleByDay: transformResult.salonScheduleByDay,
      },
      preservation,
      transformErrors: transformResult.errors,
      transformWarnings: transformResult.warnings,
    };
  });
}

export function buildBackupFileName(exportedAt: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = exportedAt.getUTCFullYear();
  const m = pad(exportedAt.getUTCMonth() + 1);
  const d = pad(exportedAt.getUTCDate());
  const hh = pad(exportedAt.getUTCHours());
  const mm = pad(exportedAt.getUTCMinutes());
  const ss = pad(exportedAt.getUTCSeconds());
  return `${BRAND_STORAGE_PREFIX}-salons-backup-${y}-${m}-${d}_${hh}-${mm}-${ss}Z.json`;
}

export function formatBackupByteSizeAz(byteSize: number): string {
  if (byteSize < 1024) return `${byteSize} B`;
  if (byteSize < 1024 * 1024) return `${(byteSize / 1024).toFixed(1)} KB`;
  return `${(byteSize / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Prepares the complete local JSON backup bundle + read-only migration preview
 * without modifying or mutating any input data.
 */
export function prepareBackupAndMigrationPreview(
  rawDocs: ReadonlyArray<RawFirestoreSalonDocument>,
  options: {
    databaseId: string;
    exportedAt?: Date;
  }
): PreparedBackupAndPreview {
  const exportedAt = options.exportedAt ?? new Date();
  const previews = buildSalonsMigrationPreview(rawDocs);

  const serializedDocs: SerializedBackupDocument[] = rawDocs.map((d) => ({
    id: d.id,
    path: `salons/${d.id}`,
    data: serializeFirestoreRecord(d.rawData),
  }));

  const readySalonsCount = previews.filter((p) => p.status === 'ready').length;
  const attentionRequiredCount = previews.length - readySalonsCount;
  const preservationErrorsCount = previews.reduce(
    (sum, p) => sum + p.preservation.issues.length,
    0
  );

  const bundle: SalonBackupBundle = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAtIso: exportedAt.toISOString(),
    databaseId: options.databaseId,
    collection: 'salons',
    documentCount: serializedDocs.length,
    integritySummary: {
      totalSalons: previews.length,
      readySalonsCount,
      attentionRequiredCount,
      preservationErrorsCount,
    },
    documents: serializedDocs,
  };

  const jsonString = JSON.stringify(bundle, null, 2);
  const byteSize =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(jsonString).byteLength
      : jsonString.length;

  return {
    bundle,
    jsonString,
    byteSize,
    suggestedFileName: buildBackupFileName(exportedAt),
    previews,
  };
}

export const BOOKINGS_BACKUP_SCHEMA_VERSION =
  'salonbook-bookings-backup-v1' as const;

export const NON_ATOMIC_BACKUP_NOTICE_AZ =
  tx("admin.m804e6c591f");

export const NON_ATOMIC_BACKUP_NOTICE_EN =
  'NON_ATOMIC_SNAPSHOT: bookings and slotLocks were read via separate collection queries without a multi-collection point-in-time snapshot.';

export interface BookingsBackupIntegrityIssue {
  severity: 'error' | 'warning';
  collection: 'bookings' | 'slotLocks';
  code:
    | 'MISSING_DOCUMENT_ID'
    | 'DOCUMENT_ID_FIELD_MISMATCH'
    | 'MISSING_REQUIRED_BOOKING_FIELD'
    | 'MISSING_TIMESTAMP_FIELD'
    | 'INVALID_BOOKING_STATUS'
    | 'MISSING_REQUIRED_LOCK_FIELD'
    | 'ORPHAN_LOCK_BOOKING_REF';
  docId: string;
  path: string;
  message: string;
}

export interface BookingsBackupIntegrityResult {
  isValid: boolean;
  bookingsCheckedCount: number;
  slotLocksCheckedCount: number;
  validBookingsCount: number;
  validSlotLocksCount: number;
  unmatchedLockReferencesCount: number;
  errors: BookingsBackupIntegrityIssue[];
  warnings: BookingsBackupIntegrityIssue[];
}

export interface BookingsAndSlotLocksBackupBundle {
  schemaVersion: typeof BOOKINGS_BACKUP_SCHEMA_VERSION;
  exportedAtIso: string;
  databaseId: string;
  isAtomicSnapshot: false;
  snapshotConsistencyNotice: string;
  collections: {
    bookings: {
      documentCount: number;
      documents: SerializedBackupDocument[];
    };
    slotLocks: {
      documentCount: number;
      documents: SerializedBackupDocument[];
    };
  };
  integritySummary: {
    isValid: boolean;
    bookingsCount: number;
    slotLocksCount: number;
    errorCount: number;
    warningCount: number;
    unmatchedLockReferencesCount: number;
  };
}

export interface PreparedBookingsBackup {
  bundle: BookingsAndSlotLocksBackupBundle;
  jsonString: string;
  byteSize: number;
  suggestedFileName: string;
  integrity: BookingsBackupIntegrityResult;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

const VALID_BOOKING_STATUSES = new Set([
  'pending',
  'confirmed',
  'completed',
  'cancelled',
  'no_show',
]);

/**
 * Verifies that every exported booking and slotLock document keeps its exact
 * original Firestore document ID, timestamps, required relational references,
 * statuses, appointment times, and lock fields.
 * Never logs or includes customer personal information (name, phone, note, UID)
 * inside error/warning text.
 */
export function verifyBookingsAndSlotLocksBackupIntegrity(
  rawBookings: ReadonlyArray<RawFirestoreSalonDocument>,
  serializedBookings: ReadonlyArray<SerializedBackupDocument>,
  rawSlotLocks: ReadonlyArray<RawFirestoreSalonDocument>,
  serializedSlotLocks: ReadonlyArray<SerializedBackupDocument>
): BookingsBackupIntegrityResult {
  const issues: BookingsBackupIntegrityIssue[] = [];
  const exportedBookingIds = new Set<string>();
  let validBookingsCount = 0;
  let validSlotLocksCount = 0;
  let unmatchedLockReferencesCount = 0;

  for (let i = 0; i < serializedBookings.length; i++) {
    const ser = serializedBookings[i];
    const raw = rawBookings[i];
    const docId = ser?.id || raw?.id || '';
    const data = ser?.data ?? {};
    let rowValid = true;

    if (!isNonEmptyString(docId) || !raw || ser.id !== raw.id) {
      rowValid = false;
      issues.push({
        severity: 'error',
        collection: 'bookings',
        code: 'MISSING_DOCUMENT_ID',
        docId: docId || `index-${i}`,
        path: `bookings/${docId || `index-${i}`}`,
        message: tx("admin.mc78f6f461b"),
      });
    } else {
      exportedBookingIds.add(docId);
    }

    if (data.id !== undefined && data.id !== docId) {
      rowValid = false;
      issues.push({
        severity: 'error',
        collection: 'bookings',
        code: 'DOCUMENT_ID_FIELD_MISMATCH',
        docId,
        path: `bookings/${docId}.id`,
        message:
          tx("admin.mf2a4dcdd5f"),
      });
    }

    const requiredStringFields = [
      'salonId',
      'salonOwnerId',
      'customerUid',
      'staffId',
      'appointmentDate',
      'appointmentTime',
    ] as const;

    for (const field of requiredStringFields) {
      if (field === 'customerUid' && data.bookingSource === 'manual' && data.customerUid === '') continue;
      if (!isNonEmptyString(data[field])) {
        rowValid = false;
        issues.push({
          severity: 'error',
          collection: 'bookings',
          code: 'MISSING_REQUIRED_BOOKING_FIELD',
          docId,
          path: `bookings/${docId}.${field}`,
          message: tx("admin.m25323286e6", {v0: field}),
        });
      }
    }

    if (
      !Array.isArray(data.serviceIds) ||
      data.serviceIds.length === 0 ||
      !isFiniteNumber(data.totalDurationMinutes) ||
      !isFiniteNumber(data.totalPriceAzn)
    ) {
      rowValid = false;
      issues.push({
        severity: 'error',
        collection: 'bookings',
        code: 'MISSING_REQUIRED_BOOKING_FIELD',
        docId,
        path: `bookings/${docId}`,
        message:
          tx("admin.m1162bcbc44"),
      });
    }

    if (
      typeof data.status !== 'string' ||
      !VALID_BOOKING_STATUSES.has(data.status)
    ) {
      rowValid = false;
      issues.push({
        severity: 'error',
        collection: 'bookings',
        code: 'INVALID_BOOKING_STATUS',
        docId,
        path: `bookings/${docId}.status`,
        message: tx("admin.mf2b107efb1", {v0: String(data.status ?? tx("admin.m22748dcebc"))}),
      });
    }

    if (data.createdAt === null || data.createdAt === undefined) {
      rowValid = false;
      issues.push({
        severity: 'error',
        collection: 'bookings',
        code: 'MISSING_TIMESTAMP_FIELD',
        docId,
        path: `bookings/${docId}.createdAt`,
        message: tx("admin.mb594c9366f"),
      });
    }

    if (data.updatedAt === null || data.updatedAt === undefined) {
      rowValid = false;
      issues.push({
        severity: 'error',
        collection: 'bookings',
        code: 'MISSING_TIMESTAMP_FIELD',
        docId,
        path: `bookings/${docId}.updatedAt`,
        message: tx("admin.mc5b156f4fa"),
      });
    }

    if (rowValid) {
      validBookingsCount += 1;
    }
  }

  for (let i = 0; i < serializedSlotLocks.length; i++) {
    const ser = serializedSlotLocks[i];
    const raw = rawSlotLocks[i];
    const lockId = ser?.id || raw?.id || '';
    const data = ser?.data ?? {};
    let lockValid = true;

    if (!isNonEmptyString(lockId) || !raw || ser.id !== raw.id) {
      lockValid = false;
      issues.push({
        severity: 'error',
        collection: 'slotLocks',
        code: 'MISSING_DOCUMENT_ID',
        docId: lockId || `index-${i}`,
        path: `slotLocks/${lockId || `index-${i}`}`,
        message: tx("admin.mf6c047c6f1"),
      });
    }

    if (data.id !== undefined && data.id !== lockId) {
      lockValid = false;
      issues.push({
        severity: 'error',
        collection: 'slotLocks',
        code: 'DOCUMENT_ID_FIELD_MISMATCH',
        docId: lockId,
        path: `slotLocks/${lockId}.id`,
        message:
          tx("admin.m065232386d"),
      });
    }

    const requiredLockStrings = [
      'bookingId',
      'salonId',
      'salonOwnerId',
      'staffId',
      'dateIso',
    ] as const;

    for (const field of requiredLockStrings) {
      if (!isNonEmptyString(data[field])) {
        lockValid = false;
        issues.push({
          severity: 'error',
          collection: 'slotLocks',
          code: 'MISSING_REQUIRED_LOCK_FIELD',
          docId: lockId,
          path: `slotLocks/${lockId}.${field}`,
          message: tx("admin.m46a8797a7d", {v0: field}),
        });
      }
    }

    if (
      !isFiniteNumber(data.bucketIndex) ||
      !isFiniteNumber(data.startMinutes) ||
      !isFiniteNumber(data.endMinutes)
    ) {
      lockValid = false;
      issues.push({
        severity: 'error',
        collection: 'slotLocks',
        code: 'MISSING_REQUIRED_LOCK_FIELD',
        docId: lockId,
        path: `slotLocks/${lockId}`,
        message:
          tx("admin.mdb1de81430"),
      });
    }

    if (data.createdAt === null || data.createdAt === undefined) {
      lockValid = false;
      issues.push({
        severity: 'error',
        collection: 'slotLocks',
        code: 'MISSING_TIMESTAMP_FIELD',
        docId: lockId,
        path: `slotLocks/${lockId}.createdAt`,
        message: tx("admin.m5a1221c6fe"),
      });
    }

    if (
      isNonEmptyString(data.bookingId) &&
      !exportedBookingIds.has(data.bookingId)
    ) {
      unmatchedLockReferencesCount += 1;
      issues.push({
        severity: 'warning',
        collection: 'slotLocks',
        code: 'ORPHAN_LOCK_BOOKING_REF',
        docId: lockId,
        path: `slotLocks/${lockId}.bookingId`,
        message:
          tx("admin.m99e9dd2615"),
      });
    }

    if (lockValid) {
      validSlotLocksCount += 1;
    }
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  return {
    isValid: errors.length === 0,
    bookingsCheckedCount: serializedBookings.length,
    slotLocksCheckedCount: serializedSlotLocks.length,
    validBookingsCount,
    validSlotLocksCount,
    unmatchedLockReferencesCount,
    errors,
    warnings,
  };
}

export function buildBookingsBackupFileName(
  exportedAt: Date = new Date()
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = exportedAt.getUTCFullYear();
  const m = pad(exportedAt.getUTCMonth() + 1);
  const d = pad(exportedAt.getUTCDate());
  const hh = pad(exportedAt.getUTCHours());
  const mm = pad(exportedAt.getUTCMinutes());
  const ss = pad(exportedAt.getUTCSeconds());
  return `${BRAND_STORAGE_PREFIX}-bookings-slotlocks-backup-${y}-${m}-${d}_${hh}-${mm}-${ss}Z.json`;
}

/**
 * Serializes complete bookings + slotLocks collections into a verifiable,
 * local-only JSON backup bundle without mutating inputs or reporting partial exports as complete.
 */
export function prepareBookingsAndSlotLocksBackup(
  input: {
    bookings: ReadonlyArray<RawFirestoreSalonDocument>;
    slotLocks: ReadonlyArray<RawFirestoreSalonDocument>;
  },
  options: {
    databaseId: string;
    exportedAt?: Date;
  }
): PreparedBookingsBackup {
  const exportedAt = options.exportedAt ?? new Date();

  const serializedBookings: SerializedBackupDocument[] = input.bookings.map(
    (d) => ({
      id: d.id,
      path: `bookings/${d.id}`,
      data: serializeFirestoreRecord(d.rawData),
    })
  );

  const serializedSlotLocks: SerializedBackupDocument[] = input.slotLocks.map(
    (d) => ({
      id: d.id,
      path: `slotLocks/${d.id}`,
      data: serializeFirestoreRecord(d.rawData),
    })
  );

  const integrity = verifyBookingsAndSlotLocksBackupIntegrity(
    input.bookings,
    serializedBookings,
    input.slotLocks,
    serializedSlotLocks
  );

  const bundle: BookingsAndSlotLocksBackupBundle = {
    schemaVersion: BOOKINGS_BACKUP_SCHEMA_VERSION,
    exportedAtIso: exportedAt.toISOString(),
    databaseId: options.databaseId,
    isAtomicSnapshot: false,
    snapshotConsistencyNotice: `${NON_ATOMIC_BACKUP_NOTICE_AZ} (${NON_ATOMIC_BACKUP_NOTICE_EN})`,
    collections: {
      bookings: {
        documentCount: serializedBookings.length,
        documents: serializedBookings,
      },
      slotLocks: {
        documentCount: serializedSlotLocks.length,
        documents: serializedSlotLocks,
      },
    },
    integritySummary: {
      isValid: integrity.isValid,
      bookingsCount: serializedBookings.length,
      slotLocksCount: serializedSlotLocks.length,
      errorCount: integrity.errors.length,
      warningCount: integrity.warnings.length,
      unmatchedLockReferencesCount: integrity.unmatchedLockReferencesCount,
    },
  };

  const jsonString = JSON.stringify(bundle, null, 2);
  const byteSize =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(jsonString).byteLength
      : jsonString.length;

  return {
    bundle,
    jsonString,
    byteSize,
    suggestedFileName: buildBookingsBackupFileName(exportedAt),
    integrity,
  };
}

export function mapBookingsBackupErrorAz(error: unknown): {
  code:
    | 'PERMISSION_DENIED'
    | 'NETWORK_ERROR'
    | 'AUTH_REQUIRED'
    | 'PARTIAL_READ_ABORTED'
    | 'UNKNOWN_ERROR';
  message: string;
} {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const rawCode = String((error as { code?: unknown }).code ?? '');
    if (rawCode === 'PARTIAL_READ_ABORTED') {
      const msg =
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : tx("admin.mf02d1f06ff");
      return { code: 'PARTIAL_READ_ABORTED', message: msg };
    }
    if (rawCode === 'AUTH_REQUIRED') {
      return {
        code: 'AUTH_REQUIRED',
        message:
          tx("admin.me10b61f85a"),
      };
    }
    if (
      rawCode === 'PERMISSION_DENIED' ||
      rawCode === 'permission-denied' ||
      rawCode === 'firestore/permission-denied'
    ) {
      return {
        code: 'PERMISSION_DENIED',
        message:
          tx("admin.m74871f74c3"),
      };
    }
    if (
      rawCode === 'NETWORK_ERROR' ||
      rawCode === 'unavailable' ||
      rawCode === 'firestore/unavailable'
    ) {
      return {
        code: 'NETWORK_ERROR',
        message:
          tx("admin.m976bd08f75"),
      };
    }
  }

  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error ?? '').toLowerCase();

  if (
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission-denied')
  ) {
    return {
      code: 'PERMISSION_DENIED',
      message:
        tx("admin.ma9e5bfa273"),
    };
  }

  if (msg.includes('offline') || msg.includes('unavailable')) {
    return {
      code: 'NETWORK_ERROR',
      message:
        tx("admin.m26ce411967"),
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    message:
      tx("admin.m5e92818cce"),
  };
}

