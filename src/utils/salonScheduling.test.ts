import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { SalonService, StaffMember } from '../types/salon';
import { DEFAULT_WORKING_HOURS } from './salonRegistration';
import {
  buildSalonSchedulingUpdatePayload,
  createDefaultStaffWeeklySchedule,
  createEmptyStaffMember,
  findStaffShiftsOutsideSalonHours,
  getPublicActiveServices,
  getPublicActiveStaff,
  normalizeStaffWeeklySchedule,
  summarizeStaffScheduleAz,
  validateSalonSchedulingDraft,
  validateStaffMember,
} from './salonScheduling';

test('older schedules without break times use defaults without breaking the public catalogue', () => {
  const [monday] = createDefaultStaffWeeklySchedule(DEFAULT_WORKING_HOURS);
  Reflect.deleteProperty(monday, 'breakStart');
  Reflect.deleteProperty(monday, 'breakEnd');
  const [normalized] = normalizeStaffWeeklySchedule([monday]);
  assert.equal(normalized.startTime, monday.startTime);
  assert.equal(normalized.breakStart, '13:00');
  assert.equal(normalized.breakEnd, '14:00');
});

test('validateStaffMember checks names, working hours ordering, break boundaries, and active work days', () => {
  const validStaff = createEmptyStaffMember('salon-1', DEFAULT_WORKING_HOURS, '01');
  validStaff.fullName = 'Kamran Rəhimov';
  validStaff.role = 'Baş bərbər';
  validStaff.experienceYears = 6;
  validStaff.weeklySchedule = createDefaultStaffWeeklySchedule(DEFAULT_WORKING_HOURS).map(
    (d) =>
      d.dayKey === 'mon'
        ? {
            ...d,
            isDayOff: false,
            startTime: '09:00',
            endTime: '19:00',
            hasBreak: true,
            breakStart: '13:00',
            breakEnd: '14:00',
          }
        : d
  );

  assert.equal(validateStaffMember(validStaff), null);

  // Break outside working hours must fail cleanly
  const badBreak: StaffMember = {
    ...validStaff,
    weeklySchedule: validStaff.weeklySchedule.map((d) =>
      d.dayKey === 'mon'
        ? { ...d, hasBreak: true, breakStart: '08:30', breakEnd: '13:30' }
        : d
    ),
  };
  const breakErr = validateStaffMember(badBreak);
  assert.ok(breakErr?.schedule);

  // Active staff with 0 working days must fail
  const allOffActive: StaffMember = {
    ...validStaff,
    isActive: true,
    weeklySchedule: validStaff.weeklySchedule.map((d) => ({
      ...d,
      isDayOff: true,
    })),
  };
  assert.ok(validateStaffMember(allOffActive)?.schedule);

  // Deactivated staff with all days off is allowed
  const allOffInactive: StaffMember = {
    ...allOffActive,
    isActive: false,
  };
  assert.equal(validateStaffMember(allOffInactive), null);
});

test('validateSalonSchedulingDraft validates services, workingHours, and staff together', () => {
  const staff = createEmptyStaffMember('salon-1', DEFAULT_WORKING_HOURS, '01');
  staff.fullName = 'Aysel Quliyeva';
  staff.role = 'Kolorist';

  const ok = validateSalonSchedulingDraft({
    services: [
      {
        id: 'srv-1',
        category: 'Saç baxımı',
        name: 'Saç kəsimi və fen',
        description: 'Yuma daxil',
        durationMinutes: 45,
        priceAzn: 35,
        isActive: true,
      },
    ],
    staff: [staff],
    workingHours: DEFAULT_WORKING_HOURS,
  });
  assert.equal(ok.isValid, true);

  const bad = validateSalonSchedulingDraft({
    services: [
      {
        id: 'srv-1',
        category: 'Saç',
        name: 'A',
        description: '',
        durationMinutes: 5,
        priceAzn: 0,
        isActive: true,
      },
    ],
    staff: [{ ...staff, fullName: 'X' }],
    workingHours: DEFAULT_WORKING_HOURS.map((d) => ({ ...d, isClosed: true })),
  });
  assert.equal(bad.isValid, false);
  assert.ok(bad.servicesError);
  assert.ok(bad.workingHoursError);
  assert.ok(bad.staffErrors[staff.id]?.fullName);
});

test('buildSalonSchedulingUpdatePayload persists active flags, computes startingPriceAzn from active services, and strips protected fields', () => {
  const staff = createEmptyStaffMember('salon-42', DEFAULT_WORKING_HOURS, '10');
  staff.fullName = 'Murad Əliyev';
  staff.role = 'Bərbər';
  staff.isActive = false;

  const payload = buildSalonSchedulingUpdatePayload(
    {
      services: [
        {
          id: 'srv-inactive',
          category: 'Saqqal',
          name: 'Quru təraş',
          description: '',
          durationMinutes: 20,
          priceAzn: 15,
          isActive: false,
        },
        {
          id: 'srv-active',
          category: 'Saç',
          name: 'Klassik kəsim',
          description: 'Peşəkar üslub',
          durationMinutes: 45,
          priceAzn: 30,
          isActive: true,
        },
      ],
      staff: [staff],
      workingHours: DEFAULT_WORKING_HOURS,
    },
    'salon-42'
  ) as Record<string, unknown>;

  // startingPriceAzn derives from active service (30), ignoring inactive 15 AZN service
  assert.equal(payload.startingPriceAzn, 30);
  const services = payload.services as SalonService[];
  assert.equal(services[0].isActive, false);
  assert.equal(services[1].isActive, true);

  const staffOut = payload.staff as StaffMember[];
  assert.equal(staffOut[0].isActive, false);
  assert.equal(staffOut[0].weeklySchedule?.length, 7);

  for (const forbidden of [
    'id',
    'ownerUid',
    'tenantId',
    'approvalStatus',
    'isFeatured',
    'rating',
    'reviewCount',
    'createdAt',
    'role',
    'admins',
  ]) {
    assert.equal(forbidden in payload, false);
  }
});

test('public active filters hide deactivated services and deactivated staff members', () => {
  const services: SalonService[] = [
    {
      id: 's1',
      salonId: 'salon-1',
      category: 'Saç',
      name: 'Aktiv xidmət',
      description: '',
      durationMinutes: 30,
      priceAzn: 25,
      isActive: true,
    },
    {
      id: 's2',
      salonId: 'salon-1',
      category: 'Saç',
      name: 'Deaktiv xidmət',
      description: '',
      durationMinutes: 30,
      priceAzn: 20,
      isActive: false,
    },
  ];
  assert.deepEqual(
    getPublicActiveServices(services).map((s) => s.id),
    ['s1']
  );

  const staff: StaffMember[] = [
    {
      id: 'st1',
      salonId: 'salon-1',
      fullName: 'Aktiv Usta',
      role: 'Stilist',
      experienceYears: 4,
      rating: 4.9,
      isActive: true,
    },
    {
      id: 'st2',
      salonId: 'salon-1',
      fullName: 'Deaktiv Usta',
      role: 'Stilist',
      experienceYears: 2,
      rating: 4.7,
      isActive: false,
    },
  ];
  assert.deepEqual(
    getPublicActiveStaff(staff).map((m) => m.id),
    ['st1']
  );
});

test('summarizeStaffScheduleAz formats weekly working hours, break, and day off in natural Azerbaijani', () => {
  const schedule = createDefaultStaffWeeklySchedule(DEFAULT_WORKING_HOURS).map(
    (d) =>
      d.dayKey === 'sun'
        ? { ...d, isDayOff: true }
        : {
            ...d,
            isDayOff: false,
            startTime: '09:00',
            endTime: '19:00',
            hasBreak: true,
            breakStart: '13:00',
            breakEnd: '14:00',
          }
  );
  const summary = summarizeStaffScheduleAz(schedule);
  assert.equal(summary.hasSchedule, true);
  assert.match(summary.workingDaysSummary, /09:00 – 19:00/);
  assert.equal(summary.breakSummary, 'Fasilə: 13:00 – 14:00');
  assert.equal(summary.daysOffSummary, 'İstirahət: B');
});

test('firestore.rules enforces owner/admin scheduling updates on approved salons and preserves /admins protections', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // Approved salon owner scheduling branch
  assert.match(
    rules,
    /before\.ownerUid == request\.auth\.uid &&\s*isSalonOwner\(\)/
  );
  assert.match(
    rules,
    /'services',\s*'staff',\s*'workingHours',\s*'startingPriceAzn',\s*'todayHours',\s*'cancellationNoticeHours',\s*'updatedAt'/
  );

  assert.match(rules, /before\.approvalStatus == 'approved' && changed\.hasOnly/);

  // /admins collection & isAdmin remain strictly untouched
  assert.match(rules, /match \/admins\/\{userId\}[\s\S]*allow list: if false;/);
  assert.match(
    rules,
    /match \/admins\/\{userId\}[\s\S]*allow create, update, delete: if false;/
  );
  assert.match(
    rules,
    /get\(\/databases\/\$\(database\)\/documents\/admins\/\$\(request\.auth\.uid\)\)\.data\.active == true/
  );
});

test('findStaffShiftsOutsideSalonHours reports shifts outside salon hours informatively while keeping valid staff schedules valid and preserving allowOutsideSalonHours', () => {
  const salonHours10to20 = DEFAULT_WORKING_HOURS.map((d) =>
    d.dayLabel === 'Bazar'
      ? { ...d, hours: '10:00 – 18:00', isClosed: true }
      : { ...d, hours: '10:00 – 20:00', isClosed: false }
  );

  const member = createEmptyStaffMember('salon-1', salonHours10to20, 'early');
  member.fullName = 'Elçin Məmmədov';
  member.role = 'Baş bərbər';
  member.allowOutsideSalonHours = true;
  member.weeklySchedule = createDefaultStaffWeeklySchedule(salonHours10to20).map(
    (d) =>
      d.dayKey === 'mon'
        ? { ...d, isDayOff: false, startTime: '09:00', endTime: '20:00' }
        : d
  );

  // Never marks an independent shift invalid
  assert.equal(validateStaffMember(member), null);

  const outside = findStaffShiftsOutsideSalonHours(member, salonHours10to20);
  assert.equal(outside.length, 1);
  assert.equal(outside[0].dayKey, 'mon');
  assert.equal(outside[0].staffHours, '09:00 – 20:00');
  assert.equal(outside[0].salonHours, '10:00 – 20:00');

  const payload = buildSalonSchedulingUpdatePayload(
    {
      services: [
        {
          id: 'srv-1',
          category: 'Saç',
          name: 'Saç kəsimi',
          description: '',
          durationMinutes: 45,
          priceAzn: 25,
          isActive: true,
        },
      ],
      staff: [member],
      workingHours: salonHours10to20,
    },
    'salon-1'
  );
  assert.equal(payload.staff[0].allowOutsideSalonHours, true);
});

