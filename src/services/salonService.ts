import {displayDate} from '../utils/displayDate';
import {isOwnerPlan} from '../utils/subscriptionPolicy';
import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import { salonClassification } from '../utils/salonCategories';
import { normalizeBookingEvents } from '../utils/bookingNotifications';
import { callBookingApi } from './bookingApi';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BookingRecord,
  BookingStatus,
  CityName,
  CoverImageKey,
  Salon,
  SalonApprovalStatus,
  SalonReview,
  SalonService,
  SalonType,
  SlotLockRecord,
  StaffMember,
  WorkingHoursDay,
} from '../types/salon';
import {
  BookingConflictError,
  buildDeterministicSlotLockIdsForDate,
} from '../utils/bookingEngine';
import {
  DEFAULT_WORKING_HOURS,
  buildNewSalonCreatePayload,
  buildOwnerSalonUpdatePayload,
  clampText,
  sanitizeId,
  type SalonEditInput,
  type SalonRegistrationDraft,
} from '../utils/salonRegistration';
import {
  buildSalonSchedulingUpdatePayload,
  normalizeStaffWeeklySchedule,
  type SalonSchedulingUpdateInput,
} from '../utils/salonScheduling';

export function mapFirestoreDocToSalon(
  raw: Record<string, unknown>,
  id: string
): Salon {
  const coverKey = (raw.coverImageKey as CoverImageKey) ?? 'heroAtelier';

  const rawWorkingHours = Array.isArray(raw.workingHours)
    ? (raw.workingHours as Array<Record<string, unknown>>).map((wh) => ({
        dayLabel: String(wh.dayLabel ?? ''),
        hours: String(wh.hours ?? ''),
        isClosed: Boolean(wh.isClosed),
      }))
    : DEFAULT_WORKING_HOURS;

  const workingHours: WorkingHoursDay[] =
    rawWorkingHours.length > 0 ? rawWorkingHours : DEFAULT_WORKING_HOURS;

  const rawServices = Array.isArray(raw.services)
    ? (raw.services as Array<Record<string, unknown>>).map((srv, idx) => ({
        id: String(srv.id ?? `srv-${idx + 1}`),
        salonId: id,
        category: String(srv.category ?? DATA.d06c0b90642),
        name: String(srv.name ?? ''),
        description: String(srv.description ?? ''),
        durationMinutes: Number(srv.durationMinutes ?? 45),
        priceAzn: Number(srv.priceAzn ?? 25),
        isActive: srv.isActive !== false,
      }))
    : [];

  const rawStaff: StaffMember[] = Array.isArray(raw.staff)
    ? (raw.staff as Array<Record<string, unknown>>).map((member, idx) => ({
        id: String(member.id ?? `staff-${idx + 1}`),
        salonId: id,
        fullName: String(member.fullName ?? ''),
        bio: typeof member.bio==='string'?member.bio.trim().slice(0,600):undefined,
        qualifiedServiceIds: Array.isArray(member.qualifiedServiceIds)?member.qualifiedServiceIds.filter((id):id is string=>typeof id==='string'):undefined,
        role: String(member.role ?? ''),
        experienceYears: Number(member.experienceYears ?? 1),
        rating: typeof member.rating === 'number' ? member.rating : 5.0,
        isActive: member.isActive !== false,
        allowOutsideSalonHours:
          typeof member.allowOutsideSalonHours === 'boolean'
            ? member.allowOutsideSalonHours
            : undefined,
        timeOff: member.timeOff as StaffMember['timeOff'],
        weeklySchedule: Array.isArray(member.weeklySchedule)
          ? normalizeStaffWeeklySchedule(
              member.weeklySchedule as StaffMember['weeklySchedule'],
              workingHours
            )
          : undefined,
      }))
    : [];

  return {
    id,
    requestedPlan: isOwnerPlan(raw.requestedPlan) ? raw.requestedPlan : undefined,
    cancellationNoticeHours: raw.cancellationNoticeHours as number | undefined,
    slug: String(raw.slug ?? id),
    tenantId: String(raw.tenantId ?? `tenant-${id}`),
    ownerUid: String(raw.ownerUid ?? ''),
    approvalStatus: (raw.approvalStatus as SalonApprovalStatus) ?? 'pending',
    salonType: (raw.salonType as SalonType) ?? 'beauty',
    isDemo: false,
    name: String(raw.name ?? ''),
    ...salonClassification(raw),
    tagline: String(raw.tagline ?? ''),
    description: String(raw.description ?? ''),
    city: (raw.city as CityName) ?? DATA.dc5aa0ebd66,
    district: String(raw.district ?? ''),
    address: String(raw.address ?? ''),
    phone: String(raw.businessPhone ?? ''),
    instagramHandle: String(raw.instagramHandle ?? ''),
    rating: typeof raw.rating === 'number' ? raw.rating : 0,
    reviewCount: typeof raw.reviewCount === 'number' ? raw.reviewCount : 0,
    startingPriceAzn:
      typeof raw.startingPriceAzn === 'number' ? raw.startingPriceAzn : 25,
    isOpenNow: Boolean(raw.isOpenNow),
    todayHours: String(raw.todayHours ?? '09:00 – 20:00'),
    isFeatured: Boolean(raw.isFeatured),
    coverImageKey: coverKey,
    coverImage: '',
    galleryImages: [],
    highlights: Array.isArray(raw.highlights)
      ? raw.highlights.map(String)
      : [],
    allowOutsideSalonHours:
      typeof raw.allowOutsideSalonHours === 'boolean'
        ? raw.allowOutsideSalonHours
        : undefined,
    workingHours,
    services: rawServices as SalonService[],
    staff: rawStaff,
    reviews: [],
    availableDates: Array.isArray(raw.availableDates)
      ? raw.availableDates.map(String)
      : [],
    availableTimeSlots: Array.isArray(raw.availableTimeSlots)
      ? raw.availableTimeSlots.map(String)
      : [],
  };
}

/**
 * Queries ONLY approved real salons in Firestore.
 * Matches firestore.rules: allow list if resource.data.approvalStatus == 'approved'
 */
export async function fetchApprovedSalons(): Promise<Salon[]> {
  const path = 'salons';
  try {
    const q = query(
      collection(db, path),
      where('approvalStatus', '==', 'approved')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((d) => ({
        salon: mapFirestoreDocToSalon(d.data() as Record<string, unknown>, d.id),
        sortMs:
          (d.data() as { createdAt?: { toMillis?: () => number } }).createdAt
            ?.toMillis?.() ?? 0,
      }))
      .sort((a, b) => b.sortMs - a.sortMs)
      .map((item) => item.salon);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToPublicSalon(salonId:string,onData:(salon:Salon)=>void):Unsubscribe {
  return onSnapshot(doc(db,'salons',salonId),snapshot=>{
    const data=snapshot.data();
    if(data?.approvalStatus==='approved'&&data.isDemo!==true)onData(mapFirestoreDocToSalon(data,snapshot.id));
  },()=>{/* Keep the last public snapshot until the next visit. */});
}

/**
 * Real-time subscription to salons owned by the authenticated user.
 * Matches firestore.rules: allow list if resource.data.ownerUid == request.auth.uid
 */
export function subscribeToOwnerSalons(
  ownerUid: string,
  onData: (salons: Salon[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'salons';
  const q = query(collection(db, path), where('ownerUid', '==', ownerUid));

  return onSnapshot(
    q,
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
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

/**
 * Registers a new salon under salons/{salonId} with ownerUid == auth.uid
 * and initial approvalStatus == 'pending'.
 */
export async function registerSalonInFirestore(
  draft: SalonRegistrationDraft,
  ownerUid: string
): Promise<Salon> {
  const user = auth.currentUser;
  if (!user || user.uid !== ownerUid) {
    throw new Error(
      tx("salon.maaf51dd2b5")
    );
  }

  const salonId = sanitizeId(
    `salon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `salons/${salonId}`;
  const payload = buildNewSalonCreatePayload(draft, user.uid, salonId);

  try {
    await setDoc(doc(db, 'salons', salonId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return mapFirestoreDocToSalon(
      payload as unknown as Record<string, unknown>,
      salonId
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Updates only permitted business fields on an owner's existing salon.
 * Protected fields (ownerUid, approvalStatus, isFeatured, rating, reviewCount) are never touched.
 */
export async function updateOwnerSalonInFirestore(
  salonId: string,
  input: SalonEditInput,
  {preserveSchedule = false}: {preserveSchedule?:boolean} = {}
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error(tx("salon.m2eae9439ff"));
  }

  const cleanId = sanitizeId(salonId);
  const path = `salons/${cleanId}`;
  const {services,workingHours,startingPriceAzn,todayHours,...details} = buildOwnerSalonUpdatePayload(input, cleanId);
  const payload = preserveSchedule ? details : {...details,services,workingHours,startingPriceAzn,todayHours};

  try {
    await updateDoc(doc(db, 'salons', cleanId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Persists real services (including active status), staff members, and weekly working schedules
 * onto an approved salon document. Restricted by firestore.rules to the salon owner or an active admin.
 */
export async function updateSalonSchedulingInFirestore(
  salonId: string,
  input: SalonSchedulingUpdateInput
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error(tx("salon.m34b9707c27"));
  }

  const cleanId = sanitizeId(salonId);
  const path = `salons/${cleanId}`;
  const payload = buildSalonSchedulingUpdatePayload(input, cleanId);

  try {
    await updateDoc(doc(db, 'salons', cleanId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface CreateBookingInput {
  salon: Salon;
  customerName: string;
  customerPhone: string;
  staffId: string | null;
  serviceIds: string[];
  appointmentDate: string;
  appointmentTime: string;
  note: string;
}

/** Creates bookings through the authenticated, authoritative server transaction. */
export async function createBookingInFirestore(input: CreateBookingInput): Promise<BookingRecord> {
  if (!auth.currentUser) throw new BookingConflictError('VALIDATION_ERROR', tx("salon.m9f3a3be8fb"));
  try {
    return await callBookingApi<BookingRecord>('create', {
      acceptedCancellationNoticeHours: input.salon.cancellationNoticeHours ?? 0,
      requestId: crypto.randomUUID(), salonId: input.salon.id,
      customerName: input.customerName, customerPhone: input.customerPhone,
      staffId: input.staffId, serviceIds: input.serviceIds,
      appointmentDate: input.appointmentDate, appointmentTime: input.appointmentTime, note: input.note,
    });
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: { bookingCode?: string } };
    const code = e.details?.bookingCode ?? (e.code === 'booking/already-exists' ? 'SLOT_ALREADY_BOOKED' : 'VALIDATION_ERROR');
    throw new BookingConflictError(code as import('../utils/bookingEngine').BookingConflictCode, e.message ?? tx("salon.m87eebedaab"));
  }
}

function mapBookingDoc(data: Record<string, unknown>, id: string): BookingRecord {
  const createdTs = data.createdAt as { toDate?: () => Date } | undefined;
  return {
    id,
    salonId: String(data.salonId ?? ''),
    salonName: String(data.salonName ?? ''),
    salonOwnerId: String(data.salonOwnerId ?? ''),
    customerUid: String(data.customerUid ?? ''),
    customerName: String(data.customerName ?? ''),
    customerPhone: String(data.customerPhone ?? ''),
    staffId: String(data.staffId ?? 'any'),
    staffName: String(data.staffName ?? tx("salon.m7e250a0a9c")),
    serviceIds: Array.isArray(data.serviceIds) ? data.serviceIds.map(String) : [],
    serviceNames: Array.isArray(data.serviceNames)
      ? data.serviceNames.map(String)
      : [],
    appointmentDate: String(data.appointmentDate ?? ''),
    appointmentTime: String(data.appointmentTime ?? ''),
    endTime: typeof data.endTime === 'string' ? data.endTime : undefined,
    startMinutes:
      typeof data.startMinutes === 'number' ? data.startMinutes : undefined,
    endMinutes:
      typeof data.endMinutes === 'number' ? data.endMinutes : undefined,
    startBucket:
      typeof data.startBucket === 'number' ? data.startBucket : undefined,
    endBucket: typeof data.endBucket === 'number' ? data.endBucket : undefined,
    totalDurationMinutes: Number(data.totalDurationMinutes ?? 0),
    totalPriceAzn: Number(data.totalPriceAzn ?? 0),
    note: String(data.note ?? ''),
    status: (data.status as BookingStatus) ?? 'pending',
    bookingSource: data.bookingSource === 'manual' ? 'manual' : 'online',
    createdByUid: typeof data.createdByUid === 'string' ? data.createdByUid : undefined,
    notificationEvents: normalizeBookingEvents(data.notificationEvents),
    cancellationNoticeHours: data.cancellationNoticeHours as number | undefined,
    customerRating: typeof data.customerRating==='number'?data.customerRating:undefined,
    salonReviewed: data.salonReviewed===true,
    rescheduleVersion: Number(data.rescheduleVersion ?? 0),
    createdAtIso: createdTs?.toDate ? createdTs.toDate().toISOString() : undefined,
  };
}

function mapSlotLockDoc(data: Record<string, unknown>, id: string): SlotLockRecord {
  return {
    id,
    bookingId: String(data.bookingId ?? ''),
    salonId: String(data.salonId ?? ''),
    salonOwnerId: String(data.salonOwnerId ?? ''),
    staffId: String(data.staffId ?? ''),
    dateIso: String(data.dateIso ?? ''),
    bucketIndex: Number(data.bucketIndex ?? 0),
    startMinutes: Number(data.startMinutes ?? 0),
    endMinutes: Number(data.endMinutes ?? 0),
  };
}

/**
 * Reads only the specific deterministic /slotLocks/{lockId} documents for the requested
 * date and candidate staff members via getDoc() — zero slotLocks collection LIST queries.
 */
export async function fetchSlotLocksByGetDocs(params: {
  salon: Salon;
  staffMembers: StaffMember[];
  dateIso: string;
}): Promise<SlotLockRecord[]> {
  if (!auth.currentUser) {
    return [];
  }
  if (params.salon.isDemo || params.salon.approvalStatus !== 'approved') {
    return [];
  }

  const lockIds = buildDeterministicSlotLockIdsForDate({
    salon: params.salon,
    staffMembers: params.staffMembers,
    dateIso: params.dateIso,
  });

  if (lockIds.length === 0) {
    return [];
  }

  try {
    const snapshots = await Promise.all(
      lockIds.map((lockId) => getDoc(doc(db, 'slotLocks', lockId)))
    );
    const locks: SlotLockRecord[] = [];
    for (const snap of snapshots) {
      if (snap.exists()) {
        locks.push(
          mapSlotLockDoc(snap.data() as Record<string, unknown>, snap.id)
        );
      }
    }
    return locks;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.GET,
      `slotLocks/${params.salon.id}/${params.dateIso}`
    );
  }
}

export function subscribeToCustomerBookings(
  customerUid: string,
  onData: (bookings: BookingRecord[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'bookings';
  const q = query(
    collection(db, path),
    where('customerUid', '==', customerUid)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const ts = data.createdAt as { toMillis?: () => number } | undefined;
          return {
            record: mapBookingDoc(data, d.id),
            sortMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
        .sort((a, b) => b.sortMs - a.sortMs)
        .map((item) => item.record);
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeToOwnerBookings(
  ownerUid: string,
  onData: (bookings: BookingRecord[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'bookings';
  const q = query(
    collection(db, path),
    where('salonOwnerId', '==', ownerUid)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const ts = data.createdAt as { toMillis?: () => number } | undefined;
          return {
            record: mapBookingDoc(data, d.id),
            sortMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
        .sort((a, b) => b.sortMs - a.sortMs)
        .map((item) => item.record);
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function updateBookingStatusInFirestore(booking: BookingRecord, status: BookingStatus): Promise<void> {
  await callBookingApi('status', { bookingId: booking.id, status });
}

export type AvailabilityBookingScope =
  | 'demo_none'
  | 'not_approved'
  | 'public_unauthenticated'
  | 'own_only'
  | 'all_salon';

export interface AvailabilityBookingsResult {
  bookings: BookingRecord[];
  scope: AvailabilityBookingScope;
}

/**
 * Fetches real Firestore booking records authorized under existing firestore.rules
 * without altering security rules or fabricating demo booking data.
 */
export async function fetchRealBookingsForAvailability(params: {
  salon: Salon;
  user: User | null;
  isAdmin: boolean;
  isSalonOwner?: boolean;
}): Promise<AvailabilityBookingsResult> {
  if (params.salon.isDemo) {
    return { bookings: [], scope: 'demo_none' };
  }
  if (params.salon.approvalStatus !== 'approved') {
    return { bookings: [], scope: 'not_approved' };
  }
  if (!params.user) {
    return { bookings: [], scope: 'public_unauthenticated' };
  }

  const path = 'bookings';
  const isOwner = params.isSalonOwner === true && params.salon.ownerUid === params.user.uid;
  const scope: AvailabilityBookingScope =
    params.isAdmin || isOwner ? 'all_salon' : 'own_only';

  try {
    // Single-field equality queries satisfy firestore.rules with zero composite index dependencies
    const q = params.isAdmin
      ? query(collection(db, path), where('salonId', '==', params.salon.id))
      : isOwner
      ? query(collection(db, path), where('salonOwnerId', '==', params.user.uid))
      : query(collection(db, path), where('customerUid', '==', params.user.uid));

    const snapshot = await getDocs(q);
    const bookings = snapshot.docs
      .map((d) => mapBookingDoc(d.data() as Record<string, unknown>, d.id))
      .filter(
        (record) =>
          record.salonId === params.salon.id && record.status !== 'cancelled'
      );

    return { bookings, scope };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToSalonReviews(
  salonId: string,
  onData: (reviews: SalonReview[]) => void
): Unsubscribe {
  const path = `salons/${salonId}/reviews`;
  const q = query(
    collection(db, 'salons', salonId, 'reviews'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: SalonReview[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          authorUid: String(data.authorUid ?? ''),
          authorName: String(data.authorName ?? ''),
          serviceName: String(data.serviceName ?? ''),
          dateLabel: data.createdAt instanceof Timestamp
            ? displayDate(data.createdAt.toDate(), 'az', {year:'numeric'})
            : String(data.dateLabel ?? ''),
          rating: Number(data.rating ?? 5),
          comment: String(data.comment ?? ''),
        };
      });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addSalonReviewInFirestore(bookingId:string, rating:number, comment:string):Promise<void> {
  await callBookingApi('salon-review',{bookingId,rating,comment});
}
