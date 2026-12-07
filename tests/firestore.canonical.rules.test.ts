/**
 * PHASE 3B.1: Isolated Canonical Firestore Security Rules Prototype Suite
 *
 * Isolation guarantee:
 * - Strictly targets `firestore.canonical.test.rules` and `firebase.canonical.json`.
 * - Strictly uses isolated `demo-salonbook-canonical` project ID.
 * - Never touches live Firebase or production `firestore.rules` / `firebase.json`.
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

const DEMO_PROJECT_ID = 'demo-salonbook-canonical';
const DEFAULT_EMULATOR_HOST = '127.0.0.1';
const DEFAULT_EMULATOR_PORT = 8085;

const UID_ADMIN = 'admin-active-01';
const UID_INACTIVE_ADMIN = 'admin-inactive-02';
const UID_UNVERIFIED_ADMIN = 'admin-unverified-03';
const UID_OWNER_A = 'owner-a-01';
const UID_OWNER_B = 'owner-b-02';
const UID_CUSTOMER_1 = 'customer-1-01';
const UID_CUSTOMER_2 = 'customer-2-02';

const SALON_APPROVED_ID = 'salon-approved-canon-1';
const SALON_PENDING_ID = 'salon-pending-canon-1';

const STAFF_EARLY_ID = 'staff-early-outside-ok';
const STAFF_RESTRICTED_ID = 'staff-restricted-inside-only';
const STAFF_INACTIVE_ID = 'staff-inactive-1';

const SRV_60_ID = 'srv-60min-50azn';
const SRV_45_ID = 'srv-45min-35azn';
const SRV_30_ID = 'srv-30min-25azn';
const SRV_120_ID = 'srv-120min-95azn';
const SRV_INACTIVE_ID = 'srv-inactive-1';

// 10 micro-services summing to 240 min (8 x 20 + 2 x 40 = 240 min) to stress-test 10 services + 8 locks
const MICRO_SERVICE_IDS = Array.from({ length: 10 }, (_, i) => `srv-pack-${i + 1}`);

const WED_DATE = '2026-11-25';
const THU_DATE = '2026-11-26';
const FRI_DATE = '2026-11-27';
const SAT_DATE = '2026-11-28';
const SUN_DATE = '2026-11-29';
const MON_DATE = '2026-11-30';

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
          `Canonical Firestore Emulator did not respond on http://${host}:${port} within 2000ms. Run via: npm run test:rules:canonical`
        )
      );
    });
    req.on('error', (err: Error) => {
      reject(
        new Error(
          `Cannot reach Canonical Firestore Emulator at http://${host}:${port} (${err.message || err.name}). Run via: npm run test:rules:canonical`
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
  // Official salon public hours: Mon-Sat 10:00 - 20:00, Sun closed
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
      allowOutsideSalonHours: true, // Can serve 09:00-10:00 even though salon opens at 10:00
      qualifiedServiceIds: [
        SRV_60_ID,
        SRV_45_ID,
        SRV_30_ID,
        SRV_120_ID,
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
      allowOutsideSalonHours: false, // Shift says 09:00-20:00, but MUST be clamped to salon 10:00-20:00
      qualifiedServiceIds: [SRV_60_ID], // ONLY qualified for SRV_60_ID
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
    throw new Error(
      `Fixture transform failed: ${JSON.stringify(transformed.errors)}`
    );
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
    throw new Error(
      `Fixture dual-write init failed: ${JSON.stringify(dualWriteInit.errors)}`
    );
  }

  const doc = {
    id: overrides.id,
    slug: `${overrides.id}-baku`,
    tenantId: `tenant-${overrides.id}`,
    ownerUid: overrides.ownerUid,
    approvalStatus: overrides.approvalStatus,
    salonType: 'barber',
    name: 'Atelye Bakı Test',
    category: 'barber',
    categoryLabel: 'Bərbərxana',
    tagline: 'Bakıda peşəkar bərbər xidməti',
    description: 'Müasir interyer və təcrübəli ustalar ilə peşəkar xidmət.',
    city: 'Bakı',
    district: 'Nəsimi',
    address: '28 May küçəsi 14',
    businessPhone: '+994 50 555 44 33',
    instagramHandle: '@atelyetest',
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
    salonName: 'Atelye Bakı Test',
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

describe('PHASE 3B.1: Canonical Firestore Security Rules Prototype (Isolated Emulator)', () => {
  before(async () => {
    assert.ok(
      DEMO_PROJECT_ID.startsWith('demo-'),
      'Canonical rules tests MUST use an isolated demo-* project ID'
    );
    const liveCfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(liveCfgPath)) {
      const liveCfg = JSON.parse(fs.readFileSync(liveCfgPath, 'utf8')) as {
        projectId?: string;
      };
      assert.notEqual(
        DEMO_PROJECT_ID,
        liveCfg.projectId,
        'Emulator tests must NEVER target the live Firebase projectId'
      );
    }

    const { host, port } = getEmulatorHostAndPort();
    await assertFirestoreEmulatorReachable(host, port);

    const rules = fs.readFileSync(
      path.resolve(process.cwd(), 'firestore.canonical.test.rules'),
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
      await db.collection('admins').doc(UID_UNVERIFIED_ADMIN).set({ active: true });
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

      // Owner B can register a new canonical salon via Phase 2C dual-write create builder
      const newCreate = buildDualWriteNewSalonCreatePayload({
        salonId: 'salon-owner-b-canon',
        authenticatedUid: UID_OWNER_B,
        allowOutsideSalonHours: false,
        draft: {
          name: 'Baku Studio Canonical',
          salonType: 'barber',
          tagline: 'Kanonik salon testi',
          description: 'Bakıda peşəkar kişi bərbəri və baxım xidmətləri.',
          city: 'Bakı',
          district: 'Səbail',
          address: 'Nizami küçəsi 20',
          businessPhone: '+994 50 777 88 99',
          instagramHandle: '@bakustudiocanon',
          coverImageKey: 'barberLounge',
          workingHours: makeSalonWorkingHours(),
          services: [
            {
              id: 'srv-b-1',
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
        ownerBDb.collection('salons').doc('salon-owner-b-canon').set({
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
        bookingId: 'bk-canon-valid-1',
        customerUid: UID_CUSTOMER_1,
      });

      await assertDeniedWithoutBudgetError(
        c1Db.collection('bookings').doc('bk-lockless').set({
          ...booking,
          id: 'bk-lockless',
        }),
        'lockless booking create'
      );

      const validBatch = c1Db.batch();
      validBatch.set(c1Db.collection('bookings').doc('bk-canon-valid-1'), booking);
      for (const l of locks) {
        validBatch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertSucceeds(validBatch.commit());

      await assertDeniedWithoutBudgetError(
        c2Db.collection('bookings').doc('bk-canon-valid-1').get(),
        'cross-customer booking get'
      );
      await assertDeniedWithoutBudgetError(
        c1Db.collection('slotLocks').doc(locks[0].lockId).delete(),
        'lock-only delete without cancelling booking'
      );

      const badTime = makeBookingWithLocks({
        bookingId: 'bk-bad-time',
        customerUid: UID_CUSTOMER_2,
        appointmentTime: '10:00',
        endTime: '12:00',
        startMinutes: 660,
        endMinutes: 720,
      });
      const badTimeBatch = c2Db.batch();
      badTimeBatch.set(c2Db.collection('bookings').doc('bk-bad-time'), badTime.booking);
      for (const l of badTime.locks) {
        badTimeBatch.set(c2Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertDeniedWithoutBudgetError(
        badTimeBatch.commit(),
        'appointmentTime vs startMinutes mismatch'
      );

      const cancelBatch = c1Db.batch();
      cancelBatch.update(c1Db.collection('bookings').doc('bk-canon-valid-1'), {
        status: 'cancelled',
        updatedAt: serverTs(),
      });
      for (const l of locks) {
        cancelBatch.delete(c1Db.collection('slotLocks').doc(l.lockId));
      }
      await assertSucceeds(cancelBatch.commit());
    });

    it('stays under 1000 expressions and 20 doc accesses for 30/45/60/120/240-min AND worst-case 10-service 240-min (8-lock) booking & cancellation', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const c2Db = authedDb(UID_CUSTOMER_2, true);

      // 30-min (1 lock)
      const bk30 = makeBookingWithLocks({
        bookingId: 'bk-c-30',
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
      b30.set(c1Db.collection('bookings').doc('bk-c-30'), bk30.booking);
      bk30.locks.forEach((l) => b30.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(b30.commit());

      // 45-min (2 locks)
      const bk45 = makeBookingWithLocks({
        bookingId: 'bk-c-45',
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
      b45.set(c1Db.collection('bookings').doc('bk-c-45'), bk45.booking);
      bk45.locks.forEach((l) => b45.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(b45.commit());

      // 120-min (4 locks)
      const bk120 = makeBookingWithLocks({
        bookingId: 'bk-c-120',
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
      b120.set(c2Db.collection('bookings').doc('bk-c-120'), bk120.booking);
      bk120.locks.forEach((l) => b120.set(c2Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(b120.commit());

      // Worst-case 10-service + 240-min (8-lock) booking simultaneously (10*... total price = sum(10..19) = 145 AZN)
      const microNames = MICRO_SERVICE_IDS.map((_, idx) => `Komponent ${idx + 1}`);
      const bkMax = makeBookingWithLocks({
        bookingId: 'bk-c-max-10srv-240',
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
      bMax.set(c1Db.collection('bookings').doc('bk-c-max-10srv-240'), bkMax.booking);
      bkMax.locks.forEach((l) => bMax.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(bMax.commit());

      // Worst-case 8-lock atomic cancellation
      const cancelMax = c1Db.batch();
      cancelMax.update(c1Db.collection('bookings').doc('bk-c-max-10srv-240'), {
        status: 'cancelled',
        updatedAt: serverTs(),
      });
      bkMax.locks.forEach((l) => cancelMax.delete(c1Db.collection('slotLocks').doc(l.lockId)));
      await assertSucceeds(cancelMax.commit());

      // Tampered slotLock metadata on valid Monday working day MUST still fail
      const tampered = makeBookingWithLocks({
        bookingId: 'bk-tampered-lock',
        customerUid: UID_CUSTOMER_2,
        appointmentDate: MON_DATE,
        appointmentTime: '10:00',
        endTime: '11:00',
        startMinutes: 600,
        endMinutes: 660,
        totalDurationMinutes: 60,
        totalPriceAzn: 50,
      });
      const tamperedBatch = c2Db.batch();
      tamperedBatch.set(c2Db.collection('bookings').doc('bk-tampered-lock'), tampered.booking);
      tampered.locks.forEach((l, idx) => {
        tamperedBatch.set(
          c2Db.collection('slotLocks').doc(l.lockId),
          idx === 0 ? { ...l.data, salonOwnerId: UID_OWNER_B } : l.data
        );
      });
      await assertDeniedWithoutBudgetError(
        tamperedBatch.commit(),
        'tampered slotLock salonOwnerId parity check'
      );
    });
  });

  describe('Section B: All 6 Confirmed Booking Vulnerabilities — NOW BLOCKED', () => {
    it('[BLOCKED #1] rejects forged service price (e.g. 1 AZN or 49 AZN for 50 AZN service)', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      for (const forgedAzn of [1, 49.99]) {
        const bk = makeBookingWithLocks({
          bookingId: `bk-forged-price-${String(forgedAzn).replace('.', '_')}`,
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

    it('[BLOCKED #2] rejects forged service duration (e.g. 30 min booked for a 60 min service)', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const bk = makeBookingWithLocks({
        bookingId: 'bk-forged-duration',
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
      batch.set(c1Db.collection('bookings').doc('bk-forged-duration'), bk.booking);
      bk.locks.forEach((l) => batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(batch.commit(), 'forged duration 30 vs 60');
    });

    it('[BLOCKED #3a] rejects booking assigned to inactive staff', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const bk = makeBookingWithLocks({
        bookingId: 'bk-inactive-staff',
        customerUid: UID_CUSTOMER_1,
        staffId: STAFF_INACTIVE_ID,
        staffName: 'Deaktiv Usta',
      });
      const batch = c1Db.batch();
      batch.set(c1Db.collection('bookings').doc('bk-inactive-staff'), bk.booking);
      bk.locks.forEach((l) => batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(batch.commit(), 'inactive staff');
    });

    it('[BLOCKED #3b] rejects booking assigned to nonexistent staff', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const bk = makeBookingWithLocks({
        bookingId: 'bk-ghost-staff',
        customerUid: UID_CUSTOMER_1,
        staffId: 'staff-does-not-exist',
      });
      const batch = c1Db.batch();
      batch.set(c1Db.collection('bookings').doc('bk-ghost-staff'), bk.booking);
      bk.locks.forEach((l) => batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(batch.commit(), 'nonexistent staff');
    });

    it('[BLOCKED #4] rejects nonexistent, inactive, duplicate, and spoofed-name services', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);

      const cases = [
        {
          label: 'nonexistent service',
          id: 'bk-ghost-srv',
          serviceIds: ['srv-does-not-exist'],
          serviceNames: ['Xəyalı xidmət'],
          totalDurationMinutes: 60,
          totalPriceAzn: 50,
        },
        {
          label: 'inactive service',
          id: 'bk-inactive-srv',
          serviceIds: [SRV_INACTIVE_ID],
          serviceNames: ['Deaktiv xidmət'],
          totalDurationMinutes: 30,
          totalPriceAzn: 25,
        },
        {
          label: 'duplicate serviceId',
          id: 'bk-dup-srv',
          serviceIds: [SRV_30_ID, SRV_30_ID],
          serviceNames: ['Saqqal korreksiyası', 'Saqqal korreksiyası'],
          totalDurationMinutes: 60,
          totalPriceAzn: 50,
        },
        {
          label: 'spoofed serviceName',
          id: 'bk-spoof-srv-name',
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

    it('[BLOCKED #5] rejects bookings outside working hours, overlapping staff break, or on staff day off', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);

      // 1) Outside working hours (03:00-04:00)
      const afterHours = makeBookingWithLocks({
        bookingId: 'bk-0300',
        customerUid: UID_CUSTOMER_1,
        appointmentTime: '03:00',
        endTime: '04:00',
        startMinutes: 180,
        endMinutes: 240,
      });
      const b1 = c1Db.batch();
      b1.set(c1Db.collection('bookings').doc('bk-0300'), afterHours.booking);
      afterHours.locks.forEach((l) => b1.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(b1.commit(), '03:00 outside shift');

      // 2) Overlapping break (13:00-14:00) via 12:30-13:30
      const breakOverlap = makeBookingWithLocks({
        bookingId: 'bk-break-overlap',
        customerUid: UID_CUSTOMER_1,
        appointmentTime: '12:30',
        endTime: '13:30',
        startMinutes: 750,
        endMinutes: 810,
      });
      const b2 = c1Db.batch();
      b2.set(c1Db.collection('bookings').doc('bk-break-overlap'), breakOverlap.booking);
      breakOverlap.locks.forEach((l) => b2.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(b2.commit(), 'break overlap 12:30-13:30');

      // 3) Staff day off (Sunday 2026-11-29)
      const sundayDayOff = makeBookingWithLocks({
        bookingId: 'bk-sunday-off',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: SUN_DATE,
      });
      const b3 = c1Db.batch();
      b3.set(c1Db.collection('bookings').doc('bk-sunday-off'), sundayDayOff.booking);
      sundayDayOff.locks.forEach((l) => b3.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(b3.commit(), 'Sunday staff day off');
    });
  });

  describe('Section C: Qualifications, allowOutsideSalonHours, Stale References & Canonical Owner Updates', () => {
    it('enforces staff service qualifications and allowOutsideSalonHours (09:00 early shift allowed ONLY when permitted)', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const c2Db = authedDb(UID_CUSTOMER_2, true);

      // 1) Unqualified staff: STAFF_RESTRICTED_ID is NOT qualified for SRV_30_ID
      const unqualified = makeBookingWithLocks({
        bookingId: 'bk-unqualified',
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
      bUnq.set(c1Db.collection('bookings').doc('bk-unqualified'), unqualified.booking);
      unqualified.locks.forEach((l) => bUnq.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(bUnq.commit(), 'unqualified staff for service');

      // 2) STAFF_RESTRICTED_ID has shift 09:00-20:00 BUT allowOutsideSalonHours=false, salon opens 10:00 -> 09:00 MUST FAIL
      const restrictedEarly = makeBookingWithLocks({
        bookingId: 'bk-restricted-early',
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
      bRes.set(c1Db.collection('bookings').doc('bk-restricted-early'), restrictedEarly.booking);
      restrictedEarly.locks.forEach((l) => bRes.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(
        bRes.commit(),
        'early shift when allowOutsideSalonHours=false'
      );

      // 3) STAFF_EARLY_ID has shift 09:00-20:00 AND allowOutsideSalonHours=true -> 09:00 MUST SUCCEED
      const permittedEarly = makeBookingWithLocks({
        bookingId: 'bk-permitted-early',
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
      bEarly.set(c2Db.collection('bookings').doc('bk-permitted-early'), permittedEarly.booking);
      permittedEarly.locks.forEach((l) => bEarly.set(c2Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(bEarly.commit());
    });

    it('blocks extra booking fields, customer modification of salon data, and stale cached service price after owner update', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const ownerADb = authedDb(UID_OWNER_A, true);

      // Extra unexpected field on booking create
      const extraFieldBk = makeBookingWithLocks({
        bookingId: 'bk-extra-field',
        customerUid: UID_CUSTOMER_1,
        extraFields: { forgedFlag: true },
      });
      const bExtra = c1Db.batch();
      bExtra.set(c1Db.collection('bookings').doc('bk-extra-field'), extraFieldBk.booking);
      extraFieldBk.locks.forEach((l) => bExtra.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(bExtra.commit(), 'extra field on booking');

      // Customer cannot modify /salons canonical maps or flags
      await assertDeniedWithoutBudgetError(
        c1Db.collection('salons').doc(SALON_APPROVED_ID).update({
          allowOutsideSalonHours: true,
          updatedAt: serverTs(),
        }),
        'customer tampering salon allowOutsideSalonHours'
      );

      // Owner raises SRV_30_ID price 25 -> 40 AZN via canonical dual-write payload (revision 1 -> 2)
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
      assert.equal(ownerUpdate.payload.canonicalRevision, 2);

      await assertSucceeds(
        ownerADb.collection('salons').doc(SALON_APPROVED_ID).update({
          ...ownerUpdate.payload,
          updatedAt: serverTs(),
        })
      );

      // Stale customer booking using old 25 AZN price MUST FAIL
      const staleBooking = makeBookingWithLocks({
        bookingId: 'bk-stale-price',
        customerUid: UID_CUSTOMER_1,
        serviceIds: [SRV_30_ID],
        serviceNames: ['Saqqal korreksiyası'],
        appointmentTime: '11:00',
        endTime: '11:30',
        startMinutes: 660,
        endMinutes: 690,
        totalDurationMinutes: 30,
        totalPriceAzn: 25, // Stale old price!
      });
      const bStale = c1Db.batch();
      bStale.set(c1Db.collection('bookings').doc('bk-stale-price'), staleBooking.booking);
      staleBooking.locks.forEach((l) => bStale.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertDeniedWithoutBudgetError(bStale.commit(), 'stale cached price 25 vs live 40');

      // Fresh booking using updated 40 AZN price SUCCEEDS
      const freshBooking = makeBookingWithLocks({
        bookingId: 'bk-fresh-price',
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
      bFresh.set(c1Db.collection('bookings').doc('bk-fresh-price'), freshBooking.booking);
      freshBooking.locks.forEach((l) => bFresh.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));
      await assertSucceeds(bFresh.commit());
    });

    it('enforces monotonic canonicalRevision and rejects stale or unsynchronized owner updates', async () => {
      const ownerADb = authedDb(UID_OWNER_A, true);

      const validV2 = buildDualWriteSchedulingUpdatePayload({
        baseline: approvedFixture.baseline,
        services: approvedFixture.services,
        staff: approvedFixture.staff,
        workingHours: approvedFixture.workingHours,
        allowOutsideSalonHours: true,
        concurrency: { expectedCanonicalRevision: 1 },
      });
      if (!validV2.isValid) {
        throw new Error(`validV2 failed: ${JSON.stringify(validV2.errors)}`);
      }

      // Stale/unchanged canonicalRevision == 1 (existing is 1, must be 2)
      await assertDeniedWithoutBudgetError(
        ownerADb.collection('salons').doc(SALON_APPROVED_ID).update({
          ...validV2.payload,
          canonicalRevision: 1,
          canonicalFingerprint: 'fnv1a-forged0000000000',
          updatedAt: serverTs(),
        }),
        'stale canonicalRevision == 1'
      );

      // Skipped canonicalRevision == 3 (must be existing + 1 = 2)
      await assertDeniedWithoutBudgetError(
        ownerADb.collection('salons').doc(SALON_APPROVED_ID).update({
          ...validV2.payload,
          canonicalRevision: 3,
          updatedAt: serverTs(),
        }),
        'skipped canonicalRevision == 3'
      );

      // Array/map count drift (services.length != servicesById size)
      await assertDeniedWithoutBudgetError(
        ownerADb.collection('salons').doc(SALON_APPROVED_ID).update({
          ...validV2.payload,
          services: validV2.payload.services.slice(0, 1),
          updatedAt: serverTs(),
        }),
        'services array vs servicesById count drift'
      );

      // Invalid salonScheduleByDay (missing 'sun')
      const brokenSchedule = { ...validV2.payload.salonScheduleByDay } as Record<string, unknown>;
      delete brokenSchedule.sun;
      await assertDeniedWithoutBudgetError(
        ownerADb.collection('salons').doc(SALON_APPROVED_ID).update({
          ...validV2.payload,
          salonScheduleByDay: brokenSchedule,
          updatedAt: serverTs(),
        }),
        'incomplete salonScheduleByDay missing sun'
      );

      // Valid v2 dual-write update SUCCEEDS
      await assertSucceeds(
        ownerADb.collection('salons').doc(SALON_APPROVED_ID).update({
          ...validV2.payload,
          updatedAt: serverTs(),
        })
      );

      // Subsequent v2 replay (stale revision 2 when DB is now 2) MUST FAIL
      await assertDeniedWithoutBudgetError(
        ownerADb.collection('salons').doc(SALON_APPROVED_ID).update({
          ...validV2.payload,
          updatedAt: serverTs(),
        }),
        'replaying stale canonicalRevision == 2'
      );
    });
  });
});
