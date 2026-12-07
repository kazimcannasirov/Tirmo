/**
 * PHASE 3B.3: Isolated Canonical v3 Firestore Security Rules Test Suite
 *
 * Isolation guarantee:
 * - Strictly targets `firestore.canonical.v3.test.rules` and `firebase.canonical.v3.json`.
 * - Strictly uses isolated `demo-salonbook-canonical-v3` project ID (127.0.0.1:8086).
 * - Never modifies production `firestore.rules` or `firebase.json` or live Firebase.
 *
 * Coverage:
 * - Section A: Preserved core protections, role/PII isolation, canonical owner salon CRUD,
 *   30/45/60/120/240-min AND worst-case 10-service 240-min (8-lock) atomic booking & cancellation.
 * - Section B: All 6 booking vulnerabilities blocked without budget errors (forged price,
 *   forged duration, inactive staff, nonexistent staff, nonexistent/inactive/duplicate/spoofed
 *   services, outside shift / break overlap / day off).
 * - Section C: Qualifications, allowOutsideSalonHours, decimal AZN precision, extra fields,
 *   stale cached prices, monotonic canonicalRevision & array/map count parity.
 * - Section D: Explicit Phase 3B.3 split-architecture anti-bypass proofs (blocks preexisting /
 *   reused locks, skipped Bucket 0, skipped middle/end buckets, forged bucketIndex/lockId,
 *   out-of-range extra locks, and lock-only creates).
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import type { SalonService, WorkingHoursDay } from '../src/types/salon';
import { transformSalonToKeyedMaps } from '../src/utils/salonMapTransform';
import {
  DUAL_WRITE_SCHEMA_VERSION,
  buildDualWriteNewSalonCreatePayload,
  buildDualWriteSchedulingUpdatePayload,
  type DualWriteBaselineSnapshot,
  type DualWriteStaffInput,
} from '../src/utils/salonDualWrite';

const DEMO_PROJECT_ID = 'demo-salonbook-canonical-v3';
const DEFAULT_EMULATOR_HOST = '127.0.0.1';
const DEFAULT_EMULATOR_PORT = 8086;

const UID_ADMIN = 'admin-v3-active-01';
const UID_INACTIVE_ADMIN = 'admin-v3-inactive-02';
const UID_OWNER_A = 'owner-v3-a-01';
const UID_OWNER_B = 'owner-v3-b-02';
const UID_CUSTOMER_1 = 'customer-v3-1-01';
const UID_CUSTOMER_2 = 'customer-v3-2-02';

const SALON_APPROVED_ID = 'salon-approved-v3-1';
const SALON_PENDING_ID = 'salon-pending-v3-1';

const STAFF_EARLY_ID = 'staff-v3-early-outside-ok';
const STAFF_RESTRICTED_ID = 'staff-v3-restricted-inside-only';
const STAFF_INACTIVE_ID = 'staff-v3-inactive-1';

const SRV_60_ID = 'srv-v3-60min-50azn';
const SRV_45_ID = 'srv-v3-45min-35azn';
const SRV_30_ID = 'srv-v3-30min-25azn';
const SRV_120_ID = 'srv-v3-120min-95azn';
const SRV_DECIMAL_ID = 'srv-v3-30min-decimal';
const SRV_INACTIVE_ID = 'srv-v3-inactive-1';

const MICRO_SERVICE_IDS = Array.from({ length: 10 }, (_, i) => `srv-v3-pack-${i + 1}`);

const WED_DATE = '2026-11-25';
const THU_DATE = '2026-11-26';
const FRI_DATE = '2026-11-27';
const SAT_DATE = '2026-11-28';
const SUN_DATE = '2026-11-29';
const MON_DATE = '2026-11-30';
const TUE_DATE = '2026-12-01';

function getEmulatorHostAndPort(): { host: string; port: number } {
  const envVal = process.env.FIRESTORE_EMULATOR_HOST;
  if (envVal && envVal.includes(':')) {
    const [host, portStr] = envVal.split(':');
    const parsedPort = Number(portStr);
    if (host && Number.isInteger(parsedPort) && parsedPort > 0) {
      return { host, port: parsedPort };
    }
  }
  return { host: DEFAULT_EMULATOR_HOST, port: DEFAULT_EMULATOR_PORT };
}

async function assertFirestoreEmulatorReachable(
  host: string,
  port: number
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const req = http.get(
      { host, port, path: '/', timeout: 2000 },
      (res: http.IncomingMessage) => {
        res.resume();
        resolve();
      }
    );
    req.on('timeout', () => {
      req.destroy(
        new Error(
          `Canonical v3 Firestore Emulator did not respond on http://${host}:${port} within 2000ms. Run via: npm run test:rules:v3`
        )
      );
    });
    req.on('error', (err: Error) => {
      reject(
        new Error(
          `Cannot reach Canonical v3 Firestore Emulator at http://${host}:${port} (${err.message || err.name}). Run via: npm run test:rules:v3`
        )
      );
    });
  });
}

function serverTs() {
  return firebase.firestore.FieldValue.serverTimestamp();
}

async function assertDeniedWithoutBudgetError(
  promise: Promise<unknown>,
  label: string
): Promise<void> {
  let capturedMessage = '';
  const inspected = promise.catch((err: unknown) => {
    capturedMessage = err instanceof Error ? err.message : String(err);
    throw err;
  });
  await assertFails(inspected);
  assert.equal(
    /1000 expressions|maximum of 1000|too many|resource exhaustion/i.test(
      capturedMessage
    ),
    false,
    `${label} failed due to rules budget exhaustion instead of intended rule logic: ${capturedMessage}`
  );
}

function makeSalonWorkingHours(): WorkingHoursDay[] {
  return [
    { dayLabel: 'Bazar ertəsi', hours: '10:00 – 20:00', isClosed: false },
    { dayLabel: 'Çərşənbə axşamı', hours: '10:00 – 20:00', isClosed: false },
    { dayLabel: 'Çərşənbə', hours: '10:00 – 20:00', isClosed: false },
    { dayLabel: 'Cümə axşamı', hours: '10:00 – 20:00', isClosed: false },
    { dayLabel: 'Cümə', hours: '10:00 – 20:00', isClosed: false },
    { dayLabel: 'Şənbə', hours: '10:00 – 20:00', isClosed: false },
    { dayLabel: 'Bazar', hours: 'İstirahət günü', isClosed: true },
  ];
}

function makeStaffSchedule(startTime: string, endTime: string) {
  const days = [
    { dayKey: 'mon', dayLabel: 'Bazar ertəsi' },
    { dayKey: 'tue', dayLabel: 'Çərşənbə axşamı' },
    { dayKey: 'wed', dayLabel: 'Çərşənbə' },
    { dayKey: 'thu', dayLabel: 'Cümə axşamı' },
    { dayKey: 'fri', dayLabel: 'Cümə' },
    { dayKey: 'sat', dayLabel: 'Şənbə' },
    { dayKey: 'sun', dayLabel: 'Bazar' },
  ] as const;
  return days.map((d) => ({
    dayKey: d.dayKey,
    dayLabel: d.dayLabel,
    isDayOff: d.dayKey === 'sun',
    startTime,
    endTime,
    hasBreak: d.dayKey !== 'sun',
    breakStart: '13:00',
    breakEnd: '14:00',
  }));
}

function makeCanonicalSalonFixture(overrides: {
  id: string;
  ownerUid: string;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  includeMicroServices?: boolean;
}) {
  const workingHours = makeSalonWorkingHours();
  const baseServices: SalonService[] = [
    {
      id: SRV_60_ID,
      salonId: overrides.id,
      category: 'Saç',
      name: 'Saç kəsimi və üslub',
      description: 'Tam 60 dəqiqəlik xidmət',
      durationMinutes: 60,
      priceAzn: 50,
      isActive: true,
    },
    {
      id: SRV_45_ID,
      salonId: overrides.id,
      category: 'Saç',
      name: 'Müasir fən və üslub',
      description: '45 dəqiqəlik üslub',
      durationMinutes: 45,
      priceAzn: 35,
      isActive: true,
    },
    {
      id: SRV_30_ID,
      salonId: overrides.id,
      category: 'Saqqal',
      name: 'Saqqal korreksiyası',
      description: '30 dəqiqəlik baxım',
      durationMinutes: 30,
      priceAzn: 25,
      isActive: true,
    },
    {
      id: SRV_120_ID,
      salonId: overrides.id,
      category: 'Kompleks',
      name: 'VIP baxım paketi',
      description: '2 saatlıq tam paket',
      durationMinutes: 120,
      priceAzn: 95,
      isActive: true,
    },
    {
      id: SRV_DECIMAL_ID,
      salonId: overrides.id,
      category: 'Saqqal',
      name: 'Express baxım',
      description: 'Qəpikli qiymət testi',
      durationMinutes: 30,
      priceAzn: 19.95,
      isActive: true,
    },
    {
      id: SRV_INACTIVE_ID,
      salonId: overrides.id,
      category: 'Baxım',
      name: 'Deaktiv xidmət',
      description: 'Hazırda mövcud deyil',
      durationMinutes: 30,
      priceAzn: 25,
      isActive: false,
    },
  ];

  const microServices: SalonService[] = overrides.includeMicroServices
    ? MICRO_SERVICE_IDS.map((id, idx) => ({
        id,
        salonId: overrides.id,
        category: 'Paket',
        name: `Komponent ${idx + 1}`,
        description: 'Kompleks xidmət hissəsi',
        durationMinutes: idx < 8 ? 20 : 40,
        priceAzn: 10 + idx,
        isActive: true,
      }))
    : [];

  const services = [...baseServices, ...microServices];

  const staff: DualWriteStaffInput[] = [
    {
      id: STAFF_EARLY_ID,
      salonId: overrides.id,
      fullName: 'Rəşad Kərimov',
      role: 'Baş bərbər',
      experienceYears: 8,
      rating: 4.9,
      isActive: true,
      allowOutsideSalonHours: true,
      qualifiedServiceIds: [
        SRV_60_ID,
        SRV_45_ID,
        SRV_30_ID,
        SRV_120_ID,
        SRV_DECIMAL_ID,
        ...(overrides.includeMicroServices ? MICRO_SERVICE_IDS : []),
      ],
      weeklySchedule: makeStaffSchedule('09:00', '20:00'),
    },
    {
      id: STAFF_RESTRICTED_ID,
      salonId: overrides.id,
      fullName: 'Kamran Əliyev',
      role: 'Usta',
      experienceYears: 4,
      rating: 4.7,
      isActive: true,
      allowOutsideSalonHours: false,
      qualifiedServiceIds: [SRV_60_ID],
      weeklySchedule: makeStaffSchedule('09:00', '20:00'),
    },
    {
      id: STAFF_INACTIVE_ID,
      salonId: overrides.id,
      fullName: 'Deaktiv Usta',
      role: 'Bərbər',
      experienceYears: 2,
      rating: 4.5,
      isActive: false,
      allowOutsideSalonHours: false,
      qualifiedServiceIds: [SRV_60_ID],
      weeklySchedule: makeStaffSchedule('10:00', '19:00'),
    },
  ];

  const transformed = transformSalonToKeyedMaps({
    id: overrides.id,
    allowOutsideSalonHours: false,
    workingHours,
    services,
    staff,
  });
  if (!transformed.isValid || !transformed.salonScheduleByDay) {
    throw new Error(`Fixture transform failed: ${JSON.stringify(transformed.errors)}`);
  }

  const baseline: DualWriteBaselineSnapshot = {
    salonId: overrides.id,
    canonicalRevision: 0,
    allowOutsideSalonHours: false,
    workingHours,
    services,
    staff,
    servicesById: transformed.servicesById,
    staffById: transformed.staffById,
    salonScheduleByDay: transformed.salonScheduleByDay,
  };

  const dualWriteInit = buildDualWriteSchedulingUpdatePayload({
    baseline,
    services,
    staff,
    workingHours,
    allowOutsideSalonHours: false,
  });
  if (!dualWriteInit.isValid) {
    throw new Error(`Fixture dual-write init failed: ${JSON.stringify(dualWriteInit.errors)}`);
  }

  const doc = {
    id: overrides.id,
    slug: `${overrides.id}-baku`,
    tenantId: `tenant-${overrides.id}`,
    ownerUid: overrides.ownerUid,
    approvalStatus: overrides.approvalStatus,
    salonType: 'barber',
    name: 'Atelye Bakı v3',
    category: 'barber',
    categoryLabel: 'Bərbərxana',
    tagline: 'Bakıda peşəkar bərbər xidməti',
    description: 'Müasir interyer və təcrübəli ustalar ilə peşəkar xidmət.',
    city: 'Bakı',
    district: 'Nəsimi',
    address: '28 May küçəsi 14',
    businessPhone: '+994 50 555 44 33',
    instagramHandle: '@atelyev3',
    rating: 4.9,
    reviewCount: 0,
    startingPriceAzn: dualWriteInit.payload.startingPriceAzn,
    isOpenNow: true,
    todayHours: dualWriteInit.payload.todayHours,
    isFeatured: false,
    coverImageKey: 'barberLounge',
    highlights: ['Şəffaf AZN qiymətlər'],
    allowOutsideSalonHours: dualWriteInit.payload.allowOutsideSalonHours,
    workingHours: dualWriteInit.payload.workingHours,
    services: dualWriteInit.payload.services,
    staff: dualWriteInit.payload.staff,
    servicesById: dualWriteInit.payload.servicesById,
    staffById: dualWriteInit.payload.staffById,
    salonScheduleByDay: dualWriteInit.payload.salonScheduleByDay,
    schemaVersion: DUAL_WRITE_SCHEMA_VERSION,
    canonicalRevision: 1,
    canonicalFingerprint: dualWriteInit.payload.canonicalFingerprint,
    availableDates: [],
    availableTimeSlots: [],
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };

  return {
    doc,
    services: dualWriteInit.payload.services,
    staff: dualWriteInit.payload.staff,
    workingHours: dualWriteInit.payload.workingHours,
    baseline: {
      ...baseline,
      canonicalRevision: 1,
      servicesById: dualWriteInit.payload.servicesById,
      staffById: dualWriteInit.payload.staffById,
      salonScheduleByDay: dualWriteInit.payload.salonScheduleByDay,
    } satisfies DualWriteBaselineSnapshot,
  };
}

function makeBookingWithLocks(params: {
  bookingId: string;
  salonId?: string;
  salonOwnerId?: string;
  customerUid: string;
  staffId?: string;
  staffName?: string;
  serviceIds?: string[];
  serviceNames?: string[];
  appointmentDate?: string;
  appointmentTime?: string;
  endTime?: string;
  startMinutes?: number;
  endMinutes?: number;
  totalDurationMinutes?: number;
  totalPriceAzn?: number;
  extraFields?: Record<string, unknown>;
}) {
  const salonId = params.salonId ?? SALON_APPROVED_ID;
  const salonOwnerId = params.salonOwnerId ?? UID_OWNER_A;
  const staffId = params.staffId ?? STAFF_EARLY_ID;
  const appointmentDate = params.appointmentDate ?? WED_DATE;
  const startMinutes = params.startMinutes ?? 600; // 10:00
  const totalDurationMinutes = params.totalDurationMinutes ?? 60;
  const endMinutes = params.endMinutes ?? startMinutes + totalDurationMinutes;
  const startBucket = Math.floor(startMinutes / 30);
  const endBucket = Math.floor((endMinutes - 1) / 30);

  const booking: Record<string, unknown> = {
    id: params.bookingId,
    salonId,
    salonName: 'Atelye Bakı v3',
    salonOwnerId,
    customerUid: params.customerUid,
    customerName: 'Aysel Həsənova',
    customerPhone: '+994501112233',
    staffId,
    staffName: params.staffName ?? 'Rəşad Kərimov',
    serviceIds: params.serviceIds ?? [SRV_60_ID],
    serviceNames: params.serviceNames ?? ['Saç kəsimi və üslub'],
    appointmentDate,
    appointmentTime: params.appointmentTime ?? '10:00',
    endTime: params.endTime ?? '11:00',
    startMinutes,
    endMinutes,
    startBucket,
    endBucket,
    totalDurationMinutes,
    totalPriceAzn: params.totalPriceAzn ?? 50,
    note: '',
    status: 'pending',
    createdAt: serverTs(),
    updatedAt: serverTs(),
    ...(params.extraFields ?? {}),
  };

  const locks: Array<{ lockId: string; data: Record<string, unknown> }> = [];
  for (let b = startBucket; b <= endBucket; b++) {
    const lockId = `${salonId}__${staffId}__${appointmentDate}__b${b}`;
    locks.push({
      lockId,
      data: {
        id: lockId,
        bookingId: params.bookingId,
        salonId,
        salonOwnerId,
        staffId,
        dateIso: appointmentDate,
        bucketIndex: b,
        startMinutes,
        endMinutes,
        createdAt: serverTs(),
      },
    });
  }

  return { booking, locks };
}

let testEnv: RulesTestEnvironment;
let approvedFixture: ReturnType<typeof makeCanonicalSalonFixture>;

describe('PHASE 3B.3: Isolated Canonical v3 Security & Split-Lock Regression Suite', () => {
  before(async () => {
    assert.ok(DEMO_PROJECT_ID.startsWith('demo-'));
    const liveCfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(liveCfgPath)) {
      const liveCfg = JSON.parse(fs.readFileSync(liveCfgPath, 'utf8')) as {
        projectId?: string;
      };
      assert.notEqual(DEMO_PROJECT_ID, liveCfg.projectId);
    }

    const { host, port } = getEmulatorHostAndPort();
    await assertFirestoreEmulatorReachable(host, port);

    const rules = fs.readFileSync(
      path.resolve(process.cwd(), 'firestore.canonical.v3.test.rules'),
      'utf8'
    );
    testEnv = await initializeTestEnvironment({
      projectId: DEMO_PROJECT_ID,
      firestore: { rules, host, port },
    });
  });

  after(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    approvedFixture = makeCanonicalSalonFixture({
      id: SALON_APPROVED_ID,
      ownerUid: UID_OWNER_A,
      approvalStatus: 'approved',
      includeMicroServices: true,
    });
    const pendingFixture = makeCanonicalSalonFixture({
      id: SALON_PENDING_ID,
      ownerUid: UID_OWNER_A,
      approvalStatus: 'pending',
    });

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.collection('admins').doc(UID_ADMIN).set({ active: true });
      await db.collection('admins').doc(UID_INACTIVE_ADMIN).set({ active: false });
      await db.collection('salons').doc(SALON_APPROVED_ID).set(approvedFixture.doc);
      await db.collection('salons').doc(SALON_PENDING_ID).set(pendingFixture.doc);
    });
  });

  function authedDb(uid: string, emailVerified = true) {
    return testEnv
      .authenticatedContext(uid, {
        email: `${uid}@example.test`,
        email_verified: emailVerified,
      })
      .firestore();
  }

  describe('Section A: Preserved Core Protections & Worst-Case Scale Regressions', () => {
    it('preserves directory isolation, admin privilege escalation defense, and owner canonical salon create', async () => {
      const anonDb = testEnv.unauthenticatedContext().firestore();
      const customerDb = authedDb(UID_CUSTOMER_1);
      const ownerADb = authedDb(UID_OWNER_A);
      const ownerBDb = authedDb(UID_OWNER_B);
      const adminDb = authedDb(UID_ADMIN);

      await assertSucceeds(anonDb.collection('salons').doc(SALON_APPROVED_ID).get());
      await assertDeniedWithoutBudgetError(
        anonDb.collection('salons').doc(SALON_PENDING_ID).get(),
        'anon reading pending salon'
      );
      await assertSucceeds(ownerADb.collection('salons').doc(SALON_PENDING_ID).get());

      await assertDeniedWithoutBudgetError(
        customerDb.collection('admins').doc(UID_CUSTOMER_1).set({ active: true }),
        'customer self-grant admin'
      );
      await assertSucceeds(
        adminDb.collection('salons').doc(SALON_PENDING_ID).update({
          approvalStatus: 'approved',
          updatedAt: serverTs(),
        })
      );

      const newCreate = buildDualWriteNewSalonCreatePayload({
        salonId: 'salon-owner-b-v3',
        authenticatedUid: UID_OWNER_B,
        allowOutsideSalonHours: false,
        draft: {
          name: 'Baku Studio v3',
          salonType: 'barber',
          tagline: 'Kanonik v3 salon testi',
          description: 'Bakıda peşəkar kişi bərbəri və baxım xidmətləri.',
          city: 'Bakı',
          district: 'Səbail',
          address: 'Nizami küçəsi 20',
          businessPhone: '+994 50 777 88 99',
          instagramHandle: '@bakustudiov3',
          coverImageKey: 'barberLounge',
          workingHours: makeSalonWorkingHours(),
          services: [
            {
              id: 'srv-b-v3-1',
              category: 'Saç',
              name: 'Kəsim',
              description: 'Klassik',
              durationMinutes: 30,
              priceAzn: 25,
              isActive: true,
            },
          ],
        },
      });
      if (!newCreate.isValid) {
        throw new Error(`newCreate failed: ${JSON.stringify(newCreate.errors)}`);
      }

      await assertSucceeds(
        ownerBDb.collection('salons').doc('salon-owner-b-v3').set({
          ...newCreate.payload,
          createdAt: serverTs(),
          updatedAt: serverTs(),
        })
      );
    });

    it('preserves booking PII isolation, slotLock pairing, and rejects malformed intervals without budget errors', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const c2Db = authedDb(UID_CUSTOMER_2, true);

      const { booking, locks } = makeBookingWithLocks({
        bookingId: 'bk-v3-valid-1',
        customerUid: UID_CUSTOMER_1,
      });

      await assertDeniedWithoutBudgetError(
        c1Db.collection('bookings').doc('bk-v3-lockless').set({
          ...booking,
          id: 'bk-v3-lockless',
        }),
        'lockless booking create'
      );

      const validBatch = c1Db.batch();
      validBatch.set(c1Db.collection('bookings').doc('bk-v3-valid-1'), booking);
      for (const l of locks) {
        validBatch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertSucceeds(validBatch.commit());

      await assertDeniedWithoutBudgetError(
        c2Db.collection('bookings').doc('bk-v3-valid-1').get(),
        'cross-customer booking get'
      );
      await assertDeniedWithoutBudgetError(
        c1Db.collection('slotLocks').doc(locks[0].lockId).delete(),
        'lock-only delete without cancelling booking'
      );

      const badTime = makeBookingWithLocks({
        bookingId: 'bk-v3-bad-time',
        customerUid: UID_CUSTOMER_2,
        appointmentTime: '10:00',
        endTime: '12:00',
        startMinutes: 660,
        endMinutes: 720,
      });
      const badTimeBatch = c2Db.batch();
      badTimeBatch.set(c2Db.collection('bookings').doc('bk-v3-bad-time'), badTime.booking);
      for (const l of badTime.locks) {
        badTimeBatch.set(c2Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertDeniedWithoutBudgetError(
        badTimeBatch.commit(),
        'appointmentTime vs startMinutes mismatch'
      );

      const cancelBatch = c1Db.batch();
      cancelBatch.update(c1Db.collection('bookings').doc('bk-v3-valid-1'), {
        status: 'cancelled',
        updatedAt: serverTs(),
      });
      for (const l of locks) {
        cancelBatch.delete(c1Db.collection('slotLocks').doc(l.lockId));
      }
      await assertSucceeds(cancelBatch.commit());
    });

    it('stays within budgets across 30/45/60/120/240-min AND worst-case 10-service 240-min (8-lock) booking & cancellation', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const c2Db = authedDb(UID_CUSTOMER_2, true);

      const bk30 = makeBookingWithLocks({
        bookingId: 'bk-v3-30',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: THU_DATE,
        serviceIds: [SRV_30_ID],
        serviceNames: ['Saqqal korreksiyası'],
        appointmentTime: '10:00',
        endTime: '10:30',
        startMinutes: 600,
        endMinutes: 630,
        totalDurationMinutes: 30,
        totalPriceAzn: 25,
      });
      const b30 = c1Db.batch();
      b30.set(c1Db.collection('bookings').doc('bk-v3-30'), bk30.booking);
      bk30.locks.forEach((l) => b30.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(b30.commit());

      const bk45 = makeBookingWithLocks({
        bookingId: 'bk-v3-45',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: THU_DATE,
        serviceIds: [SRV_45_ID],
        serviceNames: ['Müasir fən və üslub'],
        appointmentTime: '10:30',
        endTime: '11:15',
        startMinutes: 630,
        endMinutes: 675,
        totalDurationMinutes: 45,
        totalPriceAzn: 35,
      });
      const b45 = c1Db.batch();
      b45.set(c1Db.collection('bookings').doc('bk-v3-45'), bk45.booking);
      bk45.locks.forEach((l) => b45.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(b45.commit());

      const bk120 = makeBookingWithLocks({
        bookingId: 'bk-v3-120',
        customerUid: UID_CUSTOMER_2,
        appointmentDate: THU_DATE,
        serviceIds: [SRV_120_ID],
        serviceNames: ['VIP baxım paketi'],
        appointmentTime: '14:00',
        endTime: '16:00',
        startMinutes: 840,
        endMinutes: 960,
        totalDurationMinutes: 120,
        totalPriceAzn: 95,
      });
      const b120 = c2Db.batch();
      b120.set(c2Db.collection('bookings').doc('bk-v3-120'), bk120.booking);
      bk120.locks.forEach((l) => b120.set(c2Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(b120.commit());

      const microNames = MICRO_SERVICE_IDS.map((_, idx) => `Komponent ${idx + 1}`);
      const bkMax = makeBookingWithLocks({
        bookingId: 'bk-v3-max-10srv-240',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: FRI_DATE,
        serviceIds: MICRO_SERVICE_IDS,
        serviceNames: microNames,
        appointmentTime: '15:00',
        endTime: '19:00',
        startMinutes: 900,
        endMinutes: 1140,
        totalDurationMinutes: 240,
        totalPriceAzn: 145,
      });
      assert.equal(bkMax.locks.length, 8);
      const bMax = c1Db.batch();
      bMax.set(c1Db.collection('bookings').doc('bk-v3-max-10srv-240'), bkMax.booking);
      bkMax.locks.forEach((l) => bMax.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(bMax.commit());

      const cancelMax = c1Db.batch();
      cancelMax.update(c1Db.collection('bookings').doc('bk-v3-max-10srv-240'), {
        status: 'cancelled',
        updatedAt: serverTs(),
      });
      bkMax.locks.forEach((l) => cancelMax.delete(c1Db.collection('slotLocks').doc(l.lockId)));
      await assertSucceeds(cancelMax.commit());
    });
  });

  describe('Section B: All 6 Confirmed Booking Vulnerabilities — BLOCKED', () => {
    it('[BLOCKED #1] rejects forged service price including qepik/sub-qepik tampering', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      for (const forgedAzn of [1, 49.99, 50.004]) {
        const bk = makeBookingWithLocks({
          bookingId: `bk-v3-forged-price-${String(forgedAzn).replace('.', '_')}`,
          customerUid: UID_CUSTOMER_1,
          serviceIds: [SRV_60_ID],
          serviceNames: ['Saç kəsimi və üslub'],
          totalDurationMinutes: 60,
          totalPriceAzn: forgedAzn,
        });
        const batch = c1Db.batch();
        batch.set(c1Db.collection('bookings').doc(bk.booking.id as string), bk.booking);
        bk.locks.forEach((l) => batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
        await assertDeniedWithoutBudgetError(batch.commit(), `forged price ${forgedAzn}`);
      }
    });

    it('[BLOCKED #2] rejects forged service duration (30 min booked for 60 min service)', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const bk = makeBookingWithLocks({
        bookingId: 'bk-v3-forged-duration',
        customerUid: UID_CUSTOMER_1,
        serviceIds: [SRV_60_ID],
        serviceNames: ['Saç kəsimi və üslub'],
        appointmentTime: '10:00',
        endTime: '10:30',
        startMinutes: 600,
        endMinutes: 630,
        totalDurationMinutes: 30,
        totalPriceAzn: 50,
      });
      const batch = c1Db.batch();
      batch.set(c1Db.collection('bookings').doc('bk-v3-forged-duration'), bk.booking);
      bk.locks.forEach((l) => batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(batch.commit(), 'forged duration 30 vs 60');
    });

    it('[BLOCKED #3] rejects inactive or nonexistent staff', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);

      const inactiveBk = makeBookingWithLocks({
        bookingId: 'bk-v3-inactive-staff',
        customerUid: UID_CUSTOMER_1,
        staffId: STAFF_INACTIVE_ID,
        staffName: 'Deaktiv Usta',
      });
      const b1 = c1Db.batch();
      b1.set(c1Db.collection('bookings').doc('bk-v3-inactive-staff'), inactiveBk.booking);
      inactiveBk.locks.forEach((l) => b1.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(b1.commit(), 'inactive staff');

      const ghostBk = makeBookingWithLocks({
        bookingId: 'bk-v3-ghost-staff',
        customerUid: UID_CUSTOMER_1,
        staffId: 'staff-does-not-exist',
      });
      const b2 = c1Db.batch();
      b2.set(c1Db.collection('bookings').doc('bk-v3-ghost-staff'), ghostBk.booking);
      ghostBk.locks.forEach((l) => b2.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(b2.commit(), 'nonexistent staff');
    });

    it('[BLOCKED #4] rejects nonexistent, inactive, duplicate, and spoofed-name services', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);

      const cases = [
        {
          label: 'nonexistent service',
          id: 'bk-v3-ghost-srv',
          serviceIds: ['srv-does-not-exist'],
          serviceNames: ['Xəyalı xidmət'],
          totalDurationMinutes: 60,
          totalPriceAzn: 50,
        },
        {
          label: 'inactive service',
          id: 'bk-v3-inactive-srv',
          serviceIds: [SRV_INACTIVE_ID],
          serviceNames: ['Deaktiv xidmət'],
          totalDurationMinutes: 30,
          totalPriceAzn: 25,
        },
        {
          label: 'duplicate serviceId',
          id: 'bk-v3-dup-srv',
          serviceIds: [SRV_30_ID, SRV_30_ID],
          serviceNames: ['Saqqal korreksiyası', 'Saqqal korreksiyası'],
          totalDurationMinutes: 60,
          totalPriceAzn: 50,
        },
        {
          label: 'spoofed serviceName',
          id: 'bk-v3-spoof-srv-name',
          serviceIds: [SRV_30_ID],
          serviceNames: ['Saxta ad'],
          totalDurationMinutes: 30,
          totalPriceAzn: 25,
        },
      ];

      for (const c of cases) {
        const endMin = 600 + c.totalDurationMinutes;
        const endHH = String(Math.floor(endMin / 60)).padStart(2, '0');
        const endMM = String(endMin % 60).padStart(2, '0');
        const bk = makeBookingWithLocks({
          bookingId: c.id,
          customerUid: UID_CUSTOMER_1,
          serviceIds: c.serviceIds,
          serviceNames: c.serviceNames,
          appointmentTime: '10:00',
          endTime: `${endHH}:${endMM}`,
          startMinutes: 600,
          endMinutes: endMin,
          totalDurationMinutes: c.totalDurationMinutes,
          totalPriceAzn: c.totalPriceAzn,
        });
        const batch = c1Db.batch();
        batch.set(c1Db.collection('bookings').doc(c.id), bk.booking);
        bk.locks.forEach((l) => batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
        await assertDeniedWithoutBudgetError(batch.commit(), c.label);
      }
    });

    it('[BLOCKED #5] rejects outside working hours, break overlap, and staff day off', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);

      const afterHours = makeBookingWithLocks({
        bookingId: 'bk-v3-0300',
        customerUid: UID_CUSTOMER_1,
        appointmentTime: '03:00',
        endTime: '04:00',
        startMinutes: 180,
        endMinutes: 240,
      });
      const b1 = c1Db.batch();
      b1.set(c1Db.collection('bookings').doc('bk-v3-0300'), afterHours.booking);
      afterHours.locks.forEach((l) => b1.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(b1.commit(), '03:00 outside shift');

      const breakOverlap = makeBookingWithLocks({
        bookingId: 'bk-v3-break',
        customerUid: UID_CUSTOMER_1,
        appointmentTime: '12:30',
        endTime: '13:30',
        startMinutes: 750,
        endMinutes: 810,
      });
      const b2 = c1Db.batch();
      b2.set(c1Db.collection('bookings').doc('bk-v3-break'), breakOverlap.booking);
      breakOverlap.locks.forEach((l) => b2.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(b2.commit(), 'break overlap 12:30-13:30');

      const sundayDayOff = makeBookingWithLocks({
        bookingId: 'bk-v3-sun-off',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: SUN_DATE,
      });
      const b3 = c1Db.batch();
      b3.set(c1Db.collection('bookings').doc('bk-v3-sun-off'), sundayDayOff.booking);
      sundayDayOff.locks.forEach((l) => b3.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(b3.commit(), 'Sunday staff day off');
    });
  });

  describe('Section C: Qualifications, allowOutsideSalonHours, Decimal Qepik Precision & Revision Parity', () => {
    it('enforces qualifications, allowOutsideSalonHours, and decimal qepik service pricing', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const c2Db = authedDb(UID_CUSTOMER_2, true);

      // 1) Unqualified staff
      const unqualified = makeBookingWithLocks({
        bookingId: 'bk-v3-unqualified',
        customerUid: UID_CUSTOMER_1,
        staffId: STAFF_RESTRICTED_ID,
        staffName: 'Kamran Əliyev',
        serviceIds: [SRV_30_ID],
        serviceNames: ['Saqqal korreksiyası'],
        appointmentTime: '11:00',
        endTime: '11:30',
        startMinutes: 660,
        endMinutes: 690,
        totalDurationMinutes: 30,
        totalPriceAzn: 25,
      });
      const bUnq = c1Db.batch();
      bUnq.set(c1Db.collection('bookings').doc('bk-v3-unqualified'), unqualified.booking);
      unqualified.locks.forEach((l) => bUnq.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(bUnq.commit(), 'unqualified staff');

      // 2) allowOutsideSalonHours = false clamped to salon 10:00
      const restrictedEarly = makeBookingWithLocks({
        bookingId: 'bk-v3-restricted-early',
        customerUid: UID_CUSTOMER_1,
        staffId: STAFF_RESTRICTED_ID,
        staffName: 'Kamran Əliyev',
        serviceIds: [SRV_60_ID],
        serviceNames: ['Saç kəsimi və üslub'],
        appointmentTime: '09:00',
        endTime: '10:00',
        startMinutes: 540,
        endMinutes: 600,
        totalDurationMinutes: 60,
        totalPriceAzn: 50,
      });
      const bRes = c1Db.batch();
      bRes.set(c1Db.collection('bookings').doc('bk-v3-restricted-early'), restrictedEarly.booking);
      restrictedEarly.locks.forEach((l) => bRes.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(bRes.commit(), 'early shift disallowed');

      // 3) allowOutsideSalonHours = true permitted at 09:00
      const permittedEarly = makeBookingWithLocks({
        bookingId: 'bk-v3-permitted-early',
        customerUid: UID_CUSTOMER_2,
        staffId: STAFF_EARLY_ID,
        staffName: 'Rəşad Kərimov',
        serviceIds: [SRV_60_ID],
        serviceNames: ['Saç kəsimi və üslub'],
        appointmentDate: SAT_DATE,
        appointmentTime: '09:00',
        endTime: '10:00',
        startMinutes: 540,
        endMinutes: 600,
        totalDurationMinutes: 60,
        totalPriceAzn: 50,
      });
      const bEarly = c2Db.batch();
      bEarly.set(c2Db.collection('bookings').doc('bk-v3-permitted-early'), permittedEarly.booking);
      permittedEarly.locks.forEach((l) => bEarly.set(c2Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(bEarly.commit());

      // 4) Exact decimal qepik price (19.95 + 25 = 44.95 AZN, 60 min) SUCCEEDS
      const decBk = makeBookingWithLocks({
        bookingId: 'bk-v3-decimal-ok',
        customerUid: UID_CUSTOMER_1,
        staffId: STAFF_EARLY_ID,
        staffName: 'Rəşad Kərimov',
        serviceIds: [SRV_DECIMAL_ID, SRV_30_ID],
        serviceNames: ['Express baxım', 'Saqqal korreksiyası'],
        appointmentDate: MON_DATE,
        appointmentTime: '10:00',
        endTime: '11:00',
        startMinutes: 600,
        endMinutes: 660,
        totalDurationMinutes: 60,
        totalPriceAzn: 44.95,
      });
      const bDec = c1Db.batch();
      bDec.set(c1Db.collection('bookings').doc('bk-v3-decimal-ok'), decBk.booking);
      decBk.locks.forEach((l) => bDec.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(bDec.commit());
    });

    it('blocks stale prices after owner canonical update and enforces monotonic canonicalRevision', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const ownerADb = authedDb(UID_OWNER_A, true);

      const updatedServices = approvedFixture.services.map((s) =>
        s.id === SRV_30_ID ? { ...s, priceAzn: 40 } : s
      );
      const ownerUpdate = buildDualWriteSchedulingUpdatePayload({
        baseline: approvedFixture.baseline,
        services: updatedServices,
        staff: approvedFixture.staff,
        workingHours: approvedFixture.workingHours,
        allowOutsideSalonHours: false,
        concurrency: { expectedCanonicalRevision: 1 },
      });
      if (!ownerUpdate.isValid) {
        throw new Error(`ownerUpdate failed: ${JSON.stringify(ownerUpdate.errors)}`);
      }

      // Stale revision fails
      await assertDeniedWithoutBudgetError(
        ownerADb.collection('salons').doc(SALON_APPROVED_ID).update({
          ...ownerUpdate.payload,
          canonicalRevision: 1,
          updatedAt: serverTs(),
        }),
        'stale canonicalRevision == 1'
      );

      // Valid owner v2 update succeeds
      await assertSucceeds(
        ownerADb.collection('salons').doc(SALON_APPROVED_ID).update({
          ...ownerUpdate.payload,
          updatedAt: serverTs(),
        })
      );

      // Stale booking price 25 vs live 40 fails
      const staleBk = makeBookingWithLocks({
        bookingId: 'bk-v3-stale-25',
        customerUid: UID_CUSTOMER_1,
        serviceIds: [SRV_30_ID],
        serviceNames: ['Saqqal korreksiyası'],
        appointmentTime: '11:00',
        endTime: '11:30',
        startMinutes: 660,
        endMinutes: 690,
        totalDurationMinutes: 30,
        totalPriceAzn: 25,
      });
      const bStale = c1Db.batch();
      bStale.set(c1Db.collection('bookings').doc('bk-v3-stale-25'), staleBk.booking);
      staleBk.locks.forEach((l) => bStale.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(bStale.commit(), 'stale 25 vs 40 price');

      // Fresh booking price 40 succeeds
      const freshBk = makeBookingWithLocks({
        bookingId: 'bk-v3-fresh-40',
        customerUid: UID_CUSTOMER_1,
        serviceIds: [SRV_30_ID],
        serviceNames: ['Saqqal korreksiyası'],
        appointmentTime: '11:00',
        endTime: '11:30',
        startMinutes: 660,
        endMinutes: 690,
        totalDurationMinutes: 30,
        totalPriceAzn: 40,
      });
      const bFresh = c1Db.batch();
      bFresh.set(c1Db.collection('bookings').doc('bk-v3-fresh-40'), freshBk.booking);
      freshBk.locks.forEach((l) => bFresh.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(bFresh.commit());
    });
  });

  describe('Section D: Split-Architecture Anti-Lock-Bypass & Atomicity Proofs', () => {
    it('rejects preexisting/reused slotLocks, skipped Bucket 0, skipped middle/end locks, and forged lockId/bucketIndex', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const c2Db = authedDb(UID_CUSTOMER_2, true);

      // 1) Preexisting / reused Bucket 0 lock seeded earlier with older timestamp (trying to skip Bucket 0 validation!)
      const targetBookingId = 'bk-v3-reuse-attempt';
      const reuseBk = makeBookingWithLocks({
        bookingId: targetBookingId,
        customerUid: UID_CUSTOMER_1,
        serviceIds: [SRV_60_ID],
        serviceNames: ['Saç kəsimi və üslub'],
        appointmentDate: TUE_DATE,
        appointmentTime: '10:00',
        endTime: '11:00',
        startMinutes: 600,
        endMinutes: 660,
        totalDurationMinutes: 60,
        totalPriceAzn: 1, // Deliberately forged 1 AZN price trying to evade Bucket 0!
      });
      const bucket0Lock = reuseBk.locks[0];
      const bucket1Lock = reuseBk.locks[1];

      // Seed preexisting lock in Firestore at an earlier timestamp with the exact target bookingId
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await ctx
          .firestore()
          .collection('slotLocks')
          .doc(bucket0Lock.lockId)
          .set({
            ...bucket0Lock.data,
            createdAt: firebase.firestore.Timestamp.fromMillis(Date.now() - 60000),
          });
      });

      // Attempt to commit booking + ONLY Bucket 1 lock (relying on preexisting Bucket 0 lock)
      const reuseBatch = c1Db.batch();
      reuseBatch.set(c1Db.collection('bookings').doc(targetBookingId), reuseBk.booking);
      reuseBatch.set(c1Db.collection('slotLocks').doc(bucket1Lock.lockId), bucket1Lock.data);
      await assertDeniedWithoutBudgetError(
        reuseBatch.commit(),
        'reused preexisting Bucket 0 lock must fail createdAt == request.time'
      );

      // 2) Incomplete locks: omit Bucket 0 on a fresh 60-min (2-lock) slot
      const missingB0 = makeBookingWithLocks({
        bookingId: 'bk-v3-missing-b0',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: TUE_DATE,
        appointmentTime: '15:00',
        endTime: '16:00',
        startMinutes: 900,
        endMinutes: 960,
      });
      const bMiss0 = c1Db.batch();
      bMiss0.set(c1Db.collection('bookings').doc('bk-v3-missing-b0'), missingB0.booking);
      bMiss0.set(c1Db.collection('slotLocks').doc(missingB0.locks[1].lockId), missingB0.locks[1].data);
      await assertDeniedWithoutBudgetError(bMiss0.commit(), 'incomplete batch missing Bucket 0');

      // 3) Incomplete locks: Bucket 0 present, omit Bucket 1
      const missingB1 = makeBookingWithLocks({
        bookingId: 'bk-v3-missing-b1',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: TUE_DATE,
        appointmentTime: '15:00',
        endTime: '16:00',
        startMinutes: 900,
        endMinutes: 960,
      });
      const bMiss1 = c1Db.batch();
      bMiss1.set(c1Db.collection('bookings').doc('bk-v3-missing-b1'), missingB1.booking);
      bMiss1.set(c1Db.collection('slotLocks').doc(missingB1.locks[0].lockId), missingB1.locks[0].data);
      await assertDeniedWithoutBudgetError(bMiss1.commit(), 'incomplete batch missing Bucket 1');

      // 4) Incomplete locks on 8-bucket (240m) booking: omit middle bucket 4
      const missingMid = makeBookingWithLocks({
        bookingId: 'bk-v3-missing-mid',
        customerUid: UID_CUSTOMER_1,
        serviceIds: [SRV_120_ID], // Wait use valid 240m or 120m: use 120m (4 locks), skip lock index 2
        serviceNames: ['VIP baxım paketi'],
        appointmentDate: TUE_DATE,
        appointmentTime: '15:00',
        endTime: '17:00',
        startMinutes: 900,
        endMinutes: 1020,
        totalDurationMinutes: 120,
        totalPriceAzn: 95,
      });
      const bMissMid = c1Db.batch();
      bMissMid.set(c1Db.collection('bookings').doc('bk-v3-missing-mid'), missingMid.booking);
      missingMid.locks.forEach((l, idx) => {
        if (idx !== 2) {
          bMissMid.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
        }
      });
      await assertDeniedWithoutBudgetError(bMissMid.commit(), 'incomplete batch missing middle lock');

      // 5) Forged extra out-of-range lock included in valid booking batch
      const extraLockBk = makeBookingWithLocks({
        bookingId: 'bk-v3-extra-lock',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: TUE_DATE,
        appointmentTime: '11:00',
        endTime: '12:00',
        startMinutes: 660,
        endMinutes: 720,
      });
      const outOfRangeBucket = 24; // 12:00 slot (outside 11:00-12:00 buckets 22..23)
      const outOfRangeId = `${SALON_APPROVED_ID}__${STAFF_EARLY_ID}__${TUE_DATE}__b${outOfRangeBucket}`;
      const bExtraLock = c1Db.batch();
      bExtraLock.set(c1Db.collection('bookings').doc('bk-v3-extra-lock'), extraLockBk.booking);
      extraLockBk.locks.forEach((l) => bExtraLock.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      bExtraLock.set(c1Db.collection('slotLocks').doc(outOfRangeId), {
        id: outOfRangeId,
        bookingId: 'bk-v3-extra-lock',
        salonId: SALON_APPROVED_ID,
        salonOwnerId: UID_OWNER_A,
        staffId: STAFF_EARLY_ID,
        dateIso: TUE_DATE,
        bucketIndex: outOfRangeBucket,
        startMinutes: 660,
        endMinutes: 720,
        createdAt: serverTs(),
      });
      await assertDeniedWithoutBudgetError(bExtraLock.commit(), 'extra out-of-range lock');

      // 6) Lock-only create without paired booking in batch
      const orphanLockId = `${SALON_APPROVED_ID}__${STAFF_EARLY_ID}__${TUE_DATE}__b22`;
      await assertDeniedWithoutBudgetError(
        c1Db.collection('slotLocks').doc(orphanLockId).set({
          id: orphanLockId,
          bookingId: 'bk-nonexistent-orphan',
          salonId: SALON_APPROVED_ID,
          salonOwnerId: UID_OWNER_A,
          staffId: STAFF_EARLY_ID,
          dateIso: TUE_DATE,
          bucketIndex: 22,
          startMinutes: 660,
          endMinutes: 690,
          createdAt: serverTs(),
        }),
        'orphan slotLock without booking'
      );

      // 7) Double-booking race protection: valid booking occupies 11:00-12:00, second overlapping booking MUST FAIL
      const { booking: winBk, locks: winLocks } = makeBookingWithLocks({
        bookingId: 'bk-v3-race-winner',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: TUE_DATE,
        appointmentTime: '11:00',
        endTime: '12:00',
        startMinutes: 660,
        endMinutes: 720,
      });
      const bWin = c1Db.batch();
      bWin.set(c1Db.collection('bookings').doc('bk-v3-race-winner'), winBk);
      winLocks.forEach((l) => bWin.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(bWin.commit());

      const { booking: loseBk, locks: loseLocks } = makeBookingWithLocks({
        bookingId: 'bk-v3-race-loser',
        customerUid: UID_CUSTOMER_2,
        appointmentDate: TUE_DATE,
        appointmentTime: '11:30',
        endTime: '12:30',
        startMinutes: 690,
        endMinutes: 750,
      });
      const bLose = c2Db.batch();
      bLose.set(c2Db.collection('bookings').doc('bk-v3-race-loser'), loseBk);
      loseLocks.forEach((l) => bLose.set(c2Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(bLose.commit(), 'overlapping slotLock race conflict');

      // 8) Forged bucketIndex / lockId mismatch on Bucket 1
      const tamperedLock = makeBookingWithLocks({
        bookingId: 'bk-v3-forged-lock-id',
        customerUid: UID_CUSTOMER_2,
        appointmentDate: TUE_DATE,
        appointmentTime: '14:00',
        endTime: '15:00',
        startMinutes: 840,
        endMinutes: 900,
      });
      const bTamper = c2Db.batch();
      bTamper.set(c2Db.collection('bookings').doc('bk-v3-forged-lock-id'), tamperedLock.booking);
      tamperedLock.locks.forEach((l, idx) => {
        bTamper.set(
          c2Db.collection('slotLocks').doc(l.lockId),
          idx === 1 ? { ...l.data, salonOwnerId: UID_OWNER_B } : l.data
        );
      });
      await assertDeniedWithoutBudgetError(bTamper.commit(), 'tampered salonOwnerId on Bucket 1 lock');

      // 9) Forged bucketIndex mismatching canonical lockId suffix (trying to dodge Bucket 0 check)
      const forgedIdxBk = makeBookingWithLocks({
        bookingId: 'bk-v3-forged-bidx',
        customerUid: UID_CUSTOMER_2,
        appointmentDate: TUE_DATE,
        appointmentTime: '14:00',
        endTime: '15:00',
        startMinutes: 840,
        endMinutes: 900,
      });
      const bForgedIdx = c2Db.batch();
      bForgedIdx.set(c2Db.collection('bookings').doc('bk-v3-forged-bidx'), forgedIdxBk.booking);
      bForgedIdx.set(c2Db.collection('slotLocks').doc(forgedIdxBk.locks[0].lockId), {
        ...forgedIdxBk.locks[0].data,
        bucketIndex: 29, // Does not match __b28 lockId!
      });
      bForgedIdx.set(c2Db.collection('slotLocks').doc(forgedIdxBk.locks[1].lockId), forgedIdxBk.locks[1].data);
      await assertDeniedWithoutBudgetError(
        bForgedIdx.commit(),
        'forged bucketIndex mismatching lockId suffix'
      );
    });
  });
});
