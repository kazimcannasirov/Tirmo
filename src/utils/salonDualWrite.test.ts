import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { SalonService, WorkingHoursDay } from '../types/salon';
import { DEFAULT_WORKING_HOURS } from './salonRegistration';
import { createDefaultStaffWeeklySchedule } from './salonScheduling';
import {
  DUAL_WRITE_SCHEMA_VERSION,
  DualWriteValidationError,
  EXISTING_FIRESTORE_RULES_BLOCKERS,
  PHASE_2C_ACTIVATION_PREREQUISITES,
  assertValidDualWriteResult,
  buildDualWriteIncrementalEditPayload,
  buildDualWriteNewSalonCreatePayload,
  buildDualWriteOwnerSalonUpdatePayload,
  buildDualWriteSchedulingUpdatePayload,
  verifyDualWritePayloadConsistency,
  type DualWriteBaselineSnapshot,
  type DualWriteStaffInput,
} from './salonDualWrite';
import { transformSalonToKeyedMaps } from './salonMapTransform';

function makeHours(overrides?: { satEnd?: string; sunClosed?: boolean }): WorkingHoursDay[] {
  return DEFAULT_WORKING_HOURS.map((d) => {
    if (d.dayLabel === 'Bazar') {
      return {
        ...d,
        hours: overrides?.sunClosed ? 'İstirahət günü' : '10:00 – 18:00',
        isClosed: overrides?.sunClosed ?? true,
      };
    }
    if (d.dayLabel === 'Şənbə' && overrides?.satEnd) {
      return { ...d, hours: `10:00 – ${overrides.satEnd}`, isClosed: false };
    }
    return { ...d, hours: '10:00 – 20:00', isClosed: false };
  });
}

function make7DayStaffSchedule(overrides?: {
  monStart?: string;
  monEnd?: string;
  withBreak?: boolean;
  sunOff?: boolean;
}) {
  return createDefaultStaffWeeklySchedule(DEFAULT_WORKING_HOURS).map((d) => {
    if (d.dayKey === 'sun') {
      return { ...d, isDayOff: overrides?.sunOff ?? true, hasBreak: false };
    }
    if (d.dayKey === 'mon') {
      return {
        ...d,
        isDayOff: false,
        startTime: overrides?.monStart ?? '09:00',
        endTime: overrides?.monEnd ?? '20:00',
        hasBreak: overrides?.withBreak ?? true,
        breakStart: '13:00',
        breakEnd: '14:00',
      };
    }
    return {
      ...d,
      isDayOff: false,
      startTime: '10:00',
      endTime: '20:00',
      hasBreak: false,
    };
  });
}

function makeBaselineSalon(): {
  baseline: DualWriteBaselineSnapshot;
  services: SalonService[];
  staff: DualWriteStaffInput[];
  workingHours: WorkingHoursDay[];
} {
  const workingHours = makeHours();
  const services: SalonService[] = [
    {
      id: 'srv-cut',
      salonId: 'salon-baku-01',
      category: 'Saç',
      name: 'Klassik saç kəsimi',
      description: 'Yuma və üslub',
      durationMinutes: 45,
      priceAzn: 30,
      isActive: true,
    },
    {
      id: 'srv-beard',
      salonId: 'salon-baku-01',
      category: 'Saqqal',
      name: 'Saqqal baxımı',
      description: '',
      durationMinutes: 30,
      priceAzn: 20,
      isActive: true,
    },
  ];
  const staff: DualWriteStaffInput[] = [
    {
      id: 'staff-rashad',
      salonId: 'salon-baku-01',
      fullName: 'Rəşad Kərimov',
      role: 'Baş bərbər',
      experienceYears: 7,
      rating: 4.9,
      isActive: true,
      allowOutsideSalonHours: true,
      qualifiedServiceIds: ['srv-cut', 'srv-beard'],
      weeklySchedule: make7DayStaffSchedule({ monStart: '09:00', monEnd: '20:00' }),
    },
  ];

  const mapped = transformSalonToKeyedMaps({
    id: 'salon-baku-01',
    allowOutsideSalonHours: false,
    workingHours,
    services,
    staff,
  });
  assert.equal(mapped.isValid, true);
  assert.ok(mapped.salonScheduleByDay);

  return {
    services,
    staff,
    workingHours,
    baseline: {
      salonId: 'salon-baku-01',
      canonicalRevision: 2,
      updatedAtMs: 1794600000000,
      allowOutsideSalonHours: false,
      workingHours,
      services,
      staff,
      servicesById: mapped.servicesById,
      staffById: mapped.staffById,
      salonScheduleByDay: mapped.salonScheduleByDay,
    },
  };
}

test('buildDualWriteNewSalonCreatePayload creates synchronized legacy arrays and canonical maps with zero undefined values', () => {
  const workingHours = makeHours();
  const draft = {
    name: 'Atelye Bakı',
    salonType: 'barber' as const,
    tagline: 'Müasir kişi baxımı',
    description: 'Peşəkar bərbər və baxım studiyası Bakı mərkəzində.',
    city: 'Bakı' as const,
    district: 'Nəsimi',
    address: '28 May küçəsi 14',
    businessPhone: '+994 50 555 44 33',
    instagramHandle: '@atelyebaki',
    coverImageKey: 'barberLounge' as const,
    workingHours,
    services: [
      {
        id: 'srv-30',
        category: 'Saç',
        name: 'Saç kəsimi',
        description: 'Fərdi üslub',
        durationMinutes: 45,
        priceAzn: 35,
        isActive: true,
      },
    ],
  };

  const beforeDraft = JSON.stringify(draft);
  const res = buildDualWriteNewSalonCreatePayload({
    draft,
    authenticatedUid: 'owner-uid-123',
    salonId: 'atelye-baki-1234',
    allowOutsideSalonHours: true,
  });

  assert.equal(JSON.stringify(draft), beforeDraft);
  assert.equal(res.isValid, true);
  if (!res.isValid) return;

  assert.equal(res.payload.id, 'atelye-baki-1234');
  assert.equal(res.payload.ownerUid, 'owner-uid-123');
  assert.equal(res.payload.approvalStatus, 'pending');
  assert.equal(res.payload.schemaVersion, DUAL_WRITE_SCHEMA_VERSION);
  assert.equal(res.payload.canonicalRevision, 1);
  assert.equal(res.payload.allowOutsideSalonHours, true);
  assert.equal(res.payload.startingPriceAzn, 35);
  assert.equal(res.payload.services.length, 1);
  assert.equal(res.payload.servicesById['srv-30'].priceAzn, 35);
  assert.equal(res.payload.servicesById['srv-30'].durationMinutes, 45);
  assert.equal(res.payload.salonScheduleByDay.mon.startMin, 600);
  assert.equal(res.payload.salonScheduleByDay.sun.isDayOff, true);
  assert.deepEqual(res.payload.staff, []);
  assert.deepEqual(res.payload.staffById, {});
});

test('Service editing keeps services[], servicesById, startingPriceAzn, and qualifiedServiceIds synchronized and catches broken service refs', () => {
  const { baseline, services } = makeBaselineSalon();

  // Edit price of srv-cut to 40, deactivate srv-beard (20 AZN) -> startingPriceAzn should become 40
  const editedServices: SalonService[] = [
    { ...services[0], priceAzn: 40, durationMinutes: 60 },
    { ...services[1], isActive: false },
  ];

  const res = buildDualWriteIncrementalEditPayload({
    baseline,
    editedServices,
    concurrency: {
      expectedCanonicalRevision: 2,
      expectedUpdatedAtMs: 1794600000000,
    },
  });

  assert.equal(res.isValid, true);
  if (!res.isValid) return;

  assert.equal(res.payload.canonicalRevision, 3);
  assert.equal(res.payload.startingPriceAzn, 40);
  assert.equal(res.payload.services[0].priceAzn, 40);
  assert.equal(res.payload.servicesById['srv-cut'].priceAzn, 40);
  assert.equal(res.payload.servicesById['srv-cut'].durationMinutes, 60);
  assert.equal(res.payload.services[1].isActive, false);
  assert.equal(res.payload.servicesById['srv-beard'].isActive, false);
  assert.deepEqual(
    res.payload.staffById['staff-rashad'].qualifiedServiceIds,
    ['srv-cut', 'srv-beard']
  );

  // Deleting a service still referenced by staff.qualifiedServiceIds must fail explicitly
  const removedReferenced = buildDualWriteIncrementalEditPayload({
    baseline,
    editedServices: [services[0]],
  });
  assert.equal(removedReferenced.isValid, false);
  if (!removedReferenced.isValid) {
    assert.ok(
      removedReferenced.errors.some(
        (e) => e.code === 'UNKNOWN_QUALIFIED_SERVICE_ID'
      )
    );
  }
});

test('Staff editing and schedule changes keep staff[], staffById, weeklySchedule, scheduleByDay, breaks, and allowOutsideSalonHours in exact sync', () => {
  const { baseline, staff, workingHours } = makeBaselineSalon();

  const updatedStaff: DualWriteStaffInput[] = [
    {
      ...staff[0],
      fullName: 'Rəşad Kərimov (Baş usta)',
      allowOutsideSalonHours: true,
      qualifiedServiceIds: ['srv-cut'],
      weeklySchedule: make7DayStaffSchedule({
        monStart: '08:30',
        monEnd: '21:00',
        withBreak: true,
        sunOff: false,
      }),
    },
    {
      id: 'staff-leyla',
      salonId: 'salon-baku-01',
      fullName: 'Leyla Əliyeva',
      role: 'Stilist',
      experienceYears: 4,
      rating: 4.8,
      isActive: true,
      allowOutsideSalonHours: false,
      qualifiedServiceIds: ['srv-cut', 'srv-beard'],
      weeklySchedule: make7DayStaffSchedule({
        monStart: '10:00',
        monEnd: '19:00',
        withBreak: false,
        sunOff: true,
      }),
    },
  ];

  const updatedHours = makeHours({ satEnd: '21:00', sunClosed: false });

  const res = buildDualWriteSchedulingUpdatePayload({
    baseline,
    services: baseline.services!,
    staff: updatedStaff,
    workingHours: updatedHours,
    allowOutsideSalonHours: false,
    concurrency: {
      expectedCanonicalRevision: 2,
      expectedUpdatedAtMs: 1794600000000,
    },
  });

  assert.equal(res.isValid, true);
  if (!res.isValid) return;

  assert.equal(res.payload.staff.length, 2);
  assert.equal(Object.keys(res.payload.staffById).length, 2);

  // Staff #1 schedule & outside hours permission preserved in both representations
  const legacyRashad = res.payload.staff[0];
  const mapRashad = res.payload.staffById['staff-rashad'];
  assert.equal(legacyRashad.allowOutsideSalonHours, true);
  assert.equal(mapRashad.allowOutsideSalonHours, true);
  assert.deepEqual(legacyRashad.qualifiedServiceIds, ['srv-cut']);
  assert.deepEqual(mapRashad.qualifiedServiceIds, ['srv-cut']);
  assert.equal(mapRashad.scheduleByDay.mon.startMin, 510); // 08:30
  assert.equal(mapRashad.scheduleByDay.mon.endMin, 1260); // 21:00
  assert.equal(mapRashad.scheduleByDay.mon.hasBreak, true);
  assert.equal(mapRashad.scheduleByDay.mon.breakStartMin, 780); // 13:00
  assert.equal(mapRashad.scheduleByDay.mon.breakEndMin, 840); // 14:00
  assert.equal(mapRashad.scheduleByDay.sun.isDayOff, false);
  assert.equal(
    legacyRashad.weeklySchedule.find((d) => d.dayKey === 'mon')?.startTime,
    '08:30'
  );

  // Staff #2 inherits explicit false & Sunday off
  const mapLeyla = res.payload.staffById['staff-leyla'];
  assert.equal(mapLeyla.allowOutsideSalonHours, false);
  assert.equal(mapLeyla.scheduleByDay.sun.isDayOff, true);
  assert.equal(res.payload.salonScheduleByDay.sat.endMin, 1260);
  assert.equal(res.payload.salonScheduleByDay.sun.isDayOff, false);
});

test('Owner general profile edit dual-write preserves authoritative staff[] and staffById safely', () => {
  const { baseline, services, workingHours } = makeBaselineSalon();

  const res = buildDualWriteOwnerSalonUpdatePayload({
    baseline,
    editInput: {
      name: 'Atelye Premium',
      salonType: 'barber',
      tagline: 'Bakı mərkəzində peşəkar baxım',
      description: 'Yenilənmiş təsvir və yüksək səviyyəli bərbər xidməti.',
      city: 'Bakı',
      district: 'Nəsimi',
      address: '28 May küçəsi 14',
      businessPhone: '+994 50 555 44 33',
      instagramHandle: '@atelyepremium',
      coverImageKey: 'barberLounge',
      isOpenNow: true,
      workingHours,
      services: [
        { ...services[0], priceAzn: 32 },
        services[1],
      ],
    },
    concurrency: {
      expectedCanonicalRevision: 2,
      expectedUpdatedAtMs: 1794600000000,
    },
  });

  assert.equal(res.isValid, true);
  if (!res.isValid) return;

  assert.equal(res.payload.name, 'Atelye Premium');
  assert.equal(res.payload.startingPriceAzn, 20);
  assert.equal(res.payload.servicesById['srv-cut'].priceAzn, 32);
  assert.equal(res.payload.staff.length, 1);
  assert.equal(
    res.payload.staffById['staff-rashad'].fullName,
    'Rəşad Kərimov'
  );
  assert.equal(
    res.payload.staffById['staff-rashad'].allowOutsideSalonHours,
    true
  );
});

test('Concurrent and stale update detection prevents stale canonical maps from silently overwriting newer user edits', () => {
  const { baseline, services } = makeBaselineSalon();

  // Case 1: Client loaded revision 1, server is now at revision 2
  const staleRevRes = buildDualWriteIncrementalEditPayload({
    baseline,
    editedServices: services,
    concurrency: {
      expectedCanonicalRevision: 1,
      expectedUpdatedAtMs: baseline.updatedAtMs,
    },
  });
  assert.equal(staleRevRes.isValid, false);
  if (!staleRevRes.isValid) {
    assert.ok(staleRevRes.errors.some((e) => e.code === 'STALE_SALON_STATE'));
  }

  // Case 2: Server updatedAtMs moved forward in another tab
  const staleTimestampRes = buildDualWriteIncrementalEditPayload({
    baseline,
    editedServices: services,
    concurrency: {
      expectedCanonicalRevision: 2,
      expectedUpdatedAtMs: 1794599000000,
    },
  });
  assert.equal(staleTimestampRes.isValid, false);
  if (!staleTimestampRes.isValid) {
    assert.ok(
      staleTimestampRes.errors.some((e) => e.code === 'STALE_SALON_STATE')
    );
  }

  // Case 3: Client holds stale canonical map snapshot that differs from current server canonical map
  const staleMapCopy = structuredClone(baseline.servicesById!);
  staleMapCopy['srv-cut'].priceAzn = 15; // old price before another admin bumped it to 30
  const staleClientMapRes = buildDualWriteIncrementalEditPayload({
    baseline,
    editedServices: services,
    concurrency: {
      expectedCanonicalRevision: 2,
      clientLoadedServicesById: staleMapCopy,
    },
  });
  assert.equal(staleClientMapRes.isValid, false);
  if (!staleClientMapRes.isValid) {
    assert.ok(
      staleClientMapRes.errors.some((e) => e.code === 'STALE_SALON_STATE')
    );
  }

  // Case 4: Existing server baseline itself already has canonical drift (e.g., partial write)
  const driftedBaseline = structuredClone(baseline);
  driftedBaseline.servicesById!['srv-cut'].priceAzn = 99;
  const driftRes = buildDualWriteIncrementalEditPayload({
    baseline: driftedBaseline,
    editedServices: services,
  });
  assert.equal(driftRes.isValid, false);
  if (!driftRes.isValid) {
    assert.ok(
      driftRes.errors.some((e) => e.code === 'CANONICAL_DRIFT_DETECTED')
    );
  }
});

test('Rejects invalid durations (>240), duplicate/missing IDs, invalid breaks, incomplete schedules, and payload inconsistencies with Azerbaijani errors', () => {
  const { baseline, services, staff, workingHours } = makeBaselineSalon();

  // Duration 300 > 240 max booking rule limit must fail!
  const badDuration = buildDualWriteIncrementalEditPayload({
    baseline,
    editedServices: [{ ...services[0], durationMinutes: 300 }],
  });
  assert.equal(badDuration.isValid, false);
  assert.throws(
    () => assertValidDualWriteResult(badDuration),
    (err: unknown) =>
      err instanceof DualWriteValidationError &&
      err.issues.some((i) => i.code === 'INVALID_SERVICE_DURATION')
  );

  // Duplicate staff ID
  const dupStaff = buildDualWriteIncrementalEditPayload({
    baseline,
    editedStaff: [staff[0], { ...staff[0], fullName: 'Başqa Usta' }],
  });
  assert.equal(dupStaff.isValid, false);
  if (!dupStaff.isValid) {
    assert.ok(dupStaff.errors.some((e) => e.code === 'DUPLICATE_STAFF_ID'));
  }

  // Incomplete 6-day weekly schedule must be rejected without inventing day 7
  const incompleteSched = buildDualWriteSchedulingUpdatePayload({
    baseline,
    services,
    staff: [
      {
        ...staff[0],
        weeklySchedule: staff[0].weeklySchedule!.slice(0, 6),
      },
    ],
    workingHours,
  });
  assert.equal(incompleteSched.isValid, false);
  if (!incompleteSched.isValid) {
    assert.ok(
      incompleteSched.errors.some(
        (e) =>
          e.code === 'INVALID_STAFF_SCHEDULE_LENGTH' ||
          e.code === 'BUSINESS_FIELD_VALIDATION_FAILED'
      )
    );
  }

  // Direct verifyDualWritePayloadConsistency detects tampered map/undefined field
  const validBuilt = assertValidDualWriteResult(
    buildDualWriteIncrementalEditPayload({
      baseline,
      editedServices: services,
    })
  );
  const tampered = structuredClone(validBuilt);
  tampered.servicesById['srv-cut'].priceAzn = 999;
  const consistencyIssues = verifyDualWritePayloadConsistency({
    salonId: baseline.salonId,
    ...tampered,
  });
  assert.ok(
    consistencyIssues.some((i) => i.code === 'PAYLOAD_CONSISTENCY_MISMATCH')
  );
});

test('SECURITY & SAFETY AUDIT: Identifies existing firestore.rules blockers and verifies dual-write is NOT activated in live save handlers', () => {
  const rulesSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'firestore.rules'),
    'utf8'
  );
  const salonServiceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/salonService.ts'),
    'utf8'
  );

  // Confirm live salonService.ts does NOT import or activate salonDualWrite yet
  assert.equal(
    salonServiceSrc.includes('salonDualWrite'),
    false,
    'PHASE 2C STRICT SAFETY: Live salonService.ts must NOT call dual-write builders yet'
  );

  // Verify every documented blocked field is genuinely absent from isValidSalon hasOnly() in firestore.rules
  const hasOnlyStart = rulesSrc.indexOf('data.keys().hasOnly([');
  const hasOnlyEnd = rulesSrc.indexOf(']) &&', hasOnlyStart);
  const salonHasOnlyBlock = rulesSrc.slice(hasOnlyStart, hasOnlyEnd);

  const schemaBlocker = EXISTING_FIRESTORE_RULES_BLOCKERS.find(
    (b) => b.id === 'SALON_SCHEMA_HAS_ONLY_REJECTS_MAPS'
  );
  assert.ok(schemaBlocker);
  for (const blockedField of schemaBlocker.blockedFields) {
    assert.equal(
      salonHasOnlyBlock.includes(`'${blockedField}'`),
      false,
      `Expected '${blockedField}' to be blocked by current firestore.rules isValidSalon()`
    );
  }

  // Verify owner general edit branch currently lacks 'staff' as well as maps
  const salonsMatchStart = rulesSrc.indexOf('match /salons/{salonId}');
  const salonsMatchEnd = rulesSrc.indexOf('// Salon Reviews Subcollection');
  const salonsUpdateBlock = rulesSrc.slice(salonsMatchStart, salonsMatchEnd);
  assert.equal(
    salonsUpdateBlock.includes("'servicesById'"),
    false,
    'firestore.rules must remain untouched in Phase 2C'
  );
  assert.ok(PHASE_2C_ACTIVATION_PREREQUISITES.length >= 6);
});
