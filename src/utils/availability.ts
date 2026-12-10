import {displayDateParts} from './displayDate';
import {activeLanguage, systemText} from '../i18n/core';
import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import { staffTimeOffOverlaps, validateStaffTimeOff } from './staffTimeOff';
import type {
  BookingRecord,
  Salon,
  SalonService,
  SlotLockRecord,
  StaffDayKey,
  StaffMember,
  WorkingHoursDay,
} from '../types/salon';
import {
  STAFF_WEEK_DAYS,
  getPublicActiveStaff,
  isValidTimeHHMM,
  timeToMinutes,
} from './salonScheduling';

export const BAKU_TIME_ZONE = 'Asia/Baku';
export const DEFAULT_SLOT_STEP_MINUTES = 30;
const ADVANCE_BOOKING_MONTHS = 3;

const UTC_DAY_TO_STAFF_KEY: StaffDayKey[] = [
  'sun',
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
];

export interface BakuClockInfo {
  dateIso: string;
  minutesFromMidnight: number;
  dayKey: StaffDayKey;
}

/**
 * Extracts exact local date, minutes from midnight, and weekday key in Asia/Baku timezone.
 */
export function getBakuClock(referenceDate: Date = new Date()): BakuClockInfo {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: BAKU_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(referenceDate);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const year = map.year ?? '2026';
  const month = map.month ?? '01';
  const day = map.day ?? '01';
  const hour = Number(map.hour ?? '0');
  const minute = Number(map.minute ?? '0');
  const dateIso = `${year}-${month}-${day}`;

  return {
    dateIso,
    minutesFromMidnight: hour * 60 + minute,
    dayKey: getDayKeyForIsoDate(dateIso),
  };
}

export function getDayKeyForIsoDate(dateIso: string): StaffDayKey {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return 'mon';
  const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return UTC_DAY_TO_STAFF_KEY[utcDate.getUTCDay()] ?? 'mon';
}

export function addDaysToIsoDate(dateIso: string, offsetDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return dateIso;
  const utcDate = new Date(Date.UTC(y, m - 1, d + offsetDays, 12, 0, 0));
  const yy = utcDate.getUTCFullYear();
  const mm = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/** Last day of the third calendar month after the current Baku month. */
export function bookingCalendarEndDate(todayIso: string): string {
  const [year, month] = todayIso.split('-').map(Number);
  return new Date(Date.UTC(year, month + ADVANCE_BOOKING_MONTHS, 0)).toISOString().slice(0, 10);
}

export function formatIsoDateAz(dateIso: string): {dayNumber:number;monthName:string;monthShort:string;weekdayFull:string;weekdayShort:string;shortLabel:string;longLabel:string} {
  const [y,m,d]=dateIso.split('-').map(Number);
  const date=new Date(Date.UTC(y||2026,(m||1)-1,d||1,12));
  const p=displayDateParts(date,activeLanguage())!;
  return {dayNumber:p.dayNumber,monthName:p.monthName,monthShort:p.monthShort,weekdayFull:p.weekdayFull,weekdayShort:p.weekdayShort,shortLabel:`${p.dayNumber} ${p.monthShort}`,longLabel:`${p.dayNumber} ${p.monthName} ${p.year}, ${p.weekdayFull}`};
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Half-open interval overlap check: [aStart, aEnd) intersects [bStart, bEnd).
 */
export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

function dayLabelMatchesDayKey(dayLabel: string, dayKey: StaffDayKey): boolean {
  const normalized = dayLabel.toLocaleLowerCase('az-AZ').trim();
  const exactMeta = STAFF_WEEK_DAYS.find((d) => d.dayKey === dayKey);
  if (exactMeta && normalized === exactMeta.dayLabel.toLocaleLowerCase('az-AZ')) {
    return true;
  }
  if (normalized.includes(DATA.d52a3e877dd)) {
    return true;
  }

  // Handle ranges like "Bazar ertəsi – Cümə", "Bazar ertəsi – Şənbə", "Çərşənbə axşamı – Bazar"
  const rangeParts = normalized.split(/[-–—]/).map((p) => p.trim());
  if (rangeParts.length === 2) {
    const startIdx = STAFF_WEEK_DAYS.findIndex(
      (d) => d.dayLabel.toLocaleLowerCase('az-AZ') === rangeParts[0]
    );
    const endIdx = STAFF_WEEK_DAYS.findIndex(
      (d) => d.dayLabel.toLocaleLowerCase('az-AZ') === rangeParts[1]
    );
    const targetIdx = STAFF_WEEK_DAYS.findIndex((d) => d.dayKey === dayKey);
    if (startIdx >= 0 && endIdx >= 0 && targetIdx >= 0) {
      if (startIdx <= endIdx) {
        return targetIdx >= startIdx && targetIdx <= endIdx;
      }
      return targetIdx >= startIdx || targetIdx <= endIdx;
    }
  }

  return false;
}

export function resolveSalonHoursForDayKey(
  workingHours: WorkingHoursDay[],
  dayKey: StaffDayKey
): {
  isOpen: boolean;
  startMin: number;
  endMin: number;
  source: 'salon' | 'none';
} {
  if (!Array.isArray(workingHours) || workingHours.length === 0) {
    return { isOpen: false, startMin: 0, endMin: 0, source: 'none' };
  }

  const matched = workingHours.find((wh) =>
    dayLabelMatchesDayKey(wh.dayLabel, dayKey)
  );
  if (!matched) {
    return { isOpen: false, startMin: 0, endMin: 0, source: 'none' };
  }
  if (matched.isClosed) {
    return { isOpen: false, startMin: 0, endMin: 0, source: 'salon' };
  }

  const timeMatches = matched.hours.match(/([01]\d|2[0-3]):[0-5]\d/g);
  if (!timeMatches || timeMatches.length < 2) {
    return { isOpen: false, startMin: 0, endMin: 0, source: 'salon' };
  }

  const startMin = timeToMinutes(timeMatches[0]);
  const endMin = timeToMinutes(timeMatches[1]);
  if (startMin >= endMin) {
    return { isOpen: false, startMin: 0, endMin: 0, source: 'salon' };
  }

  return { isOpen: true, startMin, endMin, source: 'salon' };
}

export interface ResolvedStaffShift {
  isWorking: boolean;
  reasonAz?: string;
  usedFallbackSalonHours: boolean;
  restrictedToSalonHours: boolean;
  allowOutsideSalonHours: boolean;
  shiftStartMin: number;
  shiftEndMin: number;
  hasBreak: boolean;
  breakStartMin: number;
  breakEndMin: number;
}

export function isOutsideSalonHoursAllowedForStaff(
  member: Pick<StaffMember, 'allowOutsideSalonHours'>,
  salonAllowOutsideSalonHours?: boolean
): boolean {
  if (typeof member.allowOutsideSalonHours === 'boolean') {
    return member.allowOutsideSalonHours;
  }
  if (typeof salonAllowOutsideSalonHours === 'boolean') {
    return salonAllowOutsideSalonHours;
  }
  return false;
}

export function resolveStaffShiftForDate(
  member: StaffMember,
  dateIso: string,
  salonWorkingHours: WorkingHoursDay[],
  options?: { allowOutsideSalonHours?: boolean }
): ResolvedStaffShift {
  const allowOutside = isOutsideSalonHoursAllowedForStaff(
    member,
    options?.allowOutsideSalonHours
  );

  const timeOffError = validateStaffTimeOff(member.timeOff);
  const allDayOff = !timeOffError && (member.timeOff ?? []).some(entry => entry.date === dateIso && entry.allDay);
  if (member.isActive === false || timeOffError || allDayOff) {
    return {
      isWorking: false,
      reasonAz: member.isActive === false ? tx("booking.m8213888bca") : timeOffError ? tx("booking.m3fbf6c1fd1") : tx("booking.m2ba29a0d03"),
      usedFallbackSalonHours: false,
      restrictedToSalonHours: false,
      allowOutsideSalonHours: allowOutside,
      shiftStartMin: 0,
      shiftEndMin: 0,
      hasBreak: false,
      breakStartMin: 0,
      breakEndMin: 0,
    };
  }

  const dayKey = getDayKeyForIsoDate(dateIso);

  if (Array.isArray(member.weeklySchedule) && member.weeklySchedule.length > 0) {
    const dayEntry = member.weeklySchedule.find((d) => d.dayKey === dayKey);
    if (!dayEntry || dayEntry.isDayOff) {
      return {
        isWorking: false,
        reasonAz: tx("booking.m6d275dd95f"),
        usedFallbackSalonHours: false,
        restrictedToSalonHours: false,
        allowOutsideSalonHours: allowOutside,
        shiftStartMin: 0,
        shiftEndMin: 0,
        hasBreak: false,
        breakStartMin: 0,
        breakEndMin: 0,
      };
    }

    if (
      !isValidTimeHHMM(dayEntry.startTime) ||
      !isValidTimeHHMM(dayEntry.endTime)
    ) {
      return {
        isWorking: false,
        reasonAz: tx("booking.m56248b0e39"),
        usedFallbackSalonHours: false,
        restrictedToSalonHours: false,
        allowOutsideSalonHours: allowOutside,
        shiftStartMin: 0,
        shiftEndMin: 0,
        hasBreak: false,
        breakStartMin: 0,
        breakEndMin: 0,
      };
    }

    const rawShiftStartMin = timeToMinutes(dayEntry.startTime);
    const rawShiftEndMin = timeToMinutes(dayEntry.endTime);
    if (rawShiftStartMin >= rawShiftEndMin) {
      return {
        isWorking: false,
        reasonAz: tx("booking.m450f835fc7"),
        usedFallbackSalonHours: false,
        restrictedToSalonHours: false,
        allowOutsideSalonHours: allowOutside,
        shiftStartMin: 0,
        shiftEndMin: 0,
        hasBreak: false,
        breakStartMin: 0,
        breakEndMin: 0,
      };
    }

    let shiftStartMin = rawShiftStartMin;
    let shiftEndMin = rawShiftEndMin;
    let restrictedToSalonHours = false;

    // When appointments outside official salon hours are NOT permitted,
    // consistently enforce the salon's opening window.
    if (!allowOutside) {
      const salonHours = resolveSalonHoursForDayKey(salonWorkingHours, dayKey);
      if (!salonHours.isOpen) {
        return {
          isWorking: false,
          reasonAz:
            tx("booking.m4d44a3c34c"),
          usedFallbackSalonHours: false,
          restrictedToSalonHours: true,
          allowOutsideSalonHours: false,
          shiftStartMin: 0,
          shiftEndMin: 0,
          hasBreak: false,
          breakStartMin: 0,
          breakEndMin: 0,
        };
      }

      const clampedStart = Math.max(rawShiftStartMin, salonHours.startMin);
      const clampedEnd = Math.min(rawShiftEndMin, salonHours.endMin);
      if (clampedStart >= clampedEnd) {
        return {
          isWorking: false,
          reasonAz:
            tx("booking.mabb1b30da7"),
          usedFallbackSalonHours: false,
          restrictedToSalonHours: true,
          allowOutsideSalonHours: false,
          shiftStartMin: 0,
          shiftEndMin: 0,
          hasBreak: false,
          breakStartMin: 0,
          breakEndMin: 0,
        };
      }

      restrictedToSalonHours =
        clampedStart !== rawShiftStartMin || clampedEnd !== rawShiftEndMin;
      shiftStartMin = clampedStart;
      shiftEndMin = clampedEnd;
    }

    let hasBreak = false;
    let breakStartMin = 0;
    let breakEndMin = 0;
    if (
      dayEntry.hasBreak &&
      isValidTimeHHMM(dayEntry.breakStart) &&
      isValidTimeHHMM(dayEntry.breakEnd)
    ) {
      const bStart = timeToMinutes(dayEntry.breakStart);
      const bEnd = timeToMinutes(dayEntry.breakEnd);
      if (bStart < bEnd) {
        hasBreak = true;
        breakStartMin = bStart;
        breakEndMin = bEnd;
      }
    }

    return {
      isWorking: true,
      usedFallbackSalonHours: false,
      restrictedToSalonHours,
      allowOutsideSalonHours: allowOutside,
      shiftStartMin,
      shiftEndMin,
      hasBreak,
      breakStartMin,
      breakEndMin,
    };
  }

  // Fallback to salon's real workingHours when per-staff weeklySchedule hasn't been configured yet
  const salonHours = resolveSalonHoursForDayKey(salonWorkingHours, dayKey);
  if (!salonHours.isOpen) {
    return {
      isWorking: false,
      reasonAz: tx("booking.m9c80c3b814"),
      usedFallbackSalonHours: true,
      restrictedToSalonHours: false,
      allowOutsideSalonHours: allowOutside,
      shiftStartMin: 0,
      shiftEndMin: 0,
      hasBreak: false,
      breakStartMin: 0,
      breakEndMin: 0,
    };
  }

  return {
    isWorking: true,
    usedFallbackSalonHours: true,
    restrictedToSalonHours: false,
    allowOutsideSalonHours: allowOutside,
    shiftStartMin: salonHours.startMin,
    shiftEndMin: salonHours.endMin,
    hasBreak: false,
    breakStartMin: 0,
    breakEndMin: 0,
  };
}

export interface OccupiedInterval {
  bookingId: string;
  startMin: number;
  endMin: number;
}

export function extractOccupiedBookingIntervals(
  bookings: BookingRecord[],
  params: {
    salonId: string;
    dateIso: string;
    staffId: string;
    activeStaffCount: number;
    slotLocks?: SlotLockRecord[];
  }
): OccupiedInterval[] {
  const intervals: OccupiedInterval[] = [];
  const seenBookingIds = new Set<string>();

  for (const b of bookings) {
    if (b.salonId !== params.salonId) continue;
    if (b.appointmentDate !== params.dateIso) continue;
    if (b.status === 'cancelled') continue;
    if (!isValidTimeHHMM(b.appointmentTime)) continue;

    const matchesStaff =
      b.staffId === params.staffId ||
      (b.staffId === 'any' && params.activeStaffCount <= 1);
    if (!matchesStaff) continue;

    const startMin =
      typeof b.startMinutes === 'number'
        ? b.startMinutes
        : timeToMinutes(b.appointmentTime);
    const endMin =
      typeof b.endMinutes === 'number' && b.endMinutes > startMin
        ? b.endMinutes
        : startMin + Math.max(1, Number(b.totalDurationMinutes) || 30);

    seenBookingIds.add(b.id);
    intervals.push({
      bookingId: b.id,
      startMin,
      endMin,
    });
  }

  if (Array.isArray(params.slotLocks)) {
    for (const lock of params.slotLocks) {
      if (lock.salonId !== params.salonId) continue;
      if (lock.dateIso !== params.dateIso) continue;
      if (lock.staffId !== params.staffId) continue;
      if (seenBookingIds.has(lock.bookingId)) continue;

      seenBookingIds.add(lock.bookingId);
      intervals.push({
        bookingId: lock.bookingId,
        startMin: lock.startMinutes,
        endMin: lock.endMinutes,
      });
    }
  }

  return intervals;
}

export interface AvailableTimeSlot {
  startTime: string;
  endTime: string;
  startMin: number;
  endMin: number;
  availableStaffIds: string[];
}

export interface StaffSlotCalculationResult {
  shift: ResolvedStaffShift;
  slots: AvailableTimeSlot[];
}

export function calculateStaffAvailableSlots(params: {
  member: StaffMember;
  salonId: string;
  salonWorkingHours: WorkingHoursDay[];
  salonAllowOutsideSalonHours?: boolean;
  dateIso: string;
  durationMinutes: number;
  realBookings: BookingRecord[];
  slotLocks?: SlotLockRecord[];
  activeStaffCount: number;
  bakuClock?: BakuClockInfo;
  stepMinutes?: number;
}): StaffSlotCalculationResult {
  const bakuClock = params.bakuClock ?? getBakuClock();
  const stepMinutes = Math.max(5, params.stepMinutes ?? DEFAULT_SLOT_STEP_MINUTES);
  const shift = resolveStaffShiftForDate(
    params.member,
    params.dateIso,
    params.salonWorkingHours,
    { allowOutsideSalonHours: params.salonAllowOutsideSalonHours }
  );

  if (!shift.isWorking || params.durationMinutes <= 0) {
    return { shift, slots: [] };
  }

  if (params.dateIso < bakuClock.dateIso) {
    return {
      shift: {
        ...shift,
        reasonAz: tx("booking.md5138b6602"),
      },
      slots: [],
    };
  }

  const occupied = extractOccupiedBookingIntervals(params.realBookings, {
    salonId: params.salonId,
    dateIso: params.dateIso,
    staffId: params.member.id,
    activeStaffCount: params.activeStaffCount,
    slotLocks: params.slotLocks,
  });

  const isTodayInBaku = params.dateIso === bakuClock.dateIso;
  const slots: AvailableTimeSlot[] = [];
  const alignedStartMin =
    stepMinutes === DEFAULT_SLOT_STEP_MINUTES
      ? Math.ceil(shift.shiftStartMin / DEFAULT_SLOT_STEP_MINUTES) *
        DEFAULT_SLOT_STEP_MINUTES
      : shift.shiftStartMin;

  for (
    let startMin = alignedStartMin;
    startMin + params.durationMinutes <= shift.shiftEndMin;
    startMin += stepMinutes
  ) {
    const endMin = startMin + params.durationMinutes;

    // Never show start times in the past (Asia/Baku)
    if (isTodayInBaku && startMin <= bakuClock.minutesFromMidnight) {
      continue;
    }

    // Never overlap staff break
    if (
      shift.hasBreak &&
      intervalsOverlap(startMin, endMin, shift.breakStartMin, shift.breakEndMin)
    ) {
      continue;
    }

    if (staffTimeOffOverlaps(params.member, params.dateIso, startMin, endMin)) continue;

    // Never overlap real existing bookings
    const hasBookingConflict = occupied.some((occ) =>
      intervalsOverlap(startMin, endMin, occ.startMin, occ.endMin)
    );
    if (hasBookingConflict) {
      continue;
    }

    slots.push({
      startTime: minutesToHHMM(startMin),
      endTime: minutesToHHMM(endMin),
      startMin,
      endMin,
      availableStaffIds: [params.member.id],
    });
  }

  return { shift, slots };
}

export function getQualifiedStaffForServices(
  salon: Salon,
  selectedServices: SalonService[]
): StaffMember[] {
  const activeStaff = getPublicActiveStaff(salon.staff);
  if (selectedServices.length === 0) return activeStaff;

  const selectedIds = selectedServices.map((s) => s.id);
  return activeStaff.filter((member) => {
    const qualified = (
      member as StaffMember & { qualifiedServiceIds?: string[] }
    ).qualifiedServiceIds;
    if (!Array.isArray(qualified) || qualified.length === 0) {
      return true;
    }
    return selectedIds.every((id) => qualified.includes(id));
  });
}

export interface DynamicAvailabilityResult {
  dateIso: string;
  slots: AvailableTimeSlot[];
  isWorkingDay: boolean;
  usedFallbackSalonHours: boolean;
  shiftWindowLabel?: string;
  breakWindowLabel?: string;
  emptyReasonAz?: string;
}

export function calculateDynamicAvailabilityForDate(params: {
  salon: Salon;
  selectedServices: SalonService[];
  selectedStaffId: string | null;
  dateIso: string;
  realBookings: BookingRecord[];
  slotLocks?: SlotLockRecord[];
  bakuClock?: BakuClockInfo;
  stepMinutes?: number;
}): DynamicAvailabilityResult {
  const bakuClock = params.bakuClock ?? getBakuClock();

  if (!params.salon.isDemo && params.salon.approvalStatus !== 'approved') {
    return {
      dateIso: params.dateIso,
      slots: [],
      isWorkingDay: false,
      usedFallbackSalonHours: false,
      emptyReasonAz:
        tx("booking.m47c395cc5f"),
    };
  }

  if (params.selectedServices.length === 0) {
    return {
      dateIso: params.dateIso,
      slots: [],
      isWorkingDay: false,
      usedFallbackSalonHours: false,
      emptyReasonAz:
        tx("booking.m351d46f4fa"),
    };
  }

  const totalDuration = params.selectedServices.reduce(
    (sum, s) => sum + Math.max(0, Number(s.durationMinutes) || 0),
    0
  );
  if (totalDuration <= 0) {
    return {
      dateIso: params.dateIso,
      slots: [],
      isWorkingDay: false,
      usedFallbackSalonHours: false,
      emptyReasonAz: tx("booking.mdfb941633f"),
    };
  }

  if (params.dateIso < bakuClock.dateIso) {
    return {
      dateIso: params.dateIso,
      slots: [],
      isWorkingDay: false,
      usedFallbackSalonHours: false,
      emptyReasonAz: tx("booking.m2d31b0d092"),
    };
  }

  const qualifiedStaff = getQualifiedStaffForServices(
    params.salon,
    params.selectedServices
  );
  if (qualifiedStaff.length === 0) {
    return {
      dateIso: params.dateIso,
      slots: [],
      isWorkingDay: false,
      usedFallbackSalonHours: false,
      emptyReasonAz:
        tx("booking.m815fd1ae18"),
    };
  }

  // Specific staff member selected
  if (params.selectedStaffId !== null) {
    const member = qualifiedStaff.find((m) => m.id === params.selectedStaffId);
    if (!member) {
      return {
        dateIso: params.dateIso,
        slots: [],
        isWorkingDay: false,
        usedFallbackSalonHours: false,
        emptyReasonAz: tx("booking.m62f948bd32"),
      };
    }

    const calc = calculateStaffAvailableSlots({
      member,
      salonId: params.salon.id,
      salonWorkingHours: params.salon.workingHours,
      salonAllowOutsideSalonHours: params.salon.allowOutsideSalonHours,
      dateIso: params.dateIso,
      durationMinutes: totalDuration,
      realBookings: params.realBookings,
      slotLocks: params.slotLocks,
      activeStaffCount: qualifiedStaff.length,
      bakuClock,
      stepMinutes: params.stepMinutes,
    });

    if (!calc.shift.isWorking) {
      return {
        dateIso: params.dateIso,
        slots: [],
        isWorkingDay: false,
        usedFallbackSalonHours: calc.shift.usedFallbackSalonHours,
        emptyReasonAz: calc.shift.reasonAz ?? tx("booking.m3a1b2e7c88"),
      };
    }

    const shiftWindowLabel = `${minutesToHHMM(
      calc.shift.shiftStartMin
    )} – ${minutesToHHMM(calc.shift.shiftEndMin)}`;
    const breakWindowLabel = calc.shift.hasBreak
      ? `${minutesToHHMM(calc.shift.breakStartMin)} – ${minutesToHHMM(
          calc.shift.breakEndMin
        )}`
      : undefined;

    if (calc.slots.length === 0) {
      return {
        dateIso: params.dateIso,
        slots: [],
        isWorkingDay: true,
        usedFallbackSalonHours: calc.shift.usedFallbackSalonHours,
        shiftWindowLabel,
        breakWindowLabel,
        emptyReasonAz:
          params.dateIso === bakuClock.dateIso
            ? tx("booking.m47ae606a62")
            : tx("booking.mbdc2174290"),
      };
    }

    return {
      dateIso: params.dateIso,
      slots: calc.slots,
      isWorkingDay: true,
      usedFallbackSalonHours: calc.shift.usedFallbackSalonHours,
      shiftWindowLabel,
      breakWindowLabel,
    };
  }

  // "Fərqi yoxdur" (union across all qualified active staff members)
  const slotMap = new Map<number, AvailableTimeSlot>();
  let anyWorking = false;
  let anyFallback = false;

  for (const member of qualifiedStaff) {
    const calc = calculateStaffAvailableSlots({
      member,
      salonId: params.salon.id,
      salonWorkingHours: params.salon.workingHours,
      salonAllowOutsideSalonHours: params.salon.allowOutsideSalonHours,
      dateIso: params.dateIso,
      durationMinutes: totalDuration,
      realBookings: params.realBookings,
      slotLocks: params.slotLocks,
      activeStaffCount: qualifiedStaff.length,
      bakuClock,
      stepMinutes: params.stepMinutes,
    });
    if (calc.shift.isWorking) anyWorking = true;
    if (calc.shift.usedFallbackSalonHours) anyFallback = true;

    for (const slot of calc.slots) {
      const existing = slotMap.get(slot.startMin);
      if (existing) {
        existing.availableStaffIds.push(member.id);
      } else {
        slotMap.set(slot.startMin, {
          ...slot,
          availableStaffIds: [member.id],
        });
      }
    }
  }

  const mergedSlots = Array.from(slotMap.values()).sort(
    (a, b) => a.startMin - b.startMin
  );

  if (!anyWorking) {
    return {
      dateIso: params.dateIso,
      slots: [],
      isWorkingDay: false,
      usedFallbackSalonHours: anyFallback,
      emptyReasonAz:
        tx("booking.m95a8b459e8"),
    };
  }

  if (mergedSlots.length === 0) {
    return {
      dateIso: params.dateIso,
      slots: [],
      isWorkingDay: true,
      usedFallbackSalonHours: anyFallback,
      emptyReasonAz:
        params.dateIso === bakuClock.dateIso
          ? tx("booking.m47ae606a62")
          : tx("booking.mdac5e8c344"),
    };
  }

  return {
    dateIso: params.dateIso,
    slots: mergedSlots,
    isWorkingDay: true,
    usedFallbackSalonHours: anyFallback,
  };
}

export interface AvailabilityCalendarDay {
  dateIso: string;
  dayKey: StaffDayKey;
  dayNumber: number;
  monthName: string;
  monthShort: string;
  weekdayFull: string;
  weekdayShort: string;
  shortLabel: string;
  longLabel: string;
  isToday: boolean;
  isTomorrow: boolean;
  isWorkingDay: boolean;
  availableCount: number;
}

export function buildAvailabilityCalendarDays(params: {
  salon: Salon;
  selectedServices: SalonService[];
  selectedStaffId: string | null;
  realBookings: BookingRecord[];
  slotLocks?: SlotLockRecord[];
  daysCount?: number;
  bakuClock?: BakuClockInfo;
}): AvailabilityCalendarDay[] {
  const bakuClock = params.bakuClock ?? getBakuClock();
  const lastDateIso = bookingCalendarEndDate(bakuClock.dateIso);
  const horizonDays = (Date.parse(lastDateIso) - Date.parse(bakuClock.dateIso)) / 86_400_000 + 1;
  const count = Math.max(1, Math.min(horizonDays, params.daysCount ?? horizonDays));
  const result: AvailabilityCalendarDay[] = [];

  for (let offset = 0; offset < count; offset++) {
    const dateIso = addDaysToIsoDate(bakuClock.dateIso, offset);
    const formatted = formatIsoDateAz(dateIso);
    const availability = calculateDynamicAvailabilityForDate({
      salon: params.salon,
      selectedServices: params.selectedServices,
      selectedStaffId: params.selectedStaffId,
      dateIso,
      realBookings: params.realBookings,
      slotLocks: params.slotLocks,
      bakuClock,
    });

    result.push({
      dateIso,
      dayKey: getDayKeyForIsoDate(dateIso),
      dayNumber: formatted.dayNumber,
      monthName: formatted.monthName,
      monthShort: formatted.monthShort,
      weekdayFull: formatted.weekdayFull,
      weekdayShort: formatted.weekdayShort,
      shortLabel: formatted.shortLabel,
      longLabel: formatted.longLabel,
      isToday: offset === 0,
      isTomorrow: offset === 1,
      isWorkingDay: availability.isWorkingDay,
      availableCount: availability.slots.length,
    });
  }

  return result;
}
