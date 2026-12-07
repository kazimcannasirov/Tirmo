import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import { staffTimeOffOverlaps } from './staffTimeOff';
import type {
  BookingRecord,
  BookingStatus,
  Salon,
  SalonService,
  StaffMember,
  WorkingHoursDay,
} from '../types/salon';
import {
  getBakuClock,
  intervalsOverlap,
  minutesToHHMM,
  resolveStaffShiftForDate,
  type BakuClockInfo,
} from './availability';
import { clampText, sanitizeId } from './salonRegistration';
import {
  getPublicActiveServices,
  getPublicActiveStaff,
  isValidTimeHHMM,
  normalizeStaffWeeklySchedule,
  timeToMinutes,
} from './salonScheduling';

export const SLOT_BUCKET_MINUTES = 30;
export const MAX_BOOKING_DURATION_MINUTES = 240;

export const BOOKING_STATUS_META: Record<
  BookingStatus,
  { label: string; bgClass: string; textClass: string; borderClass: string }
> = {
  pending: {
    get label() { return tx("booking.ma90d2663c2"); },
    bgClass: 'bg-[var(--warning-bg)]',
    textClass: 'text-[color:var(--warning)]',
    borderClass: 'border-[color:var(--warning)]',
  },
  confirmed: {
    get label() { return tx("booking.meaad0206a0"); },
    bgClass: 'bg-[var(--success-bg)]',
    textClass: 'text-[color:var(--success)]',
    borderClass: 'border-[color:var(--success)]',
  },
  completed: {
    get label() { return tx("booking.m7c6f3f5f37"); },
    bgClass: 'bg-[var(--card)]',
    textClass: 'text-[color:var(--accent)]',
    borderClass: 'border-[color:var(--accent)]',
  },
  cancelled: {
    get label() { return tx("booking.m5b010e36ad"); },
    bgClass: 'bg-[var(--danger-bg)]',
    textClass: 'text-[color:var(--danger)]',
    borderClass: 'border-[color:var(--danger)]',
  },
  no_show: {
    get label() { return tx("booking.m8fbd2c6d35"); },
    bgClass: 'bg-[var(--neutral-bg)]',
    textClass: 'text-[color:var(--neutral)]',
    borderClass: 'border-[color:var(--neutral)]',
  },
};

export type BookingConflictCode =
  | 'SLOT_ALREADY_BOOKED'
  | 'SALON_NOT_AVAILABLE'
  | 'INVALID_SCHEDULE'
  | 'PAST_TIME'
  | 'VALIDATION_ERROR';

export class BookingConflictError extends Error {
  public readonly code: BookingConflictCode;

  constructor(code: BookingConflictCode, message: string) {
    super(message);
    this.name = 'BookingConflictError';
    this.code = code;
  }
}

export function buildSlotLockId(
  salonId: string,
  staffId: string,
  dateIso: string,
  bucketIndex: number
): string {
  const cleanSalon = sanitizeId(salonId);
  const cleanStaff = sanitizeId(staffId);
  const cleanDate = dateIso.trim();
  const safeBucket = Math.max(0, Math.min(47, Math.floor(bucketIndex)));
  return sanitizeId(`${cleanSalon}__${cleanStaff}__${cleanDate}__b${safeBucket}`);
}

export function computeBucketRange(
  startMinutes: number,
  endMinutes: number
): { startBucket: number; endBucket: number; bucketIndices: number[] } {
  const startBucket = Math.floor(startMinutes / SLOT_BUCKET_MINUTES);
  const endBucket = Math.floor((endMinutes - 1) / SLOT_BUCKET_MINUTES);
  const bucketIndices: number[] = [];
  for (let b = startBucket; b <= endBucket; b++) {
    bucketIndices.push(b);
  }
  return { startBucket, endBucket, bucketIndices };
}

export interface CanonicalBookingConsistencyResult {
  isValid: boolean;
  reason?: string;
}

/**
 * Verifies that a booking's display strings (appointmentTime, endTime),
 * numeric interval (startMinutes, endMinutes, totalDurationMinutes),
 * bucket range (startBucket, endBucket), and paired slotLocks all refer
 * to the exact same appointment interval.
 */
export function validateCanonicalBookingConsistency(
  booking: {
    id: string;
    salonId: string;
    salonOwnerId: string;
    staffId: string;
    appointmentDate: string;
    appointmentTime: string;
    endTime?: string;
    startMinutes?: number;
    endMinutes?: number;
    startBucket?: number;
    endBucket?: number;
    totalDurationMinutes: number;
  },
  slotLocks: Array<{
    id: string;
    bookingId: string;
    salonId: string;
    salonOwnerId: string;
    staffId: string;
    dateIso: string;
    bucketIndex: number;
    startMinutes: number;
    endMinutes: number;
  }>
): CanonicalBookingConsistencyResult {
  if (!booking.staffId || booking.staffId === 'any') {
    return { isValid: false, reason: 'STAFF_ID_REQUIRED' };
  }
  if (!isValidTimeHHMM(booking.appointmentTime) || !booking.endTime || !isValidTimeHHMM(booking.endTime)) {
    return { isValid: false, reason: 'INVALID_TIME_FORMAT' };
  }
  if (
    typeof booking.startMinutes !== 'number' ||
    !Number.isInteger(booking.startMinutes) ||
    typeof booking.endMinutes !== 'number' ||
    !Number.isInteger(booking.endMinutes) ||
    !Number.isInteger(booking.totalDurationMinutes)
  ) {
    return { isValid: false, reason: 'NON_INTEGER_MINUTES' };
  }
  if (booking.startMinutes < 0 || booking.startMinutes >= 1440 || booking.startMinutes % SLOT_BUCKET_MINUTES !== 0) {
    return { isValid: false, reason: 'INVALID_START_MINUTES' };
  }
  if (booking.endMinutes <= booking.startMinutes || booking.endMinutes >= 1440) {
    return { isValid: false, reason: 'INVALID_END_MINUTES' };
  }
  if (
    booking.totalDurationMinutes < 10 ||
    booking.totalDurationMinutes > MAX_BOOKING_DURATION_MINUTES ||
    booking.endMinutes !== booking.startMinutes + booking.totalDurationMinutes
  ) {
    return { isValid: false, reason: 'DURATION_MISMATCH' };
  }
  if (timeToMinutes(booking.appointmentTime) !== booking.startMinutes || booking.appointmentTime !== minutesToHHMM(booking.startMinutes)) {
    return { isValid: false, reason: 'APPOINTMENT_TIME_MISMATCH' };
  }
  if (timeToMinutes(booking.endTime) !== booking.endMinutes || booking.endTime !== minutesToHHMM(booking.endMinutes)) {
    return { isValid: false, reason: 'END_TIME_MISMATCH' };
  }

  const expectedRange = computeBucketRange(booking.startMinutes, booking.endMinutes);
  if (booking.startBucket !== expectedRange.startBucket || booking.endBucket !== expectedRange.endBucket) {
    return { isValid: false, reason: 'BUCKET_RANGE_MISMATCH' };
  }

  if (slotLocks.length !== expectedRange.bucketIndices.length) {
    return { isValid: false, reason: 'SLOT_LOCK_COUNT_MISMATCH' };
  }

  for (const bucketIndex of expectedRange.bucketIndices) {
    const expectedLockId = buildSlotLockId(
      booking.salonId,
      booking.staffId,
      booking.appointmentDate,
      bucketIndex
    );
    const lock = slotLocks.find((item) => item.id === expectedLockId);
    if (!lock) {
      return { isValid: false, reason: 'MISSING_SLOT_LOCK' };
    }
    if (
      lock.bookingId !== booking.id ||
      lock.salonId !== booking.salonId ||
      lock.salonOwnerId !== booking.salonOwnerId ||
      lock.staffId !== booking.staffId ||
      lock.dateIso !== booking.appointmentDate ||
      lock.bucketIndex !== bucketIndex ||
      lock.startMinutes !== booking.startMinutes ||
      lock.endMinutes !== booking.endMinutes
    ) {
      return { isValid: false, reason: 'SLOT_LOCK_FIELD_MISMATCH' };
    }
  }

  return { isValid: true };
}

/**
 * Generates exact deterministic /slotLocks/{lockId} document IDs for a date and staff list
 * so the client can read specific documents via getDoc() instead of running broad collection LIST queries.
 */
export function buildDeterministicSlotLockIdsForDate(params: {
  salon: Pick<Salon, 'id' | 'workingHours' | 'allowOutsideSalonHours'>;
  staffMembers: StaffMember[];
  dateIso: string;
}): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.dateIso)) {
    return [];
  }

  const lockIds: string[] = [];
  const seen = new Set<string>();

  for (const member of params.staffMembers) {
    if (member.isActive === false) continue;
    const shift = resolveStaffShiftForDate(
      member,
      params.dateIso,
      params.salon.workingHours,
      { allowOutsideSalonHours: params.salon.allowOutsideSalonHours }
    );
    if (!shift.isWorking || shift.shiftEndMin <= shift.shiftStartMin) {
      continue;
    }

    const firstBucket = Math.floor(shift.shiftStartMin / SLOT_BUCKET_MINUTES);
    const lastBucket = Math.floor((shift.shiftEndMin - 1) / SLOT_BUCKET_MINUTES);

    for (let bucket = firstBucket; bucket <= lastBucket; bucket++) {
      const bucketStart = bucket * SLOT_BUCKET_MINUTES;
      const bucketEnd = (bucket + 1) * SLOT_BUCKET_MINUTES;
      if (
        shift.hasBreak &&
        bucketStart >= shift.breakStartMin &&
        bucketEnd <= shift.breakEndMin
      ) {
        continue;
      }

      const lockId = buildSlotLockId(
        params.salon.id,
        member.id,
        params.dateIso,
        bucket
      );
      if (!seen.has(lockId)) {
        seen.add(lockId);
        lockIds.push(lockId);
      }
    }
  }

  return lockIds;
}

export interface BookingInputValidationResult {
  isValid: boolean;
  errors: {
    services?: string;
    dateTime?: string;
    customerName?: string;
    customerPhone?: string;
    note?: string;
  };
}

export function validateBookingSubmissionInput(input: {
  serviceIds: string[];
  totalDurationMinutes: number;
  dateIso: string;
  appointmentTime: string | null;
  customerName: string;
  customerPhone: string;
  note: string;
}): BookingInputValidationResult {
  const errors: BookingInputValidationResult['errors'] = {};

  if (!Array.isArray(input.serviceIds) || input.serviceIds.length === 0) {
    errors.services = tx("booking.mbb19a1e294");
  } else if (input.serviceIds.length > 10) {
    errors.services = tx("booking.me433a985cf");
  } else if (input.totalDurationMinutes < 10) {
    errors.services = tx("booking.m044f27c33d");
  } else if (input.totalDurationMinutes > MAX_BOOKING_DURATION_MINUTES) {
    errors.services =
      tx("booking.mca8f483ea1");
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateIso)) {
    errors.dateTime = tx("booking.m066220ee88");
  } else if (!input.appointmentTime || !isValidTimeHHMM(input.appointmentTime)) {
    errors.dateTime = tx("booking.m3597776bcf");
  }

  const trimmedName = input.customerName.trim();
  if (trimmedName.length < 2) {
    errors.customerName = tx("booking.m3feac301b1");
  } else if (trimmedName.length > 80) {
    errors.customerName = tx("booking.mfff5064cb2");
  }

  const trimmedPhone = input.customerPhone.trim();
  const digits = trimmedPhone.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 15 || trimmedPhone.length > 30) {
    errors.customerPhone =
      tx("booking.m72aefa9bce");
  }

  if (input.note.trim().length > 300) {
    errors.note = tx("booking.m703fd33638");
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface TransactionDocSnapshot {
  exists: boolean;
  data?: Record<string, unknown>;
}

export interface AtomicTransactionAdapter {
  getDoc: (
    collectionName: 'salons' | 'bookings' | 'slotLocks',
    docId: string
  ) => Promise<TransactionDocSnapshot>;
  setDoc: (
    collectionName: 'bookings' | 'slotLocks',
    docId: string,
    data: Record<string, unknown>
  ) => void;
  createTimestamp: () => unknown;
}

export interface AtomicBookingParams {
  bookingId: string;
  salonId: string;
  customerUid: string;
  customerName: string;
  customerPhone: string;
  requestedStaffId: string | null;
  serviceIds: string[];
  appointmentDate: string;
  appointmentTime: string;
  note: string;
  nowClock?: BakuClockInfo;
}

function parseSalonWorkingHoursFromRaw(raw: Record<string, unknown>): WorkingHoursDay[] {
  if (!Array.isArray(raw.workingHours)) return [];
  return (raw.workingHours as Array<Record<string, unknown>>).map((w) => ({
    dayLabel: String(w.dayLabel ?? ''),
    hours: String(w.hours ?? ''),
    isClosed: Boolean(w.isClosed),
  }));
}

function parseSalonServicesFromRaw(
  raw: Record<string, unknown>,
  salonId: string
): SalonService[] {
  if (!Array.isArray(raw.services)) return [];
  return (raw.services as Array<Record<string, unknown>>).map((srv, idx) => ({
    id: String(srv.id ?? `srv-${idx + 1}`),
    salonId,
    category: String(srv.category ?? DATA.d06c0b90642),
    name: String(srv.name ?? ''),
    description: String(srv.description ?? ''),
    durationMinutes: Number(srv.durationMinutes ?? 30),
    priceAzn: Number(srv.priceAzn ?? 25),
    isActive: srv.isActive !== false,
  }));
}

function parseSalonStaffFromRaw(
  raw: Record<string, unknown>,
  salonId: string,
  workingHours: WorkingHoursDay[]
): Array<StaffMember & { qualifiedServiceIds?: string[] }> {
  if (!Array.isArray(raw.staff)) return [];
  return (raw.staff as Array<Record<string, unknown>>).map((member, idx) => ({
    id: String(member.id ?? `staff-${idx + 1}`),
    salonId,
    fullName: String(member.fullName ?? ''),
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
    qualifiedServiceIds: Array.isArray(member.qualifiedServiceIds)
      ? member.qualifiedServiceIds.map(String)
      : undefined,
  }));
}

/**
 * Pure, transaction-safe atomic booking & slot-lock executor.
 * Performs ALL reads before ANY writes so it maps 1-to-1 to Firestore runTransaction().
 */
export async function executeAtomicBookingTransaction(
  adapter: AtomicTransactionAdapter,
  params: AtomicBookingParams
): Promise<BookingRecord> {
  const cleanBookingId = sanitizeId(params.bookingId);
  const cleanSalonId = sanitizeId(params.salonId);
  const cleanCustomerUid = sanitizeId(params.customerUid);

  // 1. Live read of the salon document inside the transaction
  const salonSnap = await adapter.getDoc('salons', cleanSalonId);
  if (!salonSnap.exists || !salonSnap.data) {
    throw new BookingConflictError(
      'SALON_NOT_AVAILABLE',
      tx("booking.m1bb60e2884")
    );
  }

  const rawSalon = salonSnap.data;
  if (rawSalon.approvalStatus !== 'approved') {
    throw new BookingConflictError(
      'SALON_NOT_AVAILABLE',
      tx("booking.mb456e839b1")
    );
  }

  const liveSalonName = clampText(String(rawSalon.name ?? ''), 120);
  const liveOwnerUid = sanitizeId(String(rawSalon.ownerUid ?? ''));
  const salonAllowOutsideSalonHours =
    typeof rawSalon.allowOutsideSalonHours === 'boolean'
      ? rawSalon.allowOutsideSalonHours
      : undefined;
  const liveWorkingHours = parseSalonWorkingHoursFromRaw(rawSalon);
  const liveServices = getPublicActiveServices(
    parseSalonServicesFromRaw(rawSalon, cleanSalonId)
  );
  const liveActiveStaff = getPublicActiveStaff(
    parseSalonStaffFromRaw(rawSalon, cleanSalonId, liveWorkingHours)
  );

  // 2. Authoritative service & duration verification against live salon document
  const selectedServices: SalonService[] = [];
  for (const id of params.serviceIds) {
    const found = liveServices.find((s) => s.id === id);
    if (found && !selectedServices.some((x) => x.id === found.id)) {
      selectedServices.push(found);
    }
  }

  if (selectedServices.length === 0) {
    throw new BookingConflictError(
      'VALIDATION_ERROR',
      tx("booking.m1f59132607")
    );
  }

  const totalDurationMinutes = selectedServices.reduce(
    (sum, s) => sum + Math.max(1, Math.round(Number(s.durationMinutes) || 0)),
    0
  );
  const totalPriceAzn = selectedServices.reduce(
    (sum, s) => sum + Math.max(1, Number(s.priceAzn) || 0),
    0
  );

  if (
    totalDurationMinutes < 10 ||
    totalDurationMinutes > MAX_BOOKING_DURATION_MINUTES
  ) {
    throw new BookingConflictError(
      'VALIDATION_ERROR',
      tx("booking.m60f9f09e5d")
    );
  }

  // 3. Asia/Baku time & 30-min bucket validation
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(params.appointmentDate) ||
    !isValidTimeHHMM(params.appointmentTime)
  ) {
    throw new BookingConflictError(
      'VALIDATION_ERROR',
      tx("booking.m8a092e87c2")
    );
  }

  const startMinutes = timeToMinutes(params.appointmentTime);
  if (startMinutes % SLOT_BUCKET_MINUTES !== 0) {
    throw new BookingConflictError(
      'VALIDATION_ERROR',
      tx("booking.m8b886994a9")
    );
  }

  const canonicalAppointmentTime = minutesToHHMM(startMinutes);
  const endMinutes = startMinutes + totalDurationMinutes;
  if (endMinutes >= 24 * 60) {
    throw new BookingConflictError(
      'INVALID_SCHEDULE',
      tx("booking.m89bc9e277f")
    );
  }

  const bakuClock = params.nowClock ?? getBakuClock();
  if (
    params.appointmentDate < bakuClock.dateIso ||
    (params.appointmentDate === bakuClock.dateIso &&
      startMinutes <= bakuClock.minutesFromMidnight)
  ) {
    throw new BookingConflictError(
      'PAST_TIME',
      tx("booking.mfb936b1267")
    );
  }

  const endTime = minutesToHHMM(endMinutes);
  const { startBucket, endBucket, bucketIndices } = computeBucketRange(
    startMinutes,
    endMinutes
  );

  // 4. Filter qualified active staff candidates
  const selectedServiceIds = selectedServices.map((s) => s.id);
  const qualifiedStaff = liveActiveStaff.filter((member) => {
    const qualified = (
      member as StaffMember & { qualifiedServiceIds?: string[] }
    ).qualifiedServiceIds;
    if (!Array.isArray(qualified) || qualified.length === 0) return true;
    return selectedServiceIds.every((id) => qualified.includes(id));
  });

  const specificStaffRequested =
    params.requestedStaffId !== null && params.requestedStaffId !== 'any';
  const candidates = specificStaffRequested
    ? qualifiedStaff.filter((m) => m.id === params.requestedStaffId)
    : qualifiedStaff;

  if (candidates.length === 0) {
    throw new BookingConflictError(
      'INVALID_SCHEDULE',
      tx("booking.m61c3de3365")
    );
  }

  // 5. Evaluate schedule + read ALL deterministic bucket locks BEFORE any write
  let scheduleFailureReason: string | null = null;
  let chosenStaff: StaffMember | null = null;
  let chosenLockIds: Array<{ bucketIndex: number; lockId: string }> = [];

  for (const candidate of candidates) {
    const shift = resolveStaffShiftForDate(
      candidate,
      params.appointmentDate,
      liveWorkingHours,
      { allowOutsideSalonHours: salonAllowOutsideSalonHours }
    );

    if (!shift.isWorking) {
      scheduleFailureReason =
        shift.reasonAz ?? tx("booking.mbac9fa53dd");
      continue;
    }

    if (startMinutes < shift.shiftStartMin || endMinutes > shift.shiftEndMin) {
      scheduleFailureReason =
        tx("booking.me589e9bcef");
      continue;
    }

    if (
      shift.hasBreak &&
      intervalsOverlap(
        startMinutes,
        endMinutes,
        shift.breakStartMin,
        shift.breakEndMin
      )
    ) {
      scheduleFailureReason =
        tx("booking.m1cec561f81");
      continue;
    }

    if (staffTimeOffOverlaps(candidate, params.appointmentDate, startMinutes, endMinutes)) {
      scheduleFailureReason = tx("booking.mb19b6e6f22");
      continue;
    }

    const candidateBuckets = bucketIndices.map((bucketIndex) => ({
      bucketIndex,
      lockId: buildSlotLockId(
        cleanSalonId,
        candidate.id,
        params.appointmentDate,
        bucketIndex
      ),
    }));

    const lockSnaps = await Promise.all(
      candidateBuckets.map((item) => adapter.getDoc('slotLocks', item.lockId))
    );

    const hasConflict = lockSnaps.some((snap) => snap.exists);
    if (!hasConflict) {
      chosenStaff = candidate;
      chosenLockIds = candidateBuckets;
      break;
    }
  }

  if (!chosenStaff) {
    if (scheduleFailureReason && specificStaffRequested) {
      throw new BookingConflictError('INVALID_SCHEDULE', scheduleFailureReason);
    }
    throw new BookingConflictError(
      'SLOT_ALREADY_BOOKED',
      tx("booking.m3b6978813a")
    );
  }

  // 6. All reads succeeded and conflict check passed — commit lock + booking writes atomically
  const ts = adapter.createTimestamp();
  const staffIdClean = sanitizeId(chosenStaff.id);
  const staffNameClean = clampText(chosenStaff.fullName, 80);

  for (const item of chosenLockIds) {
    adapter.setDoc('slotLocks', item.lockId, {
      id: item.lockId,
      bookingId: cleanBookingId,
      salonId: cleanSalonId,
      salonOwnerId: liveOwnerUid,
      staffId: staffIdClean,
      dateIso: params.appointmentDate,
      bucketIndex: item.bucketIndex,
      startMinutes,
      endMinutes,
      createdAt: ts,
    });
  }

  const bookingPayload = {
    id: cleanBookingId,
    salonId: cleanSalonId,
    salonName: liveSalonName,
    salonOwnerId: liveOwnerUid,
    customerUid: cleanCustomerUid,
    customerName: clampText(params.customerName, 80),
    customerPhone: clampText(params.customerPhone, 30),
    staffId: staffIdClean,
    staffName: staffNameClean,
    serviceIds: selectedServices.slice(0, 10).map((s) => clampText(s.id, 128)),
    serviceNames: selectedServices
      .slice(0, 10)
      .map((s) => clampText(s.name, 120)),
    appointmentDate: params.appointmentDate,
    appointmentTime: canonicalAppointmentTime,
    endTime,
    startMinutes,
    endMinutes,
    startBucket,
    endBucket,
    totalDurationMinutes,
    totalPriceAzn: Math.min(10000, totalPriceAzn),
    note: clampText(params.note || '', 300),
    status: 'pending' as BookingStatus,
    createdAt: ts,
    updatedAt: ts,
  };

  adapter.setDoc('bookings', cleanBookingId, bookingPayload);

  return {
    id: bookingPayload.id,
    salonId: bookingPayload.salonId,
    salonName: bookingPayload.salonName,
    salonOwnerId: bookingPayload.salonOwnerId,
    customerUid: bookingPayload.customerUid,
    customerName: bookingPayload.customerName,
    customerPhone: bookingPayload.customerPhone,
    staffId: bookingPayload.staffId,
    staffName: bookingPayload.staffName,
    serviceIds: bookingPayload.serviceIds,
    serviceNames: bookingPayload.serviceNames,
    appointmentDate: bookingPayload.appointmentDate,
    appointmentTime: bookingPayload.appointmentTime,
    endTime: bookingPayload.endTime,
    startMinutes: bookingPayload.startMinutes,
    endMinutes: bookingPayload.endMinutes,
    startBucket: bookingPayload.startBucket,
    endBucket: bookingPayload.endBucket,
    totalDurationMinutes: bookingPayload.totalDurationMinutes,
    totalPriceAzn: bookingPayload.totalPriceAzn,
    note: bookingPayload.note,
    status: bookingPayload.status,
  };
}
