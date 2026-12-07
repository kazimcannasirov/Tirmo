import { tx } from "../i18n/core";
import {
  transformSalonToKeyedMaps,
  type TransformIssueCode,
  type TransformIssueSeverity,
  type TransformValidationIssue,
} from './salonMapTransform';

export interface RawSalonInspectionInput {
  id: string;
  name?: unknown;
  allowOutsideSalonHours?: unknown;
  workingHours?: unknown;
  services?: unknown;
  staff?: unknown;
}

export type ReadinessIssueCategory =
  | 'missing_staff_schedule'
  | 'invalid_working_hours'
  | 'duplicate_ids'
  | 'invalid_duration'
  | 'invalid_pricing'
  | 'qualification_issue'
  | 'other';

export const READINESS_ISSUE_CATEGORY_ORDER: ReadinessIssueCategory[] = [
  'missing_staff_schedule',
  'invalid_working_hours',
  'duplicate_ids',
  'invalid_duration',
  'invalid_pricing',
  'qualification_issue',
  'other',
];

export const READINESS_ISSUE_CATEGORY_META: Record<
  ReadinessIssueCategory,
  { label: string; description: string }
> = {
  missing_staff_schedule: {
    get label() { return tx("admin.m08d3dbe56d"); },
    get description() { return tx("admin.m1ad91a732f"); },
  },
  invalid_working_hours: {
    get label() { return tx("admin.m60130a269a"); },
    get description() { return tx("admin.m86eb7836a1"); },
  },
  duplicate_ids: {
    get label() { return tx("admin.m75b51f8447"); },
    get description() { return tx("admin.m5843c38f91"); },
  },
  invalid_duration: {
    get label() { return tx("admin.m9e4df71dca"); },
    get description() { return tx("admin.m8ab9bfdeb2"); },
  },
  invalid_pricing: {
    get label() { return tx("admin.m97c3deaca4"); },
    get description() { return tx("admin.mb65810538a"); },
  },
  qualification_issue: {
    get label() { return tx("admin.m742bd27f34"); },
    get description() { return tx("admin.m97112f4bfb"); },
  },
  other: {
    get label() { return tx("admin.m13d1bcdc66"); },
    get description() { return tx("admin.m19ce7ecc4f"); },
  },
};

export interface ReadinessIssueSummaryItem {
  severity: TransformIssueSeverity;
  code: TransformIssueCode;
  category: ReadinessIssueCategory;
  categoryLabel: string;
  path: string;
  explanationAz: string;
}

export interface SalonReadinessItem {
  salonId: string;
  salonName: string;
  status: 'ready' | 'manual_review' | 'inspection_failed';
  requiresManualReview: boolean;
  errorCount: number;
  warningCount: number;
  issues: ReadinessIssueSummaryItem[];
  issueCodes: TransformIssueCode[];
  categories: ReadinessIssueCategory[];
  inspectionFailureMessage?: string;
}

export interface MigrationReadinessReport {
  inspectedCount: number;
  readyCount: number;
  manualReviewCount: number;
  failedInspectionCount: number;
  checkedAtIso: string;
  affectedSalonsByCategory: Record<ReadinessIssueCategory, number>;
  affectedSalons: SalonReadinessItem[];
  readySalonIds: string[];
}

export function getTransformIssueCategory(
  code: TransformIssueCode
): ReadinessIssueCategory {
  switch (code) {
    case 'MISSING_STAFF_SCHEDULE':
    case 'INVALID_STAFF_SCHEDULE_LENGTH':
    case 'MISSING_SCHEDULE_DAY':
    case 'ACTIVE_STAFF_NO_WORKING_DAYS':
      return 'missing_staff_schedule';

    case 'MISSING_SALON_WORKING_HOURS':
    case 'CONFLICTING_SALON_WORKING_HOURS':
    case 'AMBIGUOUS_SALON_WORKING_HOURS':
    case 'INCOMPLETE_SALON_WORKING_HOURS':
    case 'INVALID_SCHEDULE_DAY_KEY':
    case 'CONFLICTING_DAY_LABEL_AND_KEY':
    case 'INVALID_DAY_OFF_FLAG':
    case 'INVALID_WORK_TIME_FORMAT':
    case 'INVALID_WORK_TIME_ORDER':
    case 'INVALID_BREAK_FLAG':
    case 'INVALID_BREAK_TIME_FORMAT':
    case 'INVALID_BREAK_TIME_ORDER':
    case 'BREAK_OUTSIDE_SHIFT':
    case 'BREAK_IGNORED_ON_DAY_OFF':
    case 'STAFF_SHIFT_EXCEEDS_SALON_HOURS':
      return 'invalid_working_hours';

    case 'DUPLICATE_SERVICE_ID':
    case 'DUPLICATE_STAFF_ID':
    case 'DUPLICATE_QUALIFIED_SERVICE_ID':
    case 'DUPLICATE_SCHEDULE_DAY':
    case 'MISSING_SERVICE_ID':
    case 'INVALID_SERVICE_ID':
    case 'MISSING_STAFF_ID':
    case 'INVALID_STAFF_ID':
    case 'INVALID_SALON_ID':
      return 'duplicate_ids';

    case 'INVALID_SERVICE_DURATION':
      return 'invalid_duration';

    case 'INVALID_SERVICE_PRICE':
      return 'invalid_pricing';

    case 'INVALID_QUALIFIED_SERVICE_IDS':
    case 'UNKNOWN_QUALIFIED_SERVICE_ID':
    case 'NO_ACTIVE_QUALIFIED_SERVICES':
      return 'qualification_issue';

    default:
      return 'other';
  }
}

export function explainTransformIssueAz(
  issue: TransformValidationIssue
): string {
  const baseMessage = issue.message.trim();
  if (baseMessage.length > 0) {
    return baseMessage;
  }
  const category = getTransformIssueCategory(issue.code);
  return READINESS_ISSUE_CATEGORY_META[category].description;
}

export function inspectSalonsMigrationReadiness(
  rawSalons: ReadonlyArray<RawSalonInspectionInput>,
  checkedAt: Date = new Date()
): MigrationReadinessReport {
  const affectedSalonsByCategory: Record<ReadinessIssueCategory, number> = {
    missing_staff_schedule: 0,
    invalid_working_hours: 0,
    duplicate_ids: 0,
    invalid_duration: 0,
    invalid_pricing: 0,
    qualification_issue: 0,
    other: 0,
  };

  const affectedSalons: SalonReadinessItem[] = [];
  const readySalonIds: string[] = [];
  let readyCount = 0;
  let manualReviewCount = 0;
  let failedInspectionCount = 0;

  for (let i = 0; i < rawSalons.length; i++) {
    const raw = rawSalons[i];
    const salonId =
      typeof raw?.id === 'string' && raw.id.trim().length > 0
        ? raw.id.trim()
        : tx("admin.mf2eb5865b9", {v0: i + 1});
    const salonName =
      typeof raw?.name === 'string' && raw.name.trim().length > 0
        ? raw.name.trim()
        : tx("admin.m373ff15c32");

    try {
      const transformResult = transformSalonToKeyedMaps({
        id: salonId,
        allowOutsideSalonHours: raw.allowOutsideSalonHours,
        workingHours: raw.workingHours,
        services: raw.services,
        staff: raw.staff,
      });

      if (!transformResult.requiresManualReview && transformResult.isValid) {
        readyCount += 1;
        readySalonIds.push(salonId);
        continue;
      }

      manualReviewCount += 1;
      const issueSummaries: ReadinessIssueSummaryItem[] =
        transformResult.issues.map((issue) => {
          const category = getTransformIssueCategory(issue.code);
          return {
            severity: issue.severity,
            code: issue.code,
            category,
            categoryLabel: READINESS_ISSUE_CATEGORY_META[category].label,
            path: issue.path,
            explanationAz: explainTransformIssueAz(issue),
          };
        });

      const uniqueCodes = Array.from(
        new Set(issueSummaries.map((item) => item.code))
      );
      const uniqueCategories = Array.from(
        new Set(issueSummaries.map((item) => item.category))
      );

      for (const category of uniqueCategories) {
        affectedSalonsByCategory[category] += 1;
      }

      affectedSalons.push({
        salonId,
        salonName,
        status: 'manual_review',
        requiresManualReview: true,
        errorCount: transformResult.errors.length,
        warningCount: transformResult.warnings.length,
        issues: issueSummaries,
        issueCodes: uniqueCodes,
        categories: uniqueCategories,
      });
    } catch {
      failedInspectionCount += 1;
      affectedSalons.push({
        salonId,
        salonName,
        status: 'inspection_failed',
        requiresManualReview: true,
        errorCount: 1,
        warningCount: 0,
        issues: [],
        issueCodes: [],
        categories: ['other'],
        inspectionFailureMessage:
          tx("admin.me2fa35881b"),
      });
      affectedSalonsByCategory.other += 1;
    }
  }

  return {
    inspectedCount: rawSalons.length,
    readyCount,
    manualReviewCount,
    failedInspectionCount,
    checkedAtIso: checkedAt.toISOString(),
    affectedSalonsByCategory,
    affectedSalons,
    readySalonIds,
  };
}

export function canRunAdminMigrationReadinessCheck(input: {
  authReady: boolean;
  isAuthenticated: boolean;
  adminCheckLoading: boolean;
  isAdmin: boolean;
}): boolean {
  return (
    input.authReady &&
    input.isAuthenticated &&
    !input.adminCheckLoading &&
    input.isAdmin
  );
}

export function mapReadinessCheckErrorAz(error: unknown): {
  code: 'PERMISSION_DENIED' | 'NETWORK_ERROR' | 'AUTH_REQUIRED' | 'UNKNOWN_ERROR';
  message: string;
} {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const rawCode = String((error as { code?: unknown }).code ?? '');
    if (rawCode === 'AUTH_REQUIRED') {
      return {
        code: 'AUTH_REQUIRED',
        message: tx("admin.m245c8a1c49"),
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
          tx("admin.m3cf4912c0c"),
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
          tx("admin.mfcf60e9c7e"),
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
        tx("admin.m3cf4912c0c"),
    };
  }

  if (msg.includes('offline') || msg.includes('unavailable')) {
    return {
      code: 'NETWORK_ERROR',
      message:
        tx("admin.mfcf60e9c7e"),
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    message:
      tx("admin.m3796a925e7"),
  };
}
