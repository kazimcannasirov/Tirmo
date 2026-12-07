import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_WORKING_HOURS } from './salonRegistration';
import { createDefaultStaffWeeklySchedule } from './salonScheduling';
import { transformSalonToKeyedMaps } from './salonMapTransform';
import {
  BACKUP_SCHEMA_VERSION,
  BOOKINGS_BACKUP_SCHEMA_VERSION,
  NON_ATOMIC_BACKUP_NOTICE_AZ,
  buildBackupFileName,
  buildBookingsBackupFileName,
  mapBookingsBackupErrorAz,
  prepareBackupAndMigrationPreview,
  prepareBookingsAndSlotLocksBackup,
  serializeFirestoreRecord,
  serializeFirestoreValue,
  verifyBookingsAndSlotLocksBackupIntegrity,
  verifyMigrationDataPreservation,
  type RawFirestoreSalonDocument,
} from './migrationBackup';

function makeValid7DaySchedule(overrides?: {
  monStart?: string;
  monEnd?: string;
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
        hasBreak: true,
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

test('serializeFirestoreValue safely serializes Timestamps, GeoPoints, DocumentReferences, Bytes, Dates, Sets, Maps, BigInts, and circular refs', () => {
  const createdTs = {
    seconds: 1794560000,
    nanoseconds: 250000000,
    toDate: () => new Date(1794560000 * 1000 + 250),
  };
  const legacyTs = { _seconds: 1794561000, _nanoseconds: 0 };
  const geo = {
    latitude: 40.4093,
    longitude: 49.8671,
    isEqual: () => false,
  };
  const ref = {
    id: 'owner-1',
    path: 'users/owner-1',
    firestore: {},
  };
  const bytesObj = {
    toBase64: () => 'AQID',
    toUint8Array: () => new Uint8Array([1, 2, 3]),
  };
  const rawUint8 = new Uint8Array([65, 66, 67]);

  const circular: Record<string, unknown> = { label: 'loop' };
  circular.self = circular;

  const serialized = serializeFirestoreRecord({
    createdAt: createdTs,
    legacyAt: legacyTs,
    jsDate: new Date('2026-11-13T10:00:00.000Z'),
    location: geo,
    ownerRef: ref,
    tokenBytes: bytesObj,
    rawBytes: rawUint8,
    tagsSet: new Set(['barber', 'baku']),
    metaMap: new Map<string, unknown>([['tier', 1]]),
    big: BigInt('9007199254740995'),
    badNum: Number.NaN,
    circular,
  });

  // Must produce valid JSON cleanly
  const roundTrip = JSON.parse(JSON.stringify(serialized));

  assert.deepEqual(roundTrip.createdAt, {
    __firestoreType: 'Timestamp',
    seconds: 1794560000,
    nanoseconds: 250000000,
    iso: new Date(1794560000 * 1000 + 250).toISOString(),
  });
  assert.equal(roundTrip.legacyAt.__firestoreType, 'Timestamp');
  assert.equal(roundTrip.legacyAt.seconds, 1794561000);
  assert.deepEqual(roundTrip.jsDate, {
    __firestoreType: 'Date',
    iso: '2026-11-13T10:00:00.000Z',
    ms: Date.parse('2026-11-13T10:00:00.000Z'),
  });
  assert.deepEqual(roundTrip.location, {
    __firestoreType: 'GeoPoint',
    latitude: 40.4093,
    longitude: 49.8671,
  });
  assert.deepEqual(roundTrip.ownerRef, {
    __firestoreType: 'DocumentReference',
    id: 'owner-1',
    path: 'users/owner-1',
  });
  assert.deepEqual(roundTrip.tokenBytes, {
    __firestoreType: 'Bytes',
    base64: 'AQID',
  });
  assert.deepEqual(roundTrip.rawBytes, {
    __firestoreType: 'Bytes',
    base64: 'QUJD',
  });
  assert.deepEqual(roundTrip.tagsSet, {
    __firestoreType: 'Set',
    values: ['barber', 'baku'],
  });
  assert.deepEqual(roundTrip.metaMap, {
    __firestoreType: 'Map',
    entries: [['tier', 1]],
  });
  assert.deepEqual(roundTrip.big, {
    __firestoreType: 'BigInt',
    value: '9007199254740995',
  });
  assert.deepEqual(roundTrip.badNum, {
    __firestoreType: 'NonFiniteNumber',
    value: 'NaN',
  });
  assert.deepEqual(roundTrip.circular.self, {
    __firestoreType: 'CircularReference',
  });
  assert.equal(serializeFirestoreValue(undefined), null);
});

test('prepareBackupAndMigrationPreview preserves original IDs, fields, schedules, qualifications, and outside-salon-hours permissions without mutating input', () => {
  const publicHours10to20 = DEFAULT_WORKING_HOURS.map((d) =>
    d.dayLabel === 'Bazar'
      ? { ...d, hours: '10:00 – 18:00', isClosed: true }
      : { ...d, hours: '10:00 – 20:00', isClosed: false }
  );

  const rawDocs: RawFirestoreSalonDocument[] = [
    {
      id: 'test-barber-eg6p',
      rawData: {
        id: 'test-barber-eg6p',
        name: 'Test Barber',
        approvalStatus: 'approved',
        allowOutsideSalonHours: false,
        workingHours: publicHours10to20,
        createdAt: {
          seconds: 1794500000,
          nanoseconds: 0,
          toDate: () => new Date(1794500000 * 1000),
        },
        services: [
          {
            id: 'srv-cut',
            salonId: 'test-barber-eg6p',
            category: 'Saç',
            name: 'Klassik saç kəsimi',
            description: 'Yuma və üslub',
            durationMinutes: 45,
            priceAzn: 30,
            isActive: true,
          },
          {
            id: 'srv-beard',
            salonId: 'test-barber-eg6p',
            category: 'Saqqal',
            name: 'Saqqal baxımı',
            description: '',
            durationMinutes: 30,
            priceAzn: 20,
            isActive: false,
          },
        ],
        staff: [
          {
            id: 'staff-early-barber',
            salonId: 'test-barber-eg6p',
            fullName: 'Rəşad Kərimov',
            role: 'Baş bərbər',
            experienceYears: 8,
            rating: 4.9,
            isActive: true,
            allowOutsideSalonHours: true,
            qualifiedServiceIds: ['srv-cut', 'srv-beard'],
            weeklySchedule: makeValid7DaySchedule({
              monStart: '09:00',
              monEnd: '20:00',
            }),
          },
        ],
      },
    },
  ];

  const beforeSnapshot = JSON.stringify(rawDocs);
  const prepared = prepareBackupAndMigrationPreview(rawDocs, {
    databaseId: 'ai-studio-salonbook-8d8e4fef-e69e-4b4b-af28-ef8650a9b76c',
    exportedAt: new Date('2026-11-13T10:55:00.000Z'),
  });

  // Zero mutation of input docs
  assert.equal(JSON.stringify(rawDocs), beforeSnapshot);

  // Backup metadata & lossless JSON checks
  assert.equal(prepared.bundle.schemaVersion, BACKUP_SCHEMA_VERSION);
  assert.equal(
    prepared.bundle.databaseId,
    'ai-studio-salonbook-8d8e4fef-e69e-4b4b-af28-ef8650a9b76c'
  );
  assert.equal(prepared.bundle.documentCount, 1);
  assert.equal(prepared.bundle.integritySummary.readySalonsCount, 1);
  assert.equal(prepared.bundle.integritySummary.attentionRequiredCount, 0);
  assert.equal(prepared.bundle.integritySummary.preservationErrorsCount, 0);
  assert.equal(
    prepared.suggestedFileName,
    'tirmo-salons-backup-2026-11-13_10-55-00Z.json'
  );

  const parsedJson = JSON.parse(prepared.jsonString);
  assert.equal(parsedJson.documents[0].id, 'test-barber-eg6p');
  assert.equal(parsedJson.documents[0].path, 'salons/test-barber-eg6p');
  assert.equal(parsedJson.documents[0].data.createdAt.__firestoreType, 'Timestamp');
  assert.equal(parsedJson.documents[0].data.services[0].id, 'srv-cut');
  assert.equal(parsedJson.documents[0].data.services[0].priceAzn, 30);
  assert.equal(parsedJson.documents[0].data.staff[0].allowOutsideSalonHours, true);

  // Read-only side-by-side preview checks
  assert.equal(prepared.previews.length, 1);
  const preview = prepared.previews[0];
  assert.equal(preview.status, 'ready');
  assert.equal(preview.preservation.allPreserved, true);
  assert.equal(preview.preservation.servicesPreserved, true);
  assert.equal(preview.preservation.staffPreserved, true);
  assert.equal(preview.preservation.pricesPreserved, true);
  assert.equal(preview.preservation.durationsPreserved, true);
  assert.equal(preview.preservation.schedulesPreserved, true);
  assert.equal(preview.preservation.qualificationsPreserved, true);
  assert.equal(preview.preservation.outsideHoursPermissionsPreserved, true);

  // Proposed keyed map retains exact IDs, values, qualifications, outside-hours flag, and numeric schedule minutes
  assert.equal(preview.proposed.servicesById['srv-cut'].priceAzn, 30);
  assert.equal(preview.proposed.servicesById['srv-beard'].isActive, false);
  const staffMap = preview.proposed.staffById['staff-early-barber'];
  assert.equal(staffMap.allowOutsideSalonHours, true);
  assert.deepEqual(staffMap.qualifiedServiceIds, ['srv-cut', 'srv-beard']);
  assert.equal(staffMap.scheduleByDay.mon.startMin, 540);
  assert.equal(staffMap.scheduleByDay.mon.endMin, 1200);
  assert.equal(staffMap.scheduleByDay.mon.breakStartMin, 780);
  assert.equal(staffMap.scheduleByDay.mon.breakEndMin, 840);
  assert.equal(staffMap.scheduleByDay.sun.isDayOff, true);
});

test('verifyMigrationDataPreservation detects lost IDs, altered prices/durations, lost qualifications, altered schedules, and lost outside-hours permissions', () => {
  const rawDoc: RawFirestoreSalonDocument = {
    id: 'salon-check',
    rawData: {
      id: 'salon-check',
      name: 'Integrity Test Salon',
      workingHours: DEFAULT_WORKING_HOURS,
      services: [
        {
          id: 'srv-1',
          salonId: 'salon-check',
          category: 'Saç',
          name: 'Saç kəsimi',
          description: '',
          durationMinutes: 45,
          priceAzn: 35,
          isActive: true,
        },
      ],
      staff: [
        {
          id: 'staff-1',
          salonId: 'salon-check',
          fullName: 'Elvin Məmmədov',
          role: 'Bərbər',
          isActive: true,
          allowOutsideSalonHours: true,
          qualifiedServiceIds: ['srv-1'],
          weeklySchedule: makeValid7DaySchedule(),
        },
      ],
    },
  };

  const baselineTransform = transformSalonToKeyedMaps({
    id: 'salon-check',
    workingHours: rawDoc.rawData.workingHours,
    services: rawDoc.rawData.services,
    staff: rawDoc.rawData.staff,
  });

  // Tamper with transformed maps to confirm verifyMigrationDataPreservation catches every single data-loss vector
  const tampered = structuredClone(baselineTransform);
  tampered.servicesById['srv-1'].priceAzn = 99;
  tampered.servicesById['srv-1'].durationMinutes = 60;
  tampered.staffById['staff-1'].allowOutsideSalonHours = false;
  tampered.staffById['staff-1'].qualifiedServiceIds = [];
  tampered.staffById['staff-1'].scheduleByDay.mon.startMin = 600; // changed 09:00 -> 10:00

  const audit = verifyMigrationDataPreservation(rawDoc, tampered);
  assert.equal(audit.allPreserved, false);
  assert.equal(audit.pricesPreserved, false);
  assert.equal(audit.durationsPreserved, false);
  assert.equal(audit.outsideHoursPermissionsPreserved, false);
  assert.equal(audit.qualificationsPreserved, false);
  assert.equal(audit.schedulesPreserved, false);
  assert.ok(audit.issues.some((i) => i.code === 'MODIFIED_SERVICE_PRICE'));
  assert.ok(audit.issues.some((i) => i.code === 'MODIFIED_SERVICE_DURATION'));
  assert.ok(
    audit.issues.some((i) => i.code === 'LOST_OUTSIDE_HOURS_PERMISSION')
  );
  assert.ok(
    audit.issues.some((i) => i.code === 'LOST_OR_CHANGED_QUALIFICATIONS')
  );
  assert.ok(audit.issues.some((i) => i.code === 'LOST_OR_CHANGED_SCHEDULE'));

  // Missing service/staff ID inside raw input must also flag LOST_SERVICE_ID / LOST_STAFF_ID
  const brokenRaw: RawFirestoreSalonDocument = {
    id: 'salon-broken-ids',
    rawData: {
      id: 'salon-broken-ids',
      name: 'Broken IDs Salon',
      workingHours: DEFAULT_WORKING_HOURS,
      services: [
        {
          id: '',
          name: 'Adsız ID',
          durationMinutes: 30,
          priceAzn: 20,
        },
      ],
      staff: [
        {
          id: 'staff-bad',
          fullName: 'Usta',
          role: 'Bərbər',
          weeklySchedule: [],
        },
      ],
    },
  };
  const brokenPrepared = prepareBackupAndMigrationPreview([brokenRaw], {
    databaseId: 'test-db',
  });
  assert.equal(brokenPrepared.previews[0].status, 'attention_required');
  assert.equal(brokenPrepared.previews[0].preservation.allPreserved, false);
  assert.ok(
    brokenPrepared.previews[0].preservation.issues.some(
      (i) => i.code === 'LOST_SERVICE_ID'
    )
  );
  assert.ok(
    brokenPrepared.previews[0].preservation.issues.some(
      (i) => i.code === 'MISSING_PROPOSED_SCHEDULE'
    )
  );
});

test('SAFETY AUDIT: Phase 2B backup & preview code contains zero Firestore writes, zero external uploads, and zero PII console logging', () => {
  const adminServiceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/adminService.ts'),
    'utf8'
  );
  const backupPanelSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/MigrationBackupAndPreviewPanel.tsx'),
    'utf8'
  );
  const backupUtilSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/utils/migrationBackup.ts'),
    'utf8'
  );

  // Extract fetchFullRawSalonsForBackupAndPreview body cleanly
  const fnStart = adminServiceSrc.indexOf(
    'export async function fetchFullRawSalonsForBackupAndPreview'
  );
  const fnEnd = adminServiceSrc.indexOf(
    'export function subscribeToAllSalonsForAdmin'
  );
  const fetchFnBody = adminServiceSrc.slice(fnStart, fnEnd);

  for (const forbiddenWrite of [
    'setDoc',
    'updateDoc',
    'deleteDoc',
    'addDoc',
    'writeBatch',
    'runTransaction',
    'console.log',
    'console.error',
    'fetch(',
    'XMLHttpRequest',
    'sendBeacon',
  ]) {
    assert.equal(
      fetchFnBody.includes(forbiddenWrite),
      false,
      `adminService fetchFullRawSalonsForBackupAndPreview must not call ${forbiddenWrite}`
    );
    assert.equal(
      backupPanelSrc.includes(forbiddenWrite),
      false,
      `MigrationBackupAndPreviewPanel must not call ${forbiddenWrite}`
    );
    assert.equal(
      backupUtilSrc.includes(forbiddenWrite),
      false,
      `migrationBackup.ts must not call ${forbiddenWrite}`
    );
  }

  assert.match(buildBackupFileName(new Date('2026-11-13T00:00:00Z')), /^tirmo-salons-backup-2026-11-13_00-00-00Z\.json$/);
});

test('prepareBookingsAndSlotLocksBackup preserves document IDs, Timestamps, statuses, appointment times, customer/salon/staff IDs, and lock references without mutation', () => {
  const createdTs = {
    seconds: 1794600000,
    nanoseconds: 123000000,
    toDate: () => new Date(1794600000 * 1000 + 123),
  };
  const updatedTs = {
    seconds: 1794600500,
    nanoseconds: 0,
    toDate: () => new Date(1794600500 * 1000),
  };

  const bookings: RawFirestoreSalonDocument[] = [
    {
      id: 'bk-001',
      rawData: {
        id: 'bk-001',
        salonId: 'test-barber-eg6p',
        salonName: 'Test Barber',
        salonOwnerId: 'owner-uid-1',
        customerUid: 'cust-uid-secret-1',
        customerName: 'Aysel Həsənova',
        customerPhone: '+994501112233',
        staffId: 'staff-rashad',
        staffName: 'Rəşad Kərimov',
        serviceIds: ['srv-cut'],
        serviceNames: ['Saç kəsimi'],
        totalDurationMinutes: 45,
        totalPriceAzn: 30,
        appointmentDate: '2026-11-20',
        appointmentTime: '10:30',
        endTime: '11:15',
        startMinutes: 630,
        endMinutes: 675,
        startBucket: 21,
        endBucket: 23,
        note: 'Gizli müştəri qeydi',
        status: 'confirmed',
        createdAt: createdTs,
        updatedAt: updatedTs,
      },
    },
  ];

  const slotLocks: RawFirestoreSalonDocument[] = [
    {
      id: 'test-barber-eg6p__staff-rashad__2026-11-20__b21',
      rawData: {
        id: 'test-barber-eg6p__staff-rashad__2026-11-20__b21',
        bookingId: 'bk-001',
        salonId: 'test-barber-eg6p',
        salonOwnerId: 'owner-uid-1',
        staffId: 'staff-rashad',
        dateIso: '2026-11-20',
        bucketIndex: 21,
        startMinutes: 630,
        endMinutes: 675,
        createdAt: createdTs,
      },
    },
    {
      id: 'test-barber-eg6p__staff-rashad__2026-11-20__b22',
      rawData: {
        id: 'test-barber-eg6p__staff-rashad__2026-11-20__b22',
        bookingId: 'bk-001',
        salonId: 'test-barber-eg6p',
        salonOwnerId: 'owner-uid-1',
        staffId: 'staff-rashad',
        dateIso: '2026-11-20',
        bucketIndex: 22,
        startMinutes: 630,
        endMinutes: 675,
        createdAt: createdTs,
      },
    },
  ];

  const beforeBookings = JSON.stringify(bookings);
  const beforeLocks = JSON.stringify(slotLocks);

  const prepared = prepareBookingsAndSlotLocksBackup(
    { bookings, slotLocks },
    {
      databaseId: 'ai-studio-salonbook-8d8e4fef-e69e-4b4b-af28-ef8650a9b76c',
      exportedAt: new Date('2026-11-13T11:30:00.000Z'),
    }
  );

  assert.equal(JSON.stringify(bookings), beforeBookings);
  assert.equal(JSON.stringify(slotLocks), beforeLocks);

  assert.equal(prepared.bundle.schemaVersion, BOOKINGS_BACKUP_SCHEMA_VERSION);
  assert.equal(prepared.bundle.isAtomicSnapshot, false);
  assert.ok(
    prepared.bundle.snapshotConsistencyNotice.includes(NON_ATOMIC_BACKUP_NOTICE_AZ)
  );
  assert.equal(
    prepared.suggestedFileName,
    'tirmo-bookings-slotlocks-backup-2026-11-13_11-30-00Z.json'
  );
  assert.equal(
    buildBookingsBackupFileName(new Date('2026-11-13T11:30:00.000Z')),
    prepared.suggestedFileName
  );

  assert.equal(prepared.bundle.collections.bookings.documentCount, 1);
  assert.equal(prepared.bundle.collections.slotLocks.documentCount, 2);
  assert.equal(prepared.integrity.isValid, true);
  assert.equal(prepared.integrity.validBookingsCount, 1);
  assert.equal(prepared.integrity.validSlotLocksCount, 2);
  assert.equal(prepared.integrity.unmatchedLockReferencesCount, 0);

  const parsed = JSON.parse(prepared.jsonString);
  const exportedBooking = parsed.collections.bookings.documents[0];
  assert.equal(exportedBooking.id, 'bk-001');
  assert.equal(exportedBooking.path, 'bookings/bk-001');
  assert.equal(exportedBooking.data.customerUid, 'cust-uid-secret-1');
  assert.equal(exportedBooking.data.salonId, 'test-barber-eg6p');
  assert.equal(exportedBooking.data.staffId, 'staff-rashad');
  assert.equal(exportedBooking.data.appointmentDate, '2026-11-20');
  assert.equal(exportedBooking.data.appointmentTime, '10:30');
  assert.equal(exportedBooking.data.endTime, '11:15');
  assert.equal(exportedBooking.data.status, 'confirmed');
  assert.equal(exportedBooking.data.createdAt.__firestoreType, 'Timestamp');
  assert.equal(exportedBooking.data.createdAt.seconds, 1794600000);
  assert.equal(exportedBooking.data.updatedAt.__firestoreType, 'Timestamp');

  const exportedLock = parsed.collections.slotLocks.documents[0];
  assert.equal(
    exportedLock.id,
    'test-barber-eg6p__staff-rashad__2026-11-20__b21'
  );
  assert.equal(exportedLock.data.bookingId, 'bk-001');
  assert.equal(exportedLock.data.bucketIndex, 21);
  assert.equal(exportedLock.data.createdAt.__firestoreType, 'Timestamp');
});

test('verifyBookingsAndSlotLocksBackupIntegrity detects ID mismatches, missing required fields, missing timestamps, and orphan lock refs without exposing customer PII', () => {
  const rawBookings: RawFirestoreSalonDocument[] = [
    {
      id: 'bk-bad',
      rawData: {
        id: 'bk-wrong-inner-id',
        salonId: 'salon-1',
        salonOwnerId: 'owner-1',
        customerUid: '',
        customerName: 'Secret Name Should Not Leak',
        customerPhone: '+994509998877',
        note: 'Private medical note',
        staffId: 'staff-1',
        serviceIds: [],
        totalDurationMinutes: null,
        totalPriceAzn: 25,
        appointmentDate: '2026-11-21',
        appointmentTime: '',
        status: 'hijacked_status',
        createdAt: null,
        updatedAt: null,
      },
    },
  ];
  const rawLocks: RawFirestoreSalonDocument[] = [
    {
      id: 'lock-bad',
      rawData: {
        id: 'lock-bad',
        bookingId: 'bk-missing-ref',
        salonId: 'salon-1',
        salonOwnerId: 'owner-1',
        staffId: 'staff-1',
        dateIso: '2026-11-21',
        bucketIndex: 20,
        startMinutes: 600,
        endMinutes: 630,
        createdAt: { seconds: 1794600000, nanoseconds: 0 },
      },
    },
  ];

  const serializedBookings = [
    {
      id: 'bk-tampered-doc-id',
      path: 'bookings/bk-tampered-doc-id',
      data: serializeFirestoreRecord(rawBookings[0].rawData),
    },
  ];
  const serializedLocks = [
    {
      id: 'lock-bad',
      path: 'slotLocks/lock-bad',
      data: serializeFirestoreRecord(rawLocks[0].rawData),
    },
  ];

  const integrity = verifyBookingsAndSlotLocksBackupIntegrity(
    rawBookings,
    serializedBookings,
    rawLocks,
    serializedLocks
  );

  assert.equal(integrity.isValid, false);
  assert.equal(integrity.validBookingsCount, 0);
  assert.equal(integrity.unmatchedLockReferencesCount, 1);
  assert.ok(integrity.errors.some((e) => e.code === 'MISSING_DOCUMENT_ID'));
  assert.ok(integrity.errors.some((e) => e.code === 'DOCUMENT_ID_FIELD_MISMATCH'));
  assert.ok(integrity.errors.some((e) => e.code === 'MISSING_REQUIRED_BOOKING_FIELD'));
  assert.ok(integrity.errors.some((e) => e.code === 'INVALID_BOOKING_STATUS'));
  assert.ok(integrity.errors.some((e) => e.code === 'MISSING_TIMESTAMP_FIELD'));
  assert.ok(integrity.warnings.some((w) => w.code === 'ORPHAN_LOCK_BOOKING_REF'));

  // Zero customer PII may appear in any error or warning message/path
  const serializedIssues = JSON.stringify([
    ...integrity.errors,
    ...integrity.warnings,
  ]);
  assert.equal(serializedIssues.includes('Secret Name Should Not Leak'), false);
  assert.equal(serializedIssues.includes('+994509998877'), false);
  assert.equal(serializedIssues.includes('Private medical note'), false);
});

test('mapBookingsBackupErrorAz preserves partial-read abort error and maps permission/network errors cleanly', () => {
  const partialErr = Object.assign(
    new Error('slotLocks kolleksiyası tam oxunmadığı üçün natamam ehtiyat nüsxə yaradılmadı.'),
    { code: 'PARTIAL_READ_ABORTED' }
  );
  assert.equal(mapBookingsBackupErrorAz(partialErr).code, 'PARTIAL_READ_ABORTED');
  assert.match(mapBookingsBackupErrorAz(partialErr).message, /natamam/i);

  assert.equal(
    mapBookingsBackupErrorAz({ code: 'permission-denied' }).code,
    'PERMISSION_DENIED'
  );
  assert.equal(
    mapBookingsBackupErrorAz({ code: 'unavailable' }).code,
    'NETWORK_ERROR'
  );
  assert.equal(
    mapBookingsBackupErrorAz({ code: 'AUTH_REQUIRED' }).code,
    'AUTH_REQUIRED'
  );
});

test('SAFETY AUDIT: Bookings & slotLocks backup is strictly read-only, aborts partial reads, uses getDocsFromServer, and never renders customer PII in UI', () => {
  const adminServiceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/adminService.ts'),
    'utf8'
  );
  const backupPanelSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/MigrationBackupAndPreviewPanel.tsx'),
    'utf8'
  );

  const fnStart = adminServiceSrc.indexOf(
    'export async function fetchBookingsAndSlotLocksForBackup'
  );
  const fnEnd = adminServiceSrc.indexOf(
    'export function subscribeToAllSalonsForAdmin'
  );
  const fetchFnBody = adminServiceSrc.slice(fnStart, fnEnd);

  assert.ok(
    fetchFnBody.includes('getDocsFromServer'),
    'fetchBookingsAndSlotLocksForBackup must read authoritatively from server'
  );
  assert.ok(
    fetchFnBody.includes("collection(db, 'bookings')") &&
      fetchFnBody.includes("collection(db, 'slotLocks')"),
    'fetchBookingsAndSlotLocksForBackup must read both bookings and slotLocks'
  );
  assert.ok(
    fetchFnBody.includes('BookingsBackupFetchError'),
    'fetchBookingsAndSlotLocksForBackup must abort with BookingsBackupFetchError if either read fails'
  );

  for (const forbiddenWrite of [
    'setDoc',
    'updateDoc',
    'deleteDoc',
    'addDoc',
    'writeBatch',
    'runTransaction',
    'console.log',
    'console.error',
    'fetch(',
    'XMLHttpRequest',
    'sendBeacon',
  ]) {
    assert.equal(
      fetchFnBody.includes(forbiddenWrite),
      false,
      `fetchBookingsAndSlotLocksForBackup must not call ${forbiddenWrite}`
    );
  }

  // UI component must never display customer personal info fields
  for (const forbiddenPiiField of [
    'customerName',
    'customerPhone',
    'customerUid',
    '.note',
    'collections.bookings.documents',
  ]) {
    assert.equal(
      backupPanelSrc.includes(forbiddenPiiField),
      false,
      `MigrationBackupAndPreviewPanel must never render or reference PII field ${forbiddenPiiField}`
    );
  }

  assert.ok(
    backupPanelSrc.includes('tx(') && Object.values(JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/locales/az.json'), 'utf8')).admin).includes('Randevuların ehtiyat nüsxəsini hazırla'),
    'Admin backup panel must include the required Azerbaijani button label'
  );
});

