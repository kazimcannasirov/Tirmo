import {displayLegacyProfileName} from '../config/brand';
import { tx } from "../i18n/core";
import { salonClassification, salonCategoryLabel } from './salonCategories';
import type {
  AdminDecisionStatus,
  AdminUserOverviewItem,
  Salon,
  SalonApprovalStatus,
  UserRole,
} from '../types/salon';
import { formatProfileDateAz } from './customerProfile';
import { normalizeAzText } from './salonFilters';

export type AdminTabId = 'overview' | 'pending' | 'salons' | 'users';

export interface AdminSummaryStats {
  totalUsers: number;
  totalSalons: number;
  pendingSalons: number;
  approvedSalons: number;
  rejectedSalons: number;
}

export interface AdminSalonFilterState {
  query: string;
  status: 'all' | SalonApprovalStatus;
}

export interface AdminRawUserSummaryInput {
  uid: string;
  displayName: string;
  role: UserRole;
  createdAt: Date | null;
}

export function computeAdminSummaryStats(
  salons: Salon[],
  totalUsers: number
): AdminSummaryStats {
  const realSalons = salons.filter((s) => !s.isDemo);
  let pendingSalons = 0;
  let approvedSalons = 0;
  let rejectedSalons = 0;

  for (const salon of realSalons) {
    const status = salon.approvalStatus ?? 'pending';
    if (status === 'approved') approvedSalons += 1;
    else if (status === 'rejected') rejectedSalons += 1;
    else pendingSalons += 1;
  }

  return {
    totalUsers: Math.max(0, totalUsers),
    totalSalons: realSalons.length,
    pendingSalons,
    approvedSalons,
    rejectedSalons,
  };
}

export function getPendingSalons(salons: Salon[]): Salon[] {
  return salons.filter(
    (salon) => !salon.isDemo && (salon.approvalStatus ?? 'pending') === 'pending'
  );
}

export function filterAdminSalons(
  salons: Salon[],
  filters: AdminSalonFilterState
): Salon[] {
  const realSalons = salons.filter((s) => !s.isDemo);
  const queryNorm = normalizeAzText(filters.query);

  return realSalons.filter((salon) => {
    const status = salon.approvalStatus ?? 'pending';
    if (filters.status !== 'all' && status !== filters.status) {
      return false;
    }

    if (!queryNorm) {
      return true;
    }

    const haystack = normalizeAzText(
      [
        salon.name,
        salon.city,
        salon.district,
        salon.address,
        ...salonClassification(salon).categories.map(salonCategoryLabel),
        salon.phone,
      ].join(' ')
    );

    return haystack.includes(queryNorm);
  });
}

export function mapUsersToAdminOverview(
  rawUsers: AdminRawUserSummaryInput[],
  salons: Salon[]
): AdminUserOverviewItem[] {
  const ownedCounts = new Map<string, number>();
  for (const salon of salons) {
    if (!salon.isDemo && salon.ownerUid) {
      ownedCounts.set(
        salon.ownerUid,
        (ownedCounts.get(salon.ownerUid) ?? 0) + 1
      );
    }
  }

  const sorted = [...rawUsers].sort((a, b) => {
    const aMs = a.createdAt ? a.createdAt.getTime() : 0;
    const bMs = b.createdAt ? b.createdAt.getTime() : 0;
    return bMs - aMs;
  });

  // Intentionally omit raw uid, email, phone, and photoURL to avoid exposing
  // sensitive customer data inside the admin overview table.
  return sorted.map((user, index) => {
    const ownedSalonsCount = ownedCounts.get(user.uid) ?? 0;
    const isSalonOwner =
      user.role === 'salon_owner' || ownedSalonsCount > 0;
    const cleanName = displayLegacyProfileName(user.displayName.trim()) || tx("common.m9167f4b20e");

    return {
      rowKey: `user-row-${index + 1}`,
      displayName: cleanName,
      roleLabel: isSalonOwner ? tx("common.m6e8d5200b3") : tx("common.m268a147dd0"),
      createdAtLabel: user.createdAt
        ? formatProfileDateAz(user.createdAt)
        : tx("common.m181c360e07"),
      ownedSalonsCount,
    };
  });
}

export function canPerformAdminApprovalAction(
  currentStatus: SalonApprovalStatus | undefined,
  targetDecision: AdminDecisionStatus
): boolean {
  const effective = currentStatus ?? 'pending';
  return effective !== targetDecision;
}

export function getAdminDecisionDialogCopy(
  salonName: string,
  decision: AdminDecisionStatus
): {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  successMessage: string;
} {
  const safeName = salonName.trim() || tx("common.m466af03ed2");
  if (decision === 'approved') {
    return {
      title: tx("common.m9ea3746ad2"),
      description: tx("common.m31f9fd1ece", {v0: safeName}),
      confirmLabel: tx("common.m85717ab4c5"),
      cancelLabel: tx("common.m94727eacbd"),
      successMessage: tx("common.m94c17d0df8", {v0: safeName}),
    };
  }

  return {
    title: tx("common.m4550f269f9"),
    description: tx("common.m92109c9a74", {v0: safeName}),
    confirmLabel: tx("common.m6973872246"),
    cancelLabel: tx("common.m94727eacbd"),
    successMessage: tx("common.m243db2db73", {v0: safeName}),
  };
}

export function canShowAdminNavButton(input: {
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
