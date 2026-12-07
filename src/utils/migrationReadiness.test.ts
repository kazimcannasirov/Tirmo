import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_WORKING_HOURS } from './salonRegistration';
import { createDefaultStaffWeeklySchedule } from './salonScheduling';
import {
  canRunAdminMigrationReadinessCheck,
  inspectSalonsMigrationReadiness,
  mapReadinessCheckErrorAz,
  type RawSalonInspectionInput,
} from './migrationReadiness';

function makeClean7DaySchedule() {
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

test('inspectSalonsMigrationReadiness inspects salons cleanly without mutating original input objects', () => {
  const rawSalons: RawSalonInspectionInput[] = [
    {
      id: 'salon-ready',
      name: 'Baku Atelier',
      workingHours: DEFAULT_WORKING_HOURS,
      services: [
        {
          id: 'srv-30',
          salonId: 'salon-ready',
          category: 'Saç',
          name: 'Saç kəsimi',
          description: 'Klassik kəsim',
          durationMinutes: 30,
          priceAzn: 25,
          isActive: true,
        },
      ],
      staff: [
        {
          id: 'staff-1',
          salonId: 'salon-ready',
          fullName: 'Elvin Quliyev',
          role: 'Bərbər',
          experienceYears: 5,
          rating: 4.9,
          isActive: true,
          qualifiedServiceIds: ['srv-30'],
          weeklySchedule: makeClean7DaySchedule(),
        },
      ],
    },
    {
      id: 'salon-needs-fix',
      name: 'Broken Studio',
      workingHours: [
        { dayLabel: 'Hər gün', hours: 'Razılaşma ilə', isClosed: false },
      ],
      services: [
        {
          id: 'srv-dup',
          salonId: 'salon-needs-fix',
          category: 'Spa',
          name: 'Uzun prosedur',
          description: '',
          durationMinutes: 300, // >240
          priceAzn: 0, // invalid price <1
          isActive: true,
        },
        {
          id: 'srv-dup',
          salonId: 'salon-needs-fix',
          category: 'Spa',
          name: 'İkinci xidmət',
          description: '',
          durationMinutes: 60,
          priceAzn: 40,
          isActive: true,
        },
      ],
      staff: [
        {
          id: 'staff-missing-schedule',
          salonId: 'salon-needs-fix',
          fullName: 'Aysel Həsənova',
          role: 'Stilist',
          experienceYears: 4,
          rating: 5,
          isActive: true,
          qualifiedServiceIds: ['srv-missing-id'],
          // weeklySchedule intentionally missing
        },
      ],
    },
  ];

  const snapshotBefore = JSON.stringify(rawSalons);
  const report = inspectSalonsMigrationReadiness(
    rawSalons,
    new Date('2026-11-13T10:00:00.000Z')
  );

  // Input must remain 100% untouched (zero silent repair or mutation)
  assert.equal(JSON.stringify(rawSalons), snapshotBefore);

  assert.equal(report.inspectedCount, 2);
  assert.equal(report.readyCount, 1);
  assert.equal(report.manualReviewCount, 1);
  assert.equal(report.failedInspectionCount, 0);
  assert.deepEqual(report.readySalonIds, ['salon-ready']);
  assert.equal(report.affectedSalons.length, 1);

  const affected = report.affectedSalons[0];
  assert.equal(affected.salonId, 'salon-needs-fix');
  assert.equal(affected.salonName, 'Broken Studio');
  assert.equal(affected.status, 'manual_review');
  assert.equal(affected.requiresManualReview, true);

  // Verify all key problem categories are detected and reported
  assert.ok(affected.issueCodes.includes('AMBIGUOUS_SALON_WORKING_HOURS'));
  assert.ok(affected.issueCodes.includes('INVALID_SERVICE_DURATION'));
  assert.ok(affected.issueCodes.includes('INVALID_SERVICE_PRICE'));
  assert.ok(affected.issueCodes.includes('DUPLICATE_SERVICE_ID'));
  assert.ok(affected.issueCodes.includes('MISSING_STAFF_SCHEDULE'));
  assert.ok(affected.issueCodes.includes('UNKNOWN_QUALIFIED_SERVICE_ID'));

  assert.equal(report.affectedSalonsByCategory.missing_staff_schedule, 1);
  assert.equal(report.affectedSalonsByCategory.invalid_working_hours, 1);
  assert.equal(report.affectedSalonsByCategory.duplicate_ids, 1);
  assert.equal(report.affectedSalonsByCategory.invalid_duration, 1);
  assert.equal(report.affectedSalonsByCategory.invalid_pricing, 1);
  assert.equal(report.affectedSalonsByCategory.qualification_issue, 1);
});

test('inspectSalonsMigrationReadiness detects duplicate staff IDs, invalid staff breaks, and never invents missing fields', () => {
  const brokenSalons: RawSalonInspectionInput[] = [
    {
      id: 'salon-staff-issues',
      name: '', // missing name should render safe label without mutating input
      workingHours: DEFAULT_WORKING_HOURS,
      services: [
        {
          id: 'srv-1',
          salonId: 'salon-staff-issues',
          category: 'Saqqal',
          name: 'Saqqal düzəlişi',
          description: '',
          durationMinutes: 45,
          priceAzn: 20,
          isActive: true,
        },
      ],
      staff: [
        {
          id: 'staff-a',
          salonId: 'salon-staff-issues',
          fullName: 'Murad Vəliyev',
          role: 'Bərbər',
          isActive: true,
          weeklySchedule: makeClean7DaySchedule().map((d) =>
            d.dayKey === 'mon'
              ? { ...d, hasBreak: true, breakStart: '18:30', breakEnd: '19:30' }
              : d
          ),
        },
        {
          id: 'staff-a',
          salonId: 'salon-staff-issues',
          fullName: 'Təkrarlanan Usta',
          role: 'Bərbər',
          isActive: true,
          weeklySchedule: makeClean7DaySchedule(),
        },
      ],
    },
  ];

  const report = inspectSalonsMigrationReadiness(brokenSalons);
  assert.equal(report.inspectedCount, 1);
  assert.equal(report.readyCount, 0);
  assert.equal(report.manualReviewCount, 1);

  const item = report.affectedSalons[0];
  assert.equal(item.salonName, 'Adsız salon');
  assert.ok(item.issueCodes.includes('BREAK_OUTSIDE_SHIFT'));
  assert.ok(item.issueCodes.includes('DUPLICATE_STAFF_ID'));
  assert.ok(
    item.issues.every((iss) => iss.explanationAz.trim().length > 10)
  );
});

test('inspectSalonsMigrationReadiness handles empty salon array cleanly', () => {
  const report = inspectSalonsMigrationReadiness([]);
  assert.equal(report.inspectedCount, 0);
  assert.equal(report.readyCount, 0);
  assert.equal(report.manualReviewCount, 0);
  assert.equal(report.failedInspectionCount, 0);
  assert.deepEqual(report.affectedSalons, []);
  assert.deepEqual(report.readySalonIds, []);
});

test('canRunAdminMigrationReadinessCheck strictly allows verified active admins only', () => {
  assert.equal(
    canRunAdminMigrationReadinessCheck({
      authReady: true,
      isAuthenticated: true,
      adminCheckLoading: false,
      isAdmin: true,
    }),
    true
  );
  assert.equal(
    canRunAdminMigrationReadinessCheck({
      authReady: true,
      isAuthenticated: false,
      adminCheckLoading: false,
      isAdmin: true,
    }),
    false
  );
  assert.equal(
    canRunAdminMigrationReadinessCheck({
      authReady: true,
      isAuthenticated: true,
      adminCheckLoading: false,
      isAdmin: false,
    }),
    false
  );
  assert.equal(
    canRunAdminMigrationReadinessCheck({
      authReady: true,
      isAuthenticated: true,
      adminCheckLoading: true,
      isAdmin: true,
    }),
    false
  );
});

test('mapReadinessCheckErrorAz clearly maps Firebase permission errors without leaking private details', () => {
  const permDenied = mapReadinessCheckErrorAz({
    code: 'permission-denied',
    message: 'Missing or insufficient permissions.',
  });
  assert.equal(permDenied.code, 'PERMISSION_DENIED');
  assert.ok(permDenied.message.includes('admins/{uid}'));
  assert.ok(!permDenied.message.includes('@'));

  const offlineErr = mapReadinessCheckErrorAz(
    new Error('Failed to get document because the client is offline.')
  );
  assert.equal(offlineErr.code, 'NETWORK_ERROR');
});

test('inspectSalonsMigrationReadiness treats staff working earlier/later than salon public hours as ready, not broken', () => {
  const salonHours = DEFAULT_WORKING_HOURS.map((d) =>
    d.dayLabel === 'Bazar'
      ? { ...d, hours: '10:00 – 18:00', isClosed: true }
      : { ...d, hours: '10:00 – 20:00', isClosed: false }
  );

  const earlyStaffSchedule = makeClean7DaySchedule().map((d) =>
    d.dayKey === 'sun'
      ? { ...d, isDayOff: true }
      : {
          ...d,
          isDayOff: false,
          startTime: '09:00', // earlier than salon 10:00
          endTime: '20:00',
          hasBreak: true,
          breakStart: '13:00',
          breakEnd: '14:00',
        }
  );

  const lateStaffSchedule = makeClean7DaySchedule().map((d) =>
    d.dayKey === 'mon'
      ? { ...d, isDayOff: true, hasBreak: false }
      : {
          ...d,
          isDayOff: false,
          startTime: '11:00',
          endTime: '21:30', // later than salon 20:00 and open on Sunday
          hasBreak: false,
        }
  );

  const report = inspectSalonsMigrationReadiness([
    {
      id: 'salon-flexible-shifts',
      name: 'Flexible Hours Salon',
      allowOutsideSalonHours: false,
      workingHours: salonHours,
      services: [
        {
          id: 'srv-45',
          salonId: 'salon-flexible-shifts',
          category: 'Saç',
          name: 'Saç kəsimi',
          description: '',
          durationMinutes: 45,
          priceAzn: 30,
          isActive: true,
        },
      ],
      staff: [
        {
          id: 'staff-early',
          salonId: 'salon-flexible-shifts',
          fullName: 'Rəşad Kərimli',
          role: 'Baş bərbər',
          isActive: true,
          allowOutsideSalonHours: true,
          weeklySchedule: earlyStaffSchedule,
        },
        {
          id: 'staff-late',
          salonId: 'salon-flexible-shifts',
          fullName: 'Nigar Məmmədova',
          role: 'Stilist',
          isActive: true,
          allowOutsideSalonHours: false,
          weeklySchedule: lateStaffSchedule,
        },
      ],
    },
  ]);

  assert.equal(report.inspectedCount, 1);
  assert.equal(report.readyCount, 1);
  assert.equal(report.manualReviewCount, 0);
  assert.deepEqual(report.readySalonIds, ['salon-flexible-shifts']);
  assert.equal(report.affectedSalons.length, 0);
});

