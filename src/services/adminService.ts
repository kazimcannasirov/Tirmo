import {displayLegacyProfileName} from '../config/brand';
import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import { callBookingApi } from './bookingApi';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { AdminDecisionStatus, Salon, UserRole } from '../types/salon';
import type { AdminRawUserSummaryInput } from '../utils/adminDashboard';
import {
  mapReadinessCheckErrorAz,
  type RawSalonInspectionInput,
} from '../utils/migrationReadiness';
import {
  mapBookingsBackupErrorAz,
  type RawFirestoreSalonDocument,
} from '../utils/migrationBackup';
import { sanitizeId } from '../utils/salonRegistration';
import { mapFirestoreDocToSalon } from './salonService';

function isPermissionDeniedError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code ?? '') : '';
  const message =
    'message' in error ? String((error as { message?: unknown }).message ?? '') : '';
  return (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    message.toLowerCase().includes('missing or insufficient permissions')
  );
}

export class SalonReadinessFetchError extends Error {
  readonly code: 'PERMISSION_DENIED' | 'NETWORK_ERROR' | 'AUTH_REQUIRED' | 'UNKNOWN_ERROR';

  constructor(
    code: 'PERMISSION_DENIED' | 'NETWORK_ERROR' | 'AUTH_REQUIRED' | 'UNKNOWN_ERROR',
    message: string
  ) {
    super(message);
    this.name = 'SalonReadinessFetchError';
    this.code = code;
  }
}

export class BookingsBackupFetchError extends Error {
  readonly code:
    | 'PERMISSION_DENIED'
    | 'NETWORK_ERROR'
    | 'AUTH_REQUIRED'
    | 'PARTIAL_READ_ABORTED'
    | 'UNKNOWN_ERROR';

  constructor(
    code:
      | 'PERMISSION_DENIED'
      | 'NETWORK_ERROR'
      | 'AUTH_REQUIRED'
      | 'PARTIAL_READ_ABORTED'
      | 'UNKNOWN_ERROR',
    message: string
  ) {
    super(message);
    this.name = 'BookingsBackupFetchError';
    this.code = code;
  }
}

/**
 * Verifies Super Admin membership strictly against Firestore document admins/{uid}
 * requiring active === true. Non-admin users receive permission-denied from rules,
 * which is mapped cleanly to false without granting any client-side bypass.
 */
export async function checkCurrentUserAdminStatus(
  uid: string
): Promise<boolean> {
  const cleanUid = sanitizeId(uid);
  if (!cleanUid || !auth.currentUser || auth.currentUser.uid !== uid) {
    return false;
  }

  try {
    const snap = await getDoc(doc(db, 'admins', cleanUid));
    if (!snap.exists()) return false;
    const data = snap.data() as { active?: unknown } | undefined;
    return data?.active === true;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return false;
    }
    return false;
  }
}

/**
 * Reads raw salon documents strictly in read-only mode for admin migration readiness audit.
 * Intentionally omits private owner/customer fields (ownerUid, businessPhone, address, etc.)
 * and NEVER repairs missing or invalid arrays with defaults.
 */
export async function fetchRawSalonsForReadinessCheck(): Promise<
  RawSalonInspectionInput[]
> {
  if (!auth.currentUser) {
    throw new SalonReadinessFetchError(
      'AUTH_REQUIRED',
      tx("errors.m245c8a1c49")
    );
  }

  try {
    const snapshot = await getDocs(collection(db, 'salons'));
    return snapshot.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        name: raw.name,
        allowOutsideSalonHours: raw.allowOutsideSalonHours,
        workingHours: raw.workingHours,
        services: raw.services,
        staff: raw.staff,
      };
    });
  } catch (error) {
    const mapped = mapReadinessCheckErrorAz(error);
    throw new SalonReadinessFetchError(mapped.code, mapped.message);
  }
}

/**
 * Strictly READ-ONLY fetch of full raw salon documents for Super Admin local JSON backup
 * and read-only migration preview.
 * Preserves exact original IDs and field values without modifying or logging PII.
 */
export async function fetchFullRawSalonsForBackupAndPreview(): Promise<
  RawFirestoreSalonDocument[]
> {
  if (!auth.currentUser) {
    throw new SalonReadinessFetchError(
      'AUTH_REQUIRED',
      tx("errors.mcb2a749dc2")
    );
  }

  try {
    const snapshot = await getDocs(collection(db, 'salons'));
    return snapshot.docs.map((d) => ({
      id: d.id,
      rawData: d.data() as Record<string, unknown>,
    }));
  } catch (error) {
    const mapped = mapReadinessCheckErrorAz(error);
    throw new SalonReadinessFetchError(mapped.code, mapped.message);
  }
}

/**
 * Strictly READ-ONLY fetch of existing Firestore bookings and slotLocks collections
 * for verified Super Admins using server-authoritative reads (getDocsFromServer).
 * Aborts completely if either collection fails so a partial export is never returned.
 * Never logs or exposes customer PII.
 */
export async function fetchBookingsAndSlotLocksForBackup(): Promise<{
  bookings: RawFirestoreSalonDocument[];
  slotLocks: RawFirestoreSalonDocument[];
}> {
  if (!auth.currentUser) {
    throw new BookingsBackupFetchError(
      'AUTH_REQUIRED',
      tx("errors.me10b61f85a")
    );
  }

  let bookingsSnapshot;
  try {
    bookingsSnapshot = await getDocsFromServer(collection(db, 'bookings'));
  } catch (error) {
    const mapped = mapBookingsBackupErrorAz(error);
    throw new BookingsBackupFetchError(
      mapped.code,
      tx("errors.mad5529a017", {v0: mapped.message})
    );
  }

  let slotLocksSnapshot;
  try {
    slotLocksSnapshot = await getDocsFromServer(collection(db, 'slotLocks'));
  } catch (error) {
    const mapped = mapBookingsBackupErrorAz(error);
    throw new BookingsBackupFetchError(
      mapped.code,
      tx("errors.m3cfc912f49", {v0: mapped.message})
    );
  }

  return {
    bookings: bookingsSnapshot.docs.map((d) => ({
      id: d.id,
      rawData: d.data() as Record<string, unknown>,
    })),
    slotLocks: slotLocksSnapshot.docs.map((d) => ({
      id: d.id,
      rawData: d.data() as Record<string, unknown>,
    })),
  };
}

/**
 * Real-time subscription to all salon records for verified active admins.
 * Matches firestore.rules: allow list if isAdmin()
 */
export function subscribeToAllSalonsForAdmin(
  onData: (salons: Salon[]) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  const path = 'salons';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const ts = data.createdAt as { toMillis?: () => number } | undefined;
          return {
            salon: mapFirestoreDocToSalon(data, d.id),
            sortMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
        .sort((a, b) => b.sortMs - a.sortMs)
        .map((item) => item.salon);
      onData(list);
    },
    (error) => {
      onError(error);
    }
  );
}

/**
 * Fetches minimal, non-sensitive user fields for the Super Admin user overview.
 * Email, phone, and photoURL are intentionally omitted from the returned list.
 */
export async function fetchUsersOverviewForAdmin(): Promise<
  AdminRawUserSummaryInput[]
> {
  const path = 'users';
  try {
    const snapshot = await getDocs(collection(db, path));
    return snapshot.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      const createdTs = raw.createdAt as { toDate?: () => Date } | undefined;
      const rawRole = raw.role === 'salon_owner' ? 'salon_owner' : 'customer';
      return {
        uid: d.id,
        displayName: String(raw.displayName ?? displayLegacyProfileName(DATA.d9167f4b20e)),
        role: rawRole as UserRole,
        createdAt: createdTs?.toDate ? createdTs.toDate() : null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Server verifies active admin and atomically approves/rejects the salon.
 * Optional first approval starts a trial with permanent identity guards.
 */
export async function updateSalonApprovalStatusAsAdmin(
  salonId: string,
  approvalStatus: AdminDecisionStatus,
  startTrial = true
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error(tx("errors.m001deaa404"));
  }
  const cleanId = sanitizeId(salonId);
  if (!cleanId) {
    throw new Error(tx("errors.mdf8b9179cd"));
  }

  await callBookingApi('salon-approval',{salonId:cleanId,status:approvalStatus,startTrial});
}

