import test from 'node:test';
import assert from 'node:assert/strict';
import type { BookingRecord, Salon, StaffMember } from '../types/salon';
import {
  buildAvailabilityCalendarDays,
  calculateDynamicAvailabilityForDate,
  calculateStaffAvailableSlots,
  getBakuClock,
  getDayKeyForIsoDate,
  type BakuClockInfo,
} from './availability';
import { DEFAULT_WORKING_HOURS } from './salonRegistration';
import { createDefaultStaffWeeklySchedule } from './salonScheduling';

function createTestSalon(): Salon {
  const scheduleA = createDefaultStaffWeeklySchedule(DEFAULT_WORKING_HOURS).map(
    (d) =>
      d.dayKey === 'sun'
        ? { ...d, isDayOff: true }
        : {
            ...d,
            isDayOff: false,
            startTime: '09:00',
            endTime: '18:00',
            hasBreak: true,
            breakStart: '13:00',
            breakEnd: '14:00',
          }
  );

  const scheduleB = createDefaultStaffWeeklySchedule(DEFAULT_WORKING_HOURS).map(
    (d) =>
      d.dayKey === 'mon'
        ? { ...d, isDayOff: true }
        : {
            ...d,
            isDayOff: false,
            startTime: '10:00',
            endTime: '19:00',
            hasBreak: false,
            breakStart: '13:00',
            breakEnd: '14:00',
          }
  );

  const staff: StaffMember[] = [
    {
      id: 'staff-a',
      salonId: 'salon-1',
      fullName: 'Rəşad Əliyev',
      role: 'Baş bərbər',
      experienceYears: 7,
      rating: 4.9,
      isActive: true,
      weeklySchedule: scheduleA,
    },
    {
      id: 'staff-b',
      salonId: 'salon-1',
      fullName: 'Kamran Quliyev',
      role: 'Bərbər',
      experienceYears: 4,
      rating: 4.8,
      isActive: true,
      weeklySchedule: scheduleB,
    },
    {
      id: 'staff-inactive',
      salonId: 'salon-1',
      fullName: 'Deaktiv Usta',
      role: 'Bərbər',
      experienceYears: 2,
      rating: 4.5,
      isActive: false,
      weeklySchedule: scheduleA,
    },
  ];

  return {
    id: 'salon-1',
    slug: 'salon-1',
    tenantId: 'tenant-1',
    ownerUid: 'owner-1',
    approvalStatus: 'approved',
    salonType: 'barber',
    isDemo: false,
    name: 'Test Bərbər',
    category: 'barber',
    categories: ['barber'],
    unisex: false,
    categoryLabel: 'Bərbərxana',
    tagline: 'Test',
    description: 'Test salon təsviri',
    city: 'Bakı',
    district: 'Səbail',
    address: 'Nizami 10',
    phone: '+994 50 111 22 33',
    instagramHandle: '@test',
    rating: 4.9,
    reviewCount: 10,
    startingPriceAzn: 25,
    isOpenNow: true,
    todayHours: '09:00 – 19:00',
    isFeatured: false,
    coverImageKey: 'barberLounge',
    coverImage: '',
    galleryImages: [],
    highlights: [],
    workingHours: DEFAULT_WORKING_HOURS,
    services: [
      {
        id: 'srv-45',
        salonId: 'salon-1',
        category: 'Saç',
        name: 'Saç kəsimi',
        description: 'Kəsim',
        durationMinutes: 45,
        priceAzn: 30,
        isActive: true,
      },
      {
        id: 'srv-60',
        salonId: 'salon-1',
        category: 'Kompleks',
        name: 'Kompleks baxım',
        description: 'Saç və saqqal',
        durationMinutes: 60,
        priceAzn: 50,
        isActive: true,
      },
      {
        id: 'srv-inactive',
        salonId: 'salon-1',
        category: 'Saç',
        name: 'Deaktiv xidmət',
        description: 'Gizli',
        durationMinutes: 30,
        priceAzn: 20,
        isActive: false,
      },
    ],
    staff,
    reviews: [],
    availableDates: [],
    availableTimeSlots: [],
  };
}

test('getBakuClock computes UTC+4 Asia/Baku date and minutes independently of host timezone', () => {
  // 2026-11-16T08:15:00Z => 12:15 in Asia/Baku (UTC+4), Monday
  const utcInstant = new Date('2026-11-16T08:15:00.000Z');
  const clock = getBakuClock(utcInstant);
  assert.equal(clock.dateIso, '2026-11-16');
  assert.equal(clock.minutesFromMidnight, 12 * 60 + 15);
  assert.equal(clock.dayKey, 'mon');

  // 2026-11-16T21:10:00Z => 2026-11-17 01:10 in Asia/Baku (crosses midnight!)
  const lateUtc = new Date('2026-11-16T21:10:00.000Z');
  const lateClock = getBakuClock(lateUtc);
  assert.equal(lateClock.dateIso, '2026-11-17');
  assert.equal(lateClock.minutesFromMidnight, 70);
  assert.equal(lateClock.dayKey, 'tue');
});

test('calculateStaffAvailableSlots excludes breaks, shift-end overflows, days off, and past Baku times', () => {
  const salon = createTestSalon();
  const staffA = salon.staff[0]; // 09:00-18:00, break 13:00-14:00, Sun off
  const mondayIso = '2026-11-16';
  assert.equal(getDayKeyForIsoDate(mondayIso), 'mon');

  // Future date, 60-min service:
  // Last slot before break is 12:00 (12:00-13:00). 12:30 (12:30-13:30) and 13:00 and 13:30 MUST be excluded!
  // Last slot of shift is 17:00 (17:00-18:00). 17:30 (17:30-18:30) MUST be excluded!
  const futureClock: BakuClockInfo = {
    dateIso: '2026-11-15',
    minutesFromMidnight: 10 * 60,
    dayKey: 'sun',
  };
  const monRes = calculateStaffAvailableSlots({
    member: staffA,
    salonId: salon.id,
    salonWorkingHours: salon.workingHours,
    dateIso: mondayIso,
    durationMinutes: 60,
    realBookings: [],
    activeStaffCount: 2,
    bakuClock: futureClock,
  });

  const times = monRes.slots.map((s) => s.startTime);
  assert.deepEqual(times, [
    '09:00',
    '09:30',
    '10:00',
    '10:30',
    '11:00',
    '11:30',
    '12:00',
    '14:00',
    '14:30',
    '15:00',
    '15:30',
    '16:00',
    '16:30',
    '17:00',
  ]);
  assert.equal(times.includes('12:30'), false);
  assert.equal(times.includes('13:00'), false);
  assert.equal(times.includes('13:30'), false);
  assert.equal(times.includes('17:30'), false);

  // Today at 15:00 Baku time -> 15:00 and earlier MUST NOT appear; first slot is 15:30
  const todayAt1500: BakuClockInfo = {
    dateIso: mondayIso,
    minutesFromMidnight: 15 * 60,
    dayKey: 'mon',
  };
  const sameDayRes = calculateStaffAvailableSlots({
    member: staffA,
    salonId: salon.id,
    salonWorkingHours: salon.workingHours,
    dateIso: mondayIso,
    durationMinutes: 60,
    realBookings: [],
    activeStaffCount: 2,
    bakuClock: todayAt1500,
  });
  assert.deepEqual(
    sameDayRes.slots.map((s) => s.startTime),
    ['15:30', '16:00', '16:30', '17:00']
  );

  // Sunday is day off for staffA -> 0 slots
  const sundayRes = calculateStaffAvailableSlots({
    member: staffA,
    salonId: salon.id,
    salonWorkingHours: salon.workingHours,
    dateIso: '2026-11-22',
    durationMinutes: 45,
    realBookings: [],
    activeStaffCount: 2,
    bakuClock: futureClock,
  });
  assert.equal(sundayRes.shift.isWorking, false);
  assert.equal(sundayRes.slots.length, 0);
});

test('real Firestore bookings block overlapping slots while cancelled bookings do not', () => {
  const salon = createTestSalon();
  const mondayIso = '2026-11-16';
  const bakuClock: BakuClockInfo = {
    dateIso: '2026-11-15',
    minutesFromMidnight: 9 * 60,
    dayKey: 'sun',
  };

  const realBookings: BookingRecord[] = [
    {
      id: 'bk-1',
      salonId: 'salon-1',
      salonName: 'Test Bərbər',
      salonOwnerId: 'owner-1',
      customerUid: 'cust-1',
      customerName: 'Orxan',
      customerPhone: '+994501111111',
      staffId: 'staff-a',
      staffName: 'Rəşad Əliyev',
      serviceIds: ['srv-60'],
      serviceNames: ['Kompleks baxım'],
      appointmentDate: mondayIso,
      appointmentTime: '10:30',
      totalDurationMinutes: 60, // blocks 10:30-11:30
      totalPriceAzn: 50,
      note: '',
      status: 'confirmed',
    },
    {
      id: 'bk-cancelled',
      salonId: 'salon-1',
      salonName: 'Test Bərbər',
      salonOwnerId: 'owner-1',
      customerUid: 'cust-2',
      customerName: 'Tural',
      customerPhone: '+994502222222',
      staffId: 'staff-a',
      staffName: 'Rəşad Əliyev',
      serviceIds: ['srv-60'],
      serviceNames: ['Kompleks baxım'],
      appointmentDate: mondayIso,
      appointmentTime: '15:00',
      totalDurationMinutes: 60,
      totalPriceAzn: 50,
      note: '',
      status: 'cancelled',
    },
  ];

  // For a 45-min service starting at:
  // 09:30 -> ends 10:15 (before 10:30) => ALLOWED
  // 10:00 -> ends 10:45 (overlaps 10:30) => BLOCKED
  // 10:30 -> ends 11:15 (overlaps 10:30) => BLOCKED
  // 11:00 -> ends 11:45 (overlaps 11:30) => BLOCKED
  // 11:30 -> ends 12:15 (starts at 11:30) => ALLOWED
  // 15:00 -> cancelled booking => ALLOWED
  const availability = calculateDynamicAvailabilityForDate({
    salon,
    selectedServices: [salon.services[0]], // 45 min
    selectedStaffId: 'staff-a',
    dateIso: mondayIso,
    realBookings,
    bakuClock,
  });

  const startTimes = availability.slots.map((s) => s.startTime);
  assert.equal(startTimes.includes('09:30'), true);
  assert.equal(startTimes.includes('10:00'), false);
  assert.equal(startTimes.includes('10:30'), false);
  assert.equal(startTimes.includes('11:00'), false);
  assert.equal(startTimes.includes('11:30'), true);
  assert.equal(startTimes.includes('15:00'), true);
});

test('multi-staff union ("Fərqi yoxdur"), non-approved salon gating, and calendar days behave accurately', () => {
  const salon = createTestSalon();
  const bakuClock: BakuClockInfo = {
    dateIso: '2026-11-16',
    minutesFromMidnight: 8 * 60,
    dayKey: 'mon',
  };

  // On Monday, staff-b has day off, staff-a works 09:00-18:00; on Sunday, staff-a has day off, staff-b works 10:00-19:00!
  const sundayAvailability = calculateDynamicAvailabilityForDate({
    salon,
    selectedServices: [salon.services[1]], // 60 min
    selectedStaffId: null,
    dateIso: '2026-11-22', // Sunday
    realBookings: [],
    bakuClock,
  });
  assert.equal(sundayAvailability.isWorkingDay, true);
  assert.equal(sundayAvailability.slots[0]?.startTime, '10:00');
  assert.deepEqual(sundayAvailability.slots[0]?.availableStaffIds, ['staff-b']);

  // Non-approved real salon exposes zero slots
  const pendingSalon: Salon = { ...salon, approvalStatus: 'pending' };
  const pendingRes = calculateDynamicAvailabilityForDate({
    salon: pendingSalon,
    selectedServices: [salon.services[0]],
    selectedStaffId: 'staff-a',
    dateIso: '2026-11-16',
    realBookings: [],
    bakuClock,
  });
  assert.equal(pendingRes.slots.length, 0);
  assert.ok(pendingRes.emptyReasonAz);

  // 7 calendar days starting from Baku today
  const cal = buildAvailabilityCalendarDays({
    salon,
    selectedServices: [salon.services[0]],
    selectedStaffId: 'staff-a',
    realBookings: [],
    daysCount: 7,
    bakuClock,
  });
  assert.equal(cal.length, 7);
  assert.equal(cal[0].isToday, true);
  assert.equal(cal[0].dateIso, '2026-11-16');
  assert.equal(cal[6].dayKey, 'sun');
  assert.equal(cal[6].isWorkingDay, false);
  assert.equal(cal[6].availableCount, 0);
});

test('outside-salon-hours policy: permitted staff use their own earlier/later shifts while unpermitted staff remain bounded by salon opening hours', () => {
  const baseSalon = createTestSalon();
  // Salon official public hours: 10:00 - 20:00 Mon-Sat, Sunday closed
  const publicHours10to20 = DEFAULT_WORKING_HOURS.map((d) =>
    d.dayLabel === 'Bazar'
      ? { ...d, hours: '10:00 – 18:00', isClosed: true }
      : { ...d, hours: '10:00 – 20:00', isClosed: false }
  );

  // Early barber: 09:00 - 20:00, break 13:00 - 14:00, Wed day off
  const earlySchedule = createDefaultStaffWeeklySchedule(publicHours10to20).map(
    (d) =>
      d.dayKey === 'wed'
        ? { ...d, isDayOff: true }
        : {
            ...d,
            isDayOff: false,
            startTime: '09:00',
            endTime: '20:00',
            hasBreak: true,
            breakStart: '13:00',
            breakEnd: '14:00',
          }
  );

  // Late stylist: 12:00 - 22:00 (2h past salon closing!), break 17:00 - 18:00, Mon day off, works Sun
  const lateSchedule = createDefaultStaffWeeklySchedule(publicHours10to20).map(
    (d) =>
      d.dayKey === 'mon'
        ? { ...d, isDayOff: true }
        : {
            ...d,
            isDayOff: false,
            startTime: '12:00',
            endTime: '22:00',
            hasBreak: true,
            breakStart: '17:00',
            breakEnd: '18:00',
          }
  );

  const bakuClock: BakuClockInfo = {
    dateIso: '2026-11-15',
    minutesFromMidnight: 8 * 60,
    dayKey: 'sun',
  };

  // Case 1: allowOutsideSalonHours = true -> barber gets 09:00 & 09:30 slots (and honors break 13:00-14:00)
  const salonPermitted: Salon = {
    ...baseSalon,
    workingHours: publicHours10to20,
    staff: [
      {
        ...baseSalon.staff[0],
        id: 'staff-early',
        fullName: 'Rəşad (Erkən növbə)',
        allowOutsideSalonHours: true,
        weeklySchedule: earlySchedule,
      },
      {
        ...baseSalon.staff[1],
        id: 'staff-late',
        fullName: 'Nigar (Axşam növbəsi)',
        allowOutsideSalonHours: false,
        weeklySchedule: lateSchedule,
      },
    ],
  };

  // Monday: only staff-early works (staff-late has Mon day off) -> 09:00 and 09:30 MUST appear!
  const monPermitted = calculateDynamicAvailabilityForDate({
    salon: salonPermitted,
    selectedServices: [salonPermitted.services[1]], // 60 min
    selectedStaffId: 'staff-early',
    dateIso: '2026-11-16', // Monday
    realBookings: [],
    bakuClock,
  });
  const earlyMonTimes = monPermitted.slots.map((s) => s.startTime);
  assert.equal(earlyMonTimes[0], '09:00');
  assert.equal(earlyMonTimes.includes('09:30'), true);
  assert.equal(earlyMonTimes.includes('13:00'), false); // break excluded
  assert.equal(earlyMonTimes[earlyMonTimes.length - 1], '19:00');

  // Wednesday: staff-early has day off -> 0 slots for staff-early even with allowOutsideSalonHours: true
  const wedEarlyOff = calculateDynamicAvailabilityForDate({
    salon: salonPermitted,
    selectedServices: [salonPermitted.services[1]],
    selectedStaffId: 'staff-early',
    dateIso: '2026-11-18', // Wednesday
    realBookings: [],
    bakuClock,
  });
  assert.equal(wedEarlyOff.slots.length, 0);

  // Case 2: staff-early with allowOutsideSalonHours = false -> restricted strictly to 10:00 - 20:00
  const salonRestricted: Salon = {
    ...salonPermitted,
    staff: salonPermitted.staff.map((m) => ({
      ...m,
      allowOutsideSalonHours: false,
    })),
  };

  const monRestricted = calculateDynamicAvailabilityForDate({
    salon: salonRestricted,
    selectedServices: [salonRestricted.services[1]], // 60 min
    selectedStaffId: 'staff-early',
    dateIso: '2026-11-16',
    realBookings: [],
    bakuClock,
  });
  const restrictedMonTimes = monRestricted.slots.map((s) => s.startTime);
  assert.equal(restrictedMonTimes.includes('09:00'), false);
  assert.equal(restrictedMonTimes.includes('09:30'), false);
  assert.equal(restrictedMonTimes[0], '10:00');

  // Late stylist on Tuesday when restricted: 12:00-22:00 capped by salon 20:00 closing -> last 60-min slot is 19:00
  const tueRestrictedLate = calculateDynamicAvailabilityForDate({
    salon: salonRestricted,
    selectedServices: [salonRestricted.services[1]],
    selectedStaffId: 'staff-late',
    dateIso: '2026-11-17', // Tuesday
    realBookings: [],
    bakuClock,
  });
  const restrictedLateTimes = tueRestrictedLate.slots.map((s) => s.startTime);
  assert.equal(restrictedLateTimes[0], '12:00');
  assert.equal(restrictedLateTimes.includes('20:00'), false);
  assert.equal(restrictedLateTimes.includes('21:00'), false);
  assert.equal(restrictedLateTimes[restrictedLateTimes.length - 1], '19:00');

  // Case 3: Multi-staff "Fərqi yoxdur" (null) on Tuesday when early=allowed (09:00-20:00) and late=allowed (12:00-22:00):
  // Union starts at 09:00 (staff-early only) and runs until 21:00 (staff-late only), while both cover afternoon (minus各自 breaks)!
  const salonBothAllowed: Salon = {
    ...salonPermitted,
    staff: salonPermitted.staff.map((m) => ({
      ...m,
      allowOutsideSalonHours: true,
    })),
  };
  const tueUnion = calculateDynamicAvailabilityForDate({
    salon: salonBothAllowed,
    selectedServices: [salonBothAllowed.services[1]], // 60 min
    selectedStaffId: null,
    dateIso: '2026-11-17', // Tuesday
    realBookings: [],
    bakuClock,
  });
  const slot0900 = tueUnion.slots.find((s) => s.startTime === '09:00');
  const slot1300 = tueUnion.slots.find((s) => s.startTime === '13:00');
  const slot1700 = tueUnion.slots.find((s) => s.startTime === '17:00');
  const slot2100 = tueUnion.slots.find((s) => s.startTime === '21:00');
  assert.deepEqual(slot0900?.availableStaffIds, ['staff-early']);
  assert.deepEqual(slot1300?.availableStaffIds, ['staff-late']); // staff-early on break 13:00-14:00
  assert.deepEqual(slot1700?.availableStaffIds, ['staff-early']); // staff-late on break 17:00-18:00
  assert.deepEqual(slot2100?.availableStaffIds, ['staff-late']);

  // Sunday (salon public hours isClosed: true): restricted -> 0 slots; permitted staff-late -> 12:00..21:00
  const sunRestrictedLate = calculateDynamicAvailabilityForDate({
    salon: salonRestricted,
    selectedServices: [salonRestricted.services[1]],
    selectedStaffId: 'staff-late',
    dateIso: '2026-11-22', // Sunday
    realBookings: [],
    bakuClock,
  });
  assert.equal(sunRestrictedLate.slots.length, 0);

  const sunAllowedLate = calculateDynamicAvailabilityForDate({
    salon: salonBothAllowed,
    selectedServices: [salonBothAllowed.services[1]],
    selectedStaffId: 'staff-late',
    dateIso: '2026-11-22', // Sunday
    realBookings: [],
    bakuClock,
  });
  assert.equal(sunAllowedLate.slots[0]?.startTime, '12:00');
  assert.equal(
    sunAllowedLate.slots[sunAllowedLate.slots.length - 1]?.startTime,
    '21:00'
  );
});



test('booking calendar covers the current date and the following three full calendar months', () => {
  const salon = createTestSalon();
  const days = buildAvailabilityCalendarDays({
    salon,
    selectedServices: [salon.services[0]],
    selectedStaffId: 'staff-a',
    realBookings: [],
    bakuClock: {dateIso:'2026-12-10', minutesFromMidnight:0, dayKey:'thu'},
  });
  assert.equal(days[0].dateIso, '2026-12-10');
  assert.equal(days.at(-1)?.dateIso, '2027-03-31');
  assert.equal(days.some(day => day.dateIso === '2027-01-04' && day.availableCount > 0), true);
  assert.equal(days.some(day => day.dateIso === '2027-03-31' && day.availableCount > 0), true);
});
