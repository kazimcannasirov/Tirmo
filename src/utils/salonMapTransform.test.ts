import test from 'node:test';
import assert from 'node:assert/strict';
import type { SalonService, StaffMember, WorkingHoursDay } from '../types/salon';
import { DEFAULT_WORKING_HOURS } from './salonRegistration';
import { createDefaultStaffWeeklySchedule } from './salonScheduling';
import {
  normalizeStaffScheduleToMap,
  parseSalonWorkingHoursToDayMap,
  transformSalonToKeyedMaps,
  transformServicesArrayToMap,
  transformStaffArrayToMap,
} from './salonMapTransform';

function makeValid7DaySchedule() {
  return createDefaultStaffWeeklySchedule(DEFAULT_WORKING_HOURS).map((d) =>
    d.dayKey === 'sun'
      ? { ...d, isDayOff: true }
      : {
          ...d,
          isDayOff: false,
          startTime: d.dayKey === 'sat' ? '10:00' : '09:00',
          endTime: '19:00',
          hasBreak: true,
          breakStart: '13:00',
          breakEnd: '14:00',
        }
  );
}

test('transforms 30, 45, 60, and 120-minute services cleanly and preserves IDs, pricing, durations, and active status', () => {
  const services: SalonService[] = [
    {
      id: 'srv-30',
      salonId: 'salon-1',
      category: 'Saqqal',
      name: 'Saqqal baxımı',
      description: 'Düzəliş',
      durationMinutes: 30,
      priceAzn: 20,
      isActive: true,
    },
    {
      id: 'srv-45',
      salonId: 'salon-1',
      category: 'Saç',
      name: 'Klassik saç kəsimi',
      description: 'Kəsim',
      durationMinutes: 45,
      priceAzn: 30,
      isActive: true,
    },
    {
      id: 'srv-60',
      salonId: 'salon-1',
      category: 'Kompleks',
      name: 'Tam baxım',
      description: 'Saç və saqqal',
      durationMinutes: 60,
      priceAzn: 55,
      isActive: true,
    },
    {
      id: 'srv-120',
      salonId: 'salon-1',
      category: 'Spa',
      name: 'VIP Spa Paket',
      description: '120 dəqiqəlik prosedur',
      durationMinutes: 120,
      priceAzn: 110,
      isActive: false,
    },
  ];

  const result = transformServicesArrayToMap(services, 'salon-1');
  assert.equal(result.isValid, true);
  assert.equal(result.errors.length, 0);
  assert.equal(result.warnings.length, 0);
  assert.deepEqual(Object.keys(result.servicesById), [
    'srv-30',
    'srv-45',
    'srv-60',
    'srv-120',
  ]);
  assert.equal(result.servicesById['srv-30'].durationMinutes, 30);
  assert.equal(result.servicesById['srv-45'].durationMinutes, 45);
  assert.equal(result.servicesById['srv-60'].durationMinutes, 60);
  assert.equal(result.servicesById['srv-120'].durationMinutes, 120);
  assert.equal(result.servicesById['srv-120'].priceAzn, 110);
  assert.equal(result.servicesById['srv-120'].isActive, false);
});

test('detects duplicate service IDs, invalid service IDs, and out-of-range durations (>240 or non-integer)', () => {
  const duplicateResult = transformServicesArrayToMap(
    [
      {
        id: 'srv-dup',
        salonId: 'salon-1',
        category: 'Saç',
        name: 'Xidmət 1',
        description: '',
        durationMinutes: 30,
        priceAzn: 20,
        isActive: true,
      },
      {
        id: 'srv-dup',
        salonId: 'salon-1',
        category: 'Saç',
        name: 'Xidmət 2',
        description: '',
        durationMinutes: 45,
        priceAzn: 30,
        isActive: true,
      },
    ],
    'salon-1'
  );
  assert.equal(duplicateResult.isValid, false);
  assert.ok(
    duplicateResult.errors.some((e) => e.code === 'DUPLICATE_SERVICE_ID')
  );

  const invalidResult = transformServicesArrayToMap(
    [
      {
        id: 'bad id with spaces!',
        salonId: 'salon-1',
        category: 'Saç',
        name: 'A',
        description: '',
        durationMinutes: 300,
        priceAzn: 0,
      },
      {
        id: 'srv-300',
        salonId: 'salon-1',
        category: 'Saç',
        name: 'Uzun prosedur',
        description: '',
        durationMinutes: 300, // legacy >240 needs manual review
        priceAzn: 0,
      },
    ],
    'salon-1'
  );
  assert.equal(invalidResult.isValid, false);
  assert.ok(invalidResult.errors.some((e) => e.code === 'INVALID_SERVICE_ID'));
  assert.ok(
    invalidResult.errors.some((e) => e.code === 'INVALID_SERVICE_DURATION')
  );
  assert.ok(
    invalidResult.errors.some((e) => e.code === 'INVALID_SERVICE_PRICE')
  );
});

test('normalizes valid 7-day staff schedule with working hours, breaks, and days off into numeric minutes', () => {
  const schedule = makeValid7DaySchedule();
  const res = normalizeStaffScheduleToMap(schedule);

  assert.equal(res.isValid, true);
  assert.equal(res.errors.length, 0);
  assert.ok(res.scheduleByDay);
  assert.deepEqual(res.scheduleByDay.mon, {
    dayKey: 'mon',
    isDayOff: false,
    startMin: 540, // 09:00
    endMin: 1140, // 19:00
    hasBreak: true,
    breakStartMin: 780, // 13:00
    breakEndMin: 840, // 14:00
  });
  assert.deepEqual(res.scheduleByDay.sat, {
    dayKey: 'sat',
    isDayOff: false,
    startMin: 600, // 10:00
    endMin: 1140,
    hasBreak: true,
    breakStartMin: 780,
    breakEndMin: 840,
  });
  assert.deepEqual(res.scheduleByDay.sun, {
    dayKey: 'sun',
    isDayOff: true,
    startMin: 0,
    endMin: 0,
    hasBreak: false,
    breakStartMin: 0,
    breakEndMin: 0,
  });
});

test('never guesses missing schedule entries and rejects incomplete, duplicate, or invalid schedule days', () => {
  const missingResult = normalizeStaffScheduleToMap(undefined);
  assert.equal(missingResult.isValid, false);
  assert.equal(missingResult.scheduleByDay, null);
  assert.ok(
    missingResult.errors.some((e) => e.code === 'MISSING_STAFF_SCHEDULE')
  );

  // Incomplete 6-day schedule (Sunday missing)
  const sixDays = makeValid7DaySchedule().filter((d) => d.dayKey !== 'sun');
  const incompleteResult = normalizeStaffScheduleToMap(sixDays);
  assert.equal(incompleteResult.isValid, false);
  assert.equal(incompleteResult.scheduleByDay, null);
  assert.ok(
    incompleteResult.errors.some(
      (e) => e.code === 'INVALID_STAFF_SCHEDULE_LENGTH'
    )
  );
  assert.ok(
    incompleteResult.errors.some((e) => e.code === 'MISSING_SCHEDULE_DAY')
  );

  // Duplicate Monday replacing Sunday
  const duplicateDay = makeValid7DaySchedule().map((d) =>
    d.dayKey === 'sun' ? { ...d, dayKey: 'mon' as const } : d
  );
  const dupDayResult = normalizeStaffScheduleToMap(duplicateDay);
  assert.equal(dupDayResult.isValid, false);
  assert.ok(
    dupDayResult.errors.some((e) => e.code === 'DUPLICATE_SCHEDULE_DAY')
  );

  // Conflicting dayLabel vs dayKey
  const conflictingLabel = makeValid7DaySchedule().map((d) =>
    d.dayKey === 'mon' ? { ...d, dayLabel: 'Bazar' } : d
  );
  const conflictLabelResult = normalizeStaffScheduleToMap(conflictingLabel);
  assert.equal(conflictLabelResult.isValid, false);
  assert.ok(
    conflictLabelResult.errors.some(
      (e) => e.code === 'CONFLICTING_DAY_LABEL_AND_KEY'
    )
  );
});

test('detects invalid working times, inverted breaks, breaks outside shift, and active staff with zero working days', () => {
  const badShift = makeValid7DaySchedule().map((d) =>
    d.dayKey === 'mon' ? { ...d, startTime: '19:00', endTime: '09:00' } : d
  );
  const badShiftRes = normalizeStaffScheduleToMap(badShift);
  assert.equal(badShiftRes.isValid, false);
  assert.ok(
    badShiftRes.errors.some((e) => e.code === 'INVALID_WORK_TIME_ORDER')
  );

  const badFormat = makeValid7DaySchedule().map((d) =>
    d.dayKey === 'tue' ? { ...d, startTime: '9:00' } : d
  );
  const badFormatRes = normalizeStaffScheduleToMap(badFormat);
  assert.equal(badFormatRes.isValid, false);
  assert.ok(
    badFormatRes.errors.some((e) => e.code === 'INVALID_WORK_TIME_FORMAT')
  );

  const badBreak = makeValid7DaySchedule().map((d) =>
    d.dayKey === 'wed'
      ? { ...d, hasBreak: true, breakStart: '18:00', breakEnd: '19:30' }
      : d
  );
  const badBreakRes = normalizeStaffScheduleToMap(badBreak);
  assert.equal(badBreakRes.isValid, false);
  assert.ok(badBreakRes.errors.some((e) => e.code === 'BREAK_OUTSIDE_SHIFT'));

  const invertedBreak = makeValid7DaySchedule().map((d) =>
    d.dayKey === 'thu'
      ? { ...d, hasBreak: true, breakStart: '14:00', breakEnd: '13:00' }
      : d
  );
  const invertedBreakRes = normalizeStaffScheduleToMap(invertedBreak);
  assert.equal(invertedBreakRes.isValid, false);
  assert.ok(
    invertedBreakRes.errors.some((e) => e.code === 'INVALID_BREAK_TIME_ORDER')
  );

  const allOff = makeValid7DaySchedule().map((d) => ({ ...d, isDayOff: true }));
  const allOffActiveRes = normalizeStaffScheduleToMap(allOff, {
    isStaffActive: true,
  });
  assert.equal(allOffActiveRes.isValid, false);
  assert.ok(
    allOffActiveRes.errors.some(
      (e) => e.code === 'ACTIVE_STAFF_NO_WORKING_DAYS'
    )
  );
});

test('transforms staff array into staffById, preserves service qualifications, and catches duplicate staff IDs and unknown service refs', () => {
  const servicesRes = transformServicesArrayToMap(
    [
      {
        id: 'srv-30',
        salonId: 'salon-1',
        category: 'Saqqal',
        name: 'Saqqal',
        description: '',
        durationMinutes: 30,
        priceAzn: 20,
        isActive: true,
      },
      {
        id: 'srv-60',
        salonId: 'salon-1',
        category: 'Saç',
        name: 'Saç kəsimi',
        description: '',
        durationMinutes: 60,
        priceAzn: 35,
        isActive: true,
      },
    ],
    'salon-1'
  );

  const validStaff: Array<StaffMember & { qualifiedServiceIds?: string[] }> = [
    {
      id: 'staff-1',
      salonId: 'salon-1',
      fullName: 'Rəşad Səfərov',
      role: 'Baş bərbər',
      experienceYears: 8,
      rating: 4.9,
      isActive: true,
      qualifiedServiceIds: ['srv-30', 'srv-60'],
      weeklySchedule: makeValid7DaySchedule(),
    },
  ];

  const validRes = transformStaffArrayToMap(validStaff, {
    salonId: 'salon-1',
    servicesById: servicesRes.servicesById,
  });
  assert.equal(validRes.isValid, true);
  assert.deepEqual(validRes.staffById['staff-1'].qualifiedServiceIds, [
    'srv-30',
    'srv-60',
  ]);
  assert.equal(validRes.staffById['staff-1'].scheduleByDay.mon.startMin, 540);

  // Duplicate staff ID + unknown service qualification
  const badStaff = [
    validStaff[0],
    {
      ...validStaff[0],
      fullName: 'İkinci Rəşad',
    },
    {
      ...validStaff[0],
      id: 'staff-2',
      qualifiedServiceIds: ['srv-nonexistent'],
    },
  ];
  const badRes = transformStaffArrayToMap(badStaff, {
    salonId: 'salon-1',
    servicesById: servicesRes.servicesById,
  });
  assert.equal(badRes.isValid, false);
  assert.ok(badRes.errors.some((e) => e.code === 'DUPLICATE_STAFF_ID'));
  assert.ok(
    badRes.errors.some((e) => e.code === 'UNKNOWN_QUALIFIED_SERVICE_ID')
  );
});

test('parseSalonWorkingHoursToDayMap rejects ambiguous/conflicting working hours and transformSalonToKeyedMaps respects independent staff shifts by default', () => {
  const ambiguousHours: WorkingHoursDay[] = [
    { dayLabel: 'Hər gün', hours: 'Razılaşma ilə', isClosed: false },
  ];
  const ambRes = parseSalonWorkingHoursToDayMap(ambiguousHours);
  assert.equal(ambRes.isValid, false);
  assert.ok(
    ambRes.errors.some((e) => e.code === 'AMBIGUOUS_SALON_WORKING_HOURS')
  );

  const conflictingHours: WorkingHoursDay[] = [
    { dayLabel: 'Hər gün', hours: '09:00 – 20:00', isClosed: false },
    { dayLabel: 'Bazar', hours: '10:00 – 18:00', isClosed: false },
  ];
  const confRes = parseSalonWorkingHoursToDayMap(conflictingHours);
  assert.equal(confRes.isValid, false);
  assert.ok(
    confRes.errors.some((e) => e.code === 'CONFLICTING_SALON_WORKING_HOURS')
  );

  // Staff scheduled on Saturday 08:00-19:00 when salon opens at 10:00-20:00:
  // By default this is a VALID independent staff schedule (not treated as an error).
  const staffExceedingSchedule = makeValid7DaySchedule().map((d) =>
    d.dayKey === 'sat' ? { ...d, startTime: '08:00', endTime: '19:00' } : d
  );
  const salonInput = {
    id: 'salon-1',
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
    ],
    staff: [
      {
        id: 'staff-a',
        salonId: 'salon-1',
        fullName: 'Kamran Əliyev',
        role: 'Usta',
        experienceYears: 5,
        rating: 4.8,
        isActive: true,
        allowOutsideSalonHours: true,
        weeklySchedule: staffExceedingSchedule,
      },
    ],
  };

  const defaultRes = transformSalonToKeyedMaps(salonInput);
  assert.equal(defaultRes.isValid, true);
  assert.equal(defaultRes.requiresManualReview, false);
  assert.equal(
    defaultRes.errors.some((e) => e.code === 'STAFF_SHIFT_EXCEEDS_SALON_HOURS'),
    false
  );
  assert.equal(defaultRes.staffById['staff-a'].allowOutsideSalonHours, true);
  assert.equal(defaultRes.staffById['staff-a'].scheduleByDay.sat.startMin, 480);

  // Explicit opt-in enforceStaffWithinSalonHours: true still detects salon-hours overflow
  const strictRes = transformSalonToKeyedMaps(salonInput, {
    enforceStaffWithinSalonHours: true,
  });
  assert.equal(strictRes.isValid, false);
  assert.equal(strictRes.requiresManualReview, true);
  assert.ok(
    strictRes.errors.some((e) => e.code === 'STAFF_SHIFT_EXCEEDS_SALON_HOURS')
  );
});

test('transformSalonToKeyedMaps succeeds cleanly on valid salon data without mutating inputs', () => {
  const input = {
    id: 'salon-clean',
    workingHours: DEFAULT_WORKING_HOURS,
    services: [
      {
        id: 'srv-30',
        salonId: 'salon-clean',
        category: 'Saqqal',
        name: 'Saqqal düzəlişi',
        description: '',
        durationMinutes: 30,
        priceAzn: 18,
        isActive: true,
      },
      {
        id: 'srv-120',
        salonId: 'salon-clean',
        category: 'Kompleks',
        name: 'Tam baxım',
        description: '',
        durationMinutes: 120,
        priceAzn: 95,
        isActive: true,
      },
    ],
    staff: [
      {
        id: 'staff-a',
        salonId: 'salon-clean',
        fullName: 'Nihad Məmmədov',
        role: 'Baş bərbər',
        experienceYears: 7,
        rating: 5.0,
        isActive: true,
        qualifiedServiceIds: ['srv-30', 'srv-120'],
        weeklySchedule: makeValid7DaySchedule(),
      },
    ],
  };

  const snapshotBefore = JSON.stringify(input);
  const res = transformSalonToKeyedMaps(input);
  assert.equal(JSON.stringify(input), snapshotBefore);

  assert.equal(res.isValid, true);
  assert.equal(res.requiresManualReview, false);
  assert.equal(res.errors.length, 0);
  assert.equal(res.warnings.length, 0);
  assert.equal(res.servicesById['srv-30'].priceAzn, 18);
  assert.equal(res.servicesById['srv-120'].durationMinutes, 120);
  assert.equal(res.staffById['staff-a'].scheduleByDay.mon.startMin, 540);
  assert.equal(res.staffById['staff-a'].scheduleByDay.sun.isDayOff, true);
  assert.equal(res.salonScheduleByDay?.sat.startMin, 600);
});
