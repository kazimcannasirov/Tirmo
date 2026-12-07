/**
 * PHASE 3B.2: Isolated Canonical Rules Expression-Budget Diagnostics
 *
 * Purpose:
 * - Independently measures each operation against the UNMODIFIED `firestore.canonical.test.rules`
 *   so Windows Emulator runs pinpoint the exact operation/threshold where the 1000-expression limit triggers.
 * - Uses `withSecurityRulesDisabled` to seed prerequisites so each diagnostic is completely independent.
 * - Strictly targets `demo-salonbook-canonical` via `firebase.canonical.json`.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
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

const UID_ADMIN = 'diag-admin-01';
const UID_OWNER_A = 'diag-owner-a-01';
const UID_CUSTOMER_1 = 'diag-customer-1-01';

const SALON_DIAG_ID = 'salon-diag-canon-1';
const STAFF_DIAG_ID = 'staff-diag-1';

const SRV_30_ID = 'srv-diag-30';
const SRV_240_ID = 'srv-diag-240';
const MICRO_10M_IDS = Array.from({ length: 10 }, (_, i) => `srv-diag-10m-${i + 1}`);
const PACK_240M_IDS = Array.from({ length: 10 }, (_, i) => `srv-diag-pack-${i + 1}`);

const DIAG_DATE = '2026-11-25'; // Wednesday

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
          `Canonical Firestore Emulator did not respond on http://${host}:${port} within 2000ms. Run via: npm run test:rules:canonical:diag`
        )
      );
    });
    req.on('error', (err: Error) => {
      reject(
        new Error(
          `Cannot reach Canonical Firestore Emulator at http://${host}:${port} (${err.message || err.name}). Run via: npm run test:rules:canonical:diag`
        )
      );
    });
  });
}

function serverTs() {
  return firebase.firestore.FieldValue.serverTimestamp();
}

function classifyRuleError(err: unknown): 'BUDGET_EXHAUSTED' | 'PERMISSION_DENIED_RULE' | 'OTHER' {
  const msg = err instanceof Error ? err.message : String(err);
  if (/1000 expressions|maximum of 1000|too many|resource exhaustion/i.test(msg)) {
    return 'BUDGET_EXHAUSTED';
  }
  if (/permission-denied|PERMISSION_DENIED/i.test(msg)) {
    return 'PERMISSION_DENIED_RULE';
  }
  return 'OTHER';
}

async function runMeasuredDiagnostic(
  label: string,
  op: () => Promise<unknown>
): Promise<void> {
  const started = Date.now();
  try {
    await assertSucceeds(op());
    console.log(`[DIAG ${label}] PASS (${Date.now() - started}ms)`);
  } catch (err) {
    const kind = classifyRuleError(err);
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`[DIAG ${label}] FAIL [${kind}] (${Date.now() - started}ms): ${msg}`);
    throw err;
  }
}

function makeWorkingHours(): WorkingHoursDay[] {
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

function make7DaySchedule() {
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
    startTime: '10:00',
    endTime: '20:00',
    hasBreak: d.dayKey !== 'sun',
    breakStart: '13:00',
    breakEnd: '14:00',
  }));
}

function buildDiagSalonFixture(services: SalonService[]) {
  const workingHours = makeWorkingHours();
  const staff: DualWriteStaffInput[] = [
    {
      id: STAFF_DIAG_ID,
      salonId: SALON_DIAG_ID,
      fullName: 'Rəşad Kərimov',
      role: 'Baş bərbər',
      experienceYears: 7,
      rating: 4.9,
      isActive: true,
      allowOutsideSalonHours: false,
      qualifiedServiceIds: services.map((s) => s.id),
      weeklySchedule: make7DaySchedule(),
    },
  ];

  const mapped = transformSalonToKeyedMaps({
    id: SALON_DIAG_ID,
    allowOutsideSalonHours: false,
    workingHours,
    services,
    staff,
  });
  if (!mapped.isValid || !mapped.salonScheduleByDay) {
    throw new Error(`Diag transform failed: ${JSON.stringify(mapped.errors)}`);
  }

  const baseline: DualWriteBaselineSnapshot = {
    salonId: SALON_DIAG_ID,
    canonicalRevision: 0,
    allowOutsideSalonHours: false,
    workingHours,
    services,
    staff,
    servicesById: mapped.servicesById,
    staffById: mapped.staffById,
    salonScheduleByDay: mapped.salonScheduleByDay,
  };

  const dual = buildDualWriteSchedulingUpdatePayload({
    baseline,
    services,
    staff,
    workingHours,
    allowOutsideSalonHours: false,
  });
  if (!dual.isValid) {
    throw new Error(`Diag dual-write failed: ${JSON.stringify(dual.errors)}`);
  }

  return {
    services: dual.payload.services,
    staff: dual.payload.staff,
    workingHours: dual.payload.workingHours,
    baseline: {
      ...baseline,
      canonicalRevision: 1,
      servicesById: dual.payload.servicesById,
      staffById: dual.payload.staffById,
      salonScheduleByDay: dual.payload.salonScheduleByDay,
    } satisfies DualWriteBaselineSnapshot,
    doc: {
      id: SALON_DIAG_ID,
      slug: `${SALON_DIAG_ID}-baku`,
      tenantId: `tenant-${SALON_DIAG_ID}`,
      ownerUid: UID_OWNER_A,
      approvalStatus: 'approved',
      salonType: 'barber',
      name: 'Diagnostik Salon',
      category: 'barber',
      categoryLabel: 'Bərbərxana',
      tagline: 'Diaqnostika salonu',
      description: 'Kanonik qaydaların ifadə büdcəsini ölçmək üçün test salonu.',
      city: 'Bakı',
      district: 'Nəsimi',
      address: '28 May küçəsi 14',
      businessPhone: '+994 50 555 44 33',
      instagramHandle: '@diagtest',
      rating: 5,
      reviewCount: 0,
      startingPriceAzn: dual.payload.startingPriceAzn,
      isOpenNow: true,
      todayHours: dual.payload.todayHours,
      isFeatured: false,
      coverImageKey: 'barberLounge',
      highlights: ['Test'],
      allowOutsideSalonHours: dual.payload.allowOutsideSalonHours,
      workingHours: dual.payload.workingHours,
      services: dual.payload.services,
      staff: dual.payload.staff,
      servicesById: dual.payload.servicesById,
      staffById: dual.payload.staffById,
      salonScheduleByDay: dual.payload.salonScheduleByDay,
      schemaVersion: DUAL_WRITE_SCHEMA_VERSION,
      canonicalRevision: 1,
      canonicalFingerprint: dual.payload.canonicalFingerprint,
      availableDates: [],
      availableTimeSlots: [],
      createdAt: serverTs(),
      updatedAt: serverTs(),
    },
  };
}

function buildBookingAndLocks(params: {
  bookingId: string;
  selectedServices: SalonService[];
  startMinutes: number;
}) {
  const totalDurationMinutes = params.selectedServices.reduce(
    (s, item) => s + item.durationMinutes,
    0
  );
  const totalPriceAzn = params.selectedServices.reduce((s, item) => s + item.priceAzn, 0);
  const endMinutes = params.startMinutes + totalDurationMinutes;
  const startBucket = Math.floor(params.startMinutes / 30);
  const endBucket = Math.floor((endMinutes - 1) / 30);
  const fmt = (mins: number) =>
    `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

  const booking = {
    id: params.bookingId,
    salonId: SALON_DIAG_ID,
    salonName: 'Diagnostik Salon',
    salonOwnerId: UID_OWNER_A,
    customerUid: UID_CUSTOMER_1,
    customerName: 'Aysel Həsənova',
    customerPhone: '+994501112233',
    staffId: STAFF_DIAG_ID,
    staffName: 'Rəşad Kərimov',
    serviceIds: params.selectedServices.map((s) => s.id),
    serviceNames: params.selectedServices.map((s) => s.name),
    appointmentDate: DIAG_DATE,
    appointmentTime: fmt(params.startMinutes),
    endTime: fmt(endMinutes),
    startMinutes: params.startMinutes,
    endMinutes,
    startBucket,
    endBucket,
    totalDurationMinutes,
    totalPriceAzn,
    note: '',
    status: 'pending',
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };

  const locks: Array<{ lockId: string; data: Record<string, unknown> }> = [];
  for (let b = startBucket; b <= endBucket; b++) {
    const lockId = `${SALON_DIAG_ID}__${STAFF_DIAG_ID}__${DIAG_DATE}__b${b}`;
    locks.push({
      lockId,
      data: {
        id: lockId,
        bookingId: params.bookingId,
        salonId: SALON_DIAG_ID,
        salonOwnerId: UID_OWNER_A,
        staffId: STAFF_DIAG_ID,
        dateIso: DIAG_DATE,
        bucketIndex: b,
        startMinutes: params.startMinutes,
        endMinutes,
        createdAt: serverTs(),
      },
    });
  }

  return { booking, locks };
}

let testEnv: RulesTestEnvironment;

describe('PHASE 3B.2: Isolated Canonical Rules Expression-Budget Diagnostics', () => {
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
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.collection('admins').doc(UID_ADMIN).set({ active: true });
    });
  });

  function authedDb(uid: string) {
    return testEnv
      .authenticatedContext(uid, {
        email: `${uid}@example.test`,
        email_verified: true,
      })
      .firestore();
  }

  it('[Diag A] Valid canonical salon creation (1 service, 0 staff)', async () => {
    const ownerDb = authedDb(UID_OWNER_A);
    const created = buildDualWriteNewSalonCreatePayload({
      salonId: 'salon-diag-create-only',
      authenticatedUid: UID_OWNER_A,
      allowOutsideSalonHours: false,
      draft: {
        name: 'Diag Salon Create',
        salonType: 'barber',
        tagline: 'Kanonik yaratma testi',
        description: 'Kanonik yaratma ifadə büdcəsini ölçmək üçün test salonu.',
        city: 'Bakı',
        district: 'Nəsimi',
        address: '28 May küçəsi 14',
        businessPhone: '+994 50 555 44 33',
        instagramHandle: '@diagcreate',
        coverImageKey: 'barberLounge',
        workingHours: makeWorkingHours(),
        services: [
          {
            id: 'srv-create-1',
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
    if (!created.isValid) {
      throw new Error(`Create payload invalid: ${JSON.stringify(created.errors)}`);
    }

    await runMeasuredDiagnostic('A: canonical salon create', () =>
      ownerDb.collection('salons').doc('salon-diag-create-only').set({
        ...created.payload,
        createdAt: serverTs(),
        updatedAt: serverTs(),
      })
    );
  });

  it('[Diag B1] Valid admin status-only update on canonical salon', async () => {
    const adminDb = authedDb(UID_ADMIN);
    const fixture = buildDiagSalonFixture([
      {
        id: SRV_30_ID,
        salonId: SALON_DIAG_ID,
        category: 'Saç',
        name: 'Saç kəsimi',
        description: '30 dəq',
        durationMinutes: 30,
        priceAzn: 25,
        isActive: true,
      },
    ]);
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('salons').doc(SALON_DIAG_ID).set({
        ...fixture.doc,
        approvalStatus: 'pending',
      });
    });

    await runMeasuredDiagnostic('B1: admin approvalStatus-only update', () =>
      adminDb.collection('salons').doc(SALON_DIAG_ID).update({
        approvalStatus: 'approved',
        updatedAt: serverTs(),
      })
    );
  });

  it('[Diag B2] Valid owner canonical scheduling update (dual-write v1 -> v2)', async () => {
    const ownerDb = authedDb(UID_OWNER_A);
    const baseServices: SalonService[] = [
      {
        id: SRV_30_ID,
        salonId: SALON_DIAG_ID,
        category: 'Saç',
        name: 'Saç kəsimi',
        description: '30 dəq',
        durationMinutes: 30,
        priceAzn: 25,
        isActive: true,
      },
    ];
    const fixture = buildDiagSalonFixture(baseServices);
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('salons').doc(SALON_DIAG_ID).set(fixture.doc);
    });

    const nextServices = baseServices.map((s) => ({ ...s, priceAzn: 30 }));
    const updateRes = buildDualWriteSchedulingUpdatePayload({
      baseline: fixture.baseline,
      services: nextServices,
      staff: fixture.staff,
      workingHours: fixture.workingHours,
      allowOutsideSalonHours: false,
      concurrency: { expectedCanonicalRevision: 1 },
    });
    if (!updateRes.isValid) {
      throw new Error(`Update payload invalid: ${JSON.stringify(updateRes.errors)}`);
    }

    await runMeasuredDiagnostic('B2: owner canonical scheduling update', () =>
      ownerDb.collection('salons').doc(SALON_DIAG_ID).update({
        ...updateRes.payload,
        updatedAt: serverTs(),
      })
    );
  });

  it('[Diag C] Valid 1-service, 1-staff, 30-minute booking (1 slotLock)', async () => {
    const c1Db = authedDb(UID_CUSTOMER_1);
    const srv30: SalonService = {
      id: SRV_30_ID,
      salonId: SALON_DIAG_ID,
      category: 'Saç',
      name: 'Saç kəsimi',
      description: '30 dəq',
      durationMinutes: 30,
      priceAzn: 25,
      isActive: true,
    };
    const fixture = buildDiagSalonFixture([srv30]);
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('salons').doc(SALON_DIAG_ID).set(fixture.doc);
    });

    const { booking, locks } = buildBookingAndLocks({
      bookingId: 'bk-diag-c-30m',
      selectedServices: [srv30],
      startMinutes: 600,
    });
    assert.equal(locks.length, 1);

    const batch = c1Db.batch();
    batch.set(c1Db.collection('bookings').doc('bk-diag-c-30m'), booking);
    locks.forEach((l) => batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));

    await runMeasuredDiagnostic('C: 1-srv 30m booking (1 lock)', () => batch.commit());
  });

  it('[Diag D] Valid 1-service, 1-staff, 240-minute booking (8 slotLocks)', async () => {
    const c1Db = authedDb(UID_CUSTOMER_1);
    const srv240: SalonService = {
      id: SRV_240_ID,
      salonId: SALON_DIAG_ID,
      category: 'Kompleks',
      name: 'Tam baxım 4 saat',
      description: '240 dəq',
      durationMinutes: 240,
      priceAzn: 180,
      isActive: true,
    };
    const fixture = buildDiagSalonFixture([srv240]);
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('salons').doc(SALON_DIAG_ID).set(fixture.doc);
    });

    const { booking, locks } = buildBookingAndLocks({
      bookingId: 'bk-diag-d-240m',
      selectedServices: [srv240],
      startMinutes: 600,
    });
    assert.equal(locks.length, 8);

    const batch = c1Db.batch();
    batch.set(c1Db.collection('bookings').doc('bk-diag-d-240m'), booking);
    locks.forEach((l) => batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));

    await runMeasuredDiagnostic('D: 1-srv 240m booking (8 locks)', () => batch.commit());
  });

  for (const count of [2, 3, 5] as const) {
    it(`[Diag E-${count}] Multi-service booking with ${count} x 10-min services (1-2 slotLocks)`, async () => {
      const c1Db = authedDb(UID_CUSTOMER_1);
      const microServices: SalonService[] = MICRO_10M_IDS.map((id, i) => ({
        id,
        salonId: SALON_DIAG_ID,
        category: 'Mini',
        name: `Mini xidmət ${i + 1}`,
        description: '10 dəq',
        durationMinutes: 10,
        priceAzn: 10 + i,
        isActive: true,
      }));
      const fixture = buildDiagSalonFixture(microServices);
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await ctx.firestore().collection('salons').doc(SALON_DIAG_ID).set(fixture.doc);
      });

      const selected = microServices.slice(0, count);
      const { booking, locks } = buildBookingAndLocks({
        bookingId: `bk-diag-e-${count}srv`,
        selectedServices: selected,
        startMinutes: 600,
      });

      const batch = c1Db.batch();
      batch.set(c1Db.collection('bookings').doc(`bk-diag-e-${count}srv`), booking);
      locks.forEach((l) => batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));

      await runMeasuredDiagnostic(
        `E-${count}: ${count} services (${locks.length} lock${locks.length > 1 ? 's' : ''})`,
        () => batch.commit()
      );
    });
  }

  it('[Diag E-10] Multi-service booking with 10 services totaling 240-min (8 slotLocks)', async () => {
    const c1Db = authedDb(UID_CUSTOMER_1);
    const packServices: SalonService[] = PACK_240M_IDS.map((id, i) => ({
      id,
      salonId: SALON_DIAG_ID,
      category: 'Paket',
      name: `Paket ${i + 1}`,
      description: 'Komponent',
      durationMinutes: i < 8 ? 20 : 40,
      priceAzn: 10 + i,
      isActive: true,
    }));
    const fixture = buildDiagSalonFixture(packServices);
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('salons').doc(SALON_DIAG_ID).set(fixture.doc);
    });

    const { booking, locks } = buildBookingAndLocks({
      bookingId: 'bk-diag-e-10srv',
      selectedServices: packServices,
      startMinutes: 900, // 15:00 - 19:00
    });
    assert.equal(locks.length, 8);

    const batch = c1Db.batch();
    batch.set(c1Db.collection('bookings').doc('bk-diag-e-10srv'), booking);
    locks.forEach((l) => batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data));

    await runMeasuredDiagnostic('E-10: 10 services, 240m (8 locks)', () => batch.commit());
  });
});
