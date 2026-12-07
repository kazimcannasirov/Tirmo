/**
 * PHASE 3A: Real Firebase Local Emulator Security Rules Test Suite for SalonBook
 *
 * Isolation guarantee:
 * - Strictly targets an isolated `demo-salonbook-security` project ID.
 * - Never connects to or modifies the live Firebase project.
 *
 * Structure:
 * - Section A: Access controls and invariants ENFORCED by current `firestore.rules` (must pass).
 * - Section B: UNRESOLVED security vulnerabilities in current `firestore.rules` (asserts `assertFails`,
 *   so these fail honestly against current rules until Phase 3B/Phase 4 canonical-map rules are deployed).
 *
 * Run locally with Java 21 + Node.js:
 *   npm run test:rules
 * See `FIREBASE_EMULATOR_WINDOWS_SETUP.md` for full Windows setup instructions.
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

const DEMO_PROJECT_ID = 'demo-salonbook-security';
const DEFAULT_EMULATOR_HOST = '127.0.0.1';
const DEFAULT_EMULATOR_PORT = 8080;

const UID_ADMIN = 'admin-active-01';
const UID_INACTIVE_ADMIN = 'admin-inactive-02';
const UID_UNVERIFIED_ADMIN = 'admin-unverified-03';
const UID_OWNER_A = 'owner-a-01';
const UID_OWNER_B = 'owner-b-02';
const UID_CUSTOMER_1 = 'customer-1-01';
const UID_CUSTOMER_2 = 'customer-2-02';

const SALON_APPROVED_ID = 'salon-approved-1';
const SALON_PENDING_ID = 'salon-pending-1';
const STAFF_ACTIVE_ID = 'staff-active-1';
const STAFF_INACTIVE_ID = 'staff-inactive-1';
const SRV_60_ID = 'srv-60min-50azn';
const SRV_INACTIVE_ID = 'srv-inactive-1';

const BOOKING_DATE = '2026-11-25';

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
      {
        host,
        port,
        path: '/',
        timeout: 2000,
      },
      (res) => {
        res.resume();
        resolve();
      }
    );

    req.on('timeout', () => {
      req.destroy(
        new Error(
          `Firestore Local Emulator did not respond on http://${host}:${port} within 2000ms. ` +
            'Install Java 21 LTS and run via: npm run test:rules (see FIREBASE_EMULATOR_WINDOWS_SETUP.md).'
        )
      );
    });

    req.on('error', (err) => {
      reject(
        new Error(
          `Cannot reach Firestore Local Emulator at http://${host}:${port} (${err.message || err.name}). ` +
            'Install Java 21 LTS and run: npm run test:rules (see FIREBASE_EMULATOR_WINDOWS_SETUP.md).'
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

function makeWeeklySchedule7Days() {
  const days = [
    { dayKey: 'mon', dayLabel: 'Bazar ertəsi' },
    { dayKey: 'tue', dayLabel: 'Çərşənbə axşamı' },
    { dayKey: 'wed', dayLabel: 'Çərşənbə' },
    { dayKey: 'thu', dayLabel: 'Cümə axşamı' },
    { dayKey: 'fri', dayLabel: 'Cümə' },
    { dayKey: 'sat', dayLabel: 'Şənbə' },
    { dayKey: 'sun', dayLabel: 'Bazar' },
  ];
  return days.map((d) => ({
    dayKey: d.dayKey,
    dayLabel: d.dayLabel,
    isDayOff: d.dayKey === 'sun',
    startTime: '09:00',
    endTime: '20:00',
    hasBreak: d.dayKey !== 'sun',
    breakStart: '13:00',
    breakEnd: '14:00',
  }));
}

function makeValidSalonDoc(overrides: {
  id: string;
  ownerUid: string;
  approvalStatus: 'pending' | 'approved' | 'rejected';
}) {
  return {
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
    startingPriceAzn: 50,
    isOpenNow: true,
    todayHours: '09:00 – 20:00',
    isFeatured: false,
    coverImageKey: 'barberLounge',
    highlights: ['Şəffaf AZN qiymətlər'],
    workingHours: [
      { dayLabel: 'Bazar ertəsi', hours: '09:00 – 20:00', isClosed: false },
      { dayLabel: 'Çərşənbə axşamı', hours: '09:00 – 20:00', isClosed: false },
      { dayLabel: 'Çərşənbə', hours: '09:00 – 20:00', isClosed: false },
      { dayLabel: 'Cümə axşamı', hours: '09:00 – 20:00', isClosed: false },
      { dayLabel: 'Cümə', hours: '09:00 – 20:00', isClosed: false },
      { dayLabel: 'Şənbə', hours: '10:00 – 20:00', isClosed: false },
      { dayLabel: 'Bazar', hours: 'İstirahət günü', isClosed: true },
    ],
    services: [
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
        id: SRV_INACTIVE_ID,
        salonId: overrides.id,
        category: 'Baxım',
        name: 'Deaktiv xidmət',
        description: 'Hazırda mövcud deyil',
        durationMinutes: 30,
        priceAzn: 25,
        isActive: false,
      },
    ],
    staff: [
      {
        id: STAFF_ACTIVE_ID,
        salonId: overrides.id,
        fullName: 'Rəşad Kərimov',
        role: 'Baş bərbər',
        experienceYears: 7,
        rating: 4.9,
        isActive: true,
        allowOutsideSalonHours: false,
        weeklySchedule: makeWeeklySchedule7Days(),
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
        weeklySchedule: makeWeeklySchedule7Days(),
      },
    ],
    availableDates: [],
    availableTimeSlots: [],
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };
}

function makeValidBookingWithLocks(params: {
  bookingId: string;
  salonId?: string;
  salonOwnerId?: string;
  customerUid: string;
  staffId?: string;
  serviceIds?: string[];
  appointmentDate?: string;
  appointmentTime?: string;
  endTime?: string;
  startMinutes?: number;
  endMinutes?: number;
  startBucket?: number;
  endBucket?: number;
  totalDurationMinutes?: number;
  totalPriceAzn?: number;
  status?: string;
}) {
  const salonId = params.salonId ?? SALON_APPROVED_ID;
  const salonOwnerId = params.salonOwnerId ?? UID_OWNER_A;
  const staffId = params.staffId ?? STAFF_ACTIVE_ID;
  const appointmentDate = params.appointmentDate ?? BOOKING_DATE;
  const startMinutes = params.startMinutes ?? 600; // 10:00
  const totalDurationMinutes = params.totalDurationMinutes ?? 60;
  const endMinutes = params.endMinutes ?? startMinutes + totalDurationMinutes;
  const startBucket = params.startBucket ?? Math.floor(startMinutes / 30);
  const endBucket = params.endBucket ?? Math.floor((endMinutes - 1) / 30);

  const booking = {
    id: params.bookingId,
    salonId,
    salonName: 'Atelye Bakı Test',
    salonOwnerId,
    customerUid: params.customerUid,
    customerName: 'Aysel Həsənova',
    customerPhone: '+994501112233',
    staffId,
    staffName: 'Rəşad Kərimov',
    serviceIds: params.serviceIds ?? [SRV_60_ID],
    serviceNames: ['Saç kəsimi və üslub'],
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
    status: params.status ?? 'pending',
    createdAt: serverTs(),
    updatedAt: serverTs(),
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

describe('SalonBook Firestore Security Rules Suite (Isolated Emulator)', () => {
  before(async () => {
    // Hard safety guard: never run against live project ID
    assert.ok(
      DEMO_PROJECT_ID.startsWith('demo-'),
      'Security tests MUST use an isolated demo-* project ID'
    );
    const liveCfgPath = path.resolve(
      process.cwd(),
      'firebase-applet-config.json'
    );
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
      path.resolve(process.cwd(), 'firestore.rules'),
      'utf8'
    );

    try {
      testEnv = await initializeTestEnvironment({
        projectId: DEMO_PROJECT_ID,
        firestore: {
          rules,
          host,
          port,
        },
      });
    } catch (err) {
      const detail =
        err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      throw new Error(
        `Failed to initialize Firestore Emulator test environment at http://${host}:${port} (${detail}). ` +
          'Ensure Java 21 LTS is installed and run: npm run test:rules'
      );
    }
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
      await db
        .collection('admins')
        .doc(UID_INACTIVE_ADMIN)
        .set({ active: false });
      await db
        .collection('admins')
        .doc(UID_UNVERIFIED_ADMIN)
        .set({ active: true });

      await db
        .collection('salons')
        .doc(SALON_APPROVED_ID)
        .set(
          makeValidSalonDoc({
            id: SALON_APPROVED_ID,
            ownerUid: UID_OWNER_A,
            approvalStatus: 'approved',
          })
        );

      await db
        .collection('salons')
        .doc(SALON_PENDING_ID)
        .set(
          makeValidSalonDoc({
            id: SALON_PENDING_ID,
            ownerUid: UID_OWNER_A,
            approvalStatus: 'pending',
          })
        );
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

  describe('Section A: Rules Enforced by Current firestore.rules (Expected to Pass)', () => {
    it('enforces public directory isolation (approved readable, pending hidden from public & other users)', async () => {
      const anonDb = testEnv.unauthenticatedContext().firestore();
      const customerDb = authedDb(UID_CUSTOMER_1);
      const ownerADb = authedDb(UID_OWNER_A);

      await assertSucceeds(
        anonDb.collection('salons').doc(SALON_APPROVED_ID).get()
      );
      await assertSucceeds(
        anonDb
          .collection('salons')
          .where('approvalStatus', '==', 'approved')
          .get()
      );
      await assertFails(
        anonDb.collection('salons').doc(SALON_PENDING_ID).get()
      );
      await assertFails(
        customerDb.collection('salons').doc(SALON_PENDING_ID).get()
      );
      await assertFails(customerDb.collection('salons').get());
      await assertSucceeds(
        ownerADb.collection('salons').doc(SALON_PENDING_ID).get()
      );
    });

    it('blocks unauthorized admin creation, mutation, deletion, enumeration, and inactive/unverified admin escalation', async () => {
      const customerDb = authedDb(UID_CUSTOMER_1);
      const adminDb = authedDb(UID_ADMIN, true);
      const inactiveAdminDb = authedDb(UID_INACTIVE_ADMIN, true);
      const unverifiedAdminDb = authedDb(UID_UNVERIFIED_ADMIN, false);

      // Self-grant or modify /admins/{uid} must always fail even for existing admins
      await assertFails(
        customerDb
          .collection('admins')
          .doc(UID_CUSTOMER_1)
          .set({ active: true })
      );
      await assertFails(
        adminDb.collection('admins').doc('new-admin').set({ active: true })
      );
      await assertFails(
        adminDb.collection('admins').doc(UID_ADMIN).update({ active: false })
      );
      await assertFails(
        adminDb.collection('admins').doc(UID_ADMIN).delete()
      );

      // Listing /admins is always forbidden; only own verified active admin doc may be read
      await assertFails(adminDb.collection('admins').get());
      await assertFails(customerDb.collection('admins').doc(UID_ADMIN).get());
      await assertSucceeds(adminDb.collection('admins').doc(UID_ADMIN).get());

      // Customer, inactive admin, or unverified-email admin cannot approve pending salon
      await assertFails(
        customerDb.collection('salons').doc(SALON_PENDING_ID).update({
          approvalStatus: 'approved',
          updatedAt: serverTs(),
        })
      );
      await assertFails(
        inactiveAdminDb.collection('salons').doc(SALON_PENDING_ID).update({
          approvalStatus: 'approved',
          updatedAt: serverTs(),
        })
      );
      await assertFails(
        unverifiedAdminDb.collection('salons').doc(SALON_PENDING_ID).update({
          approvalStatus: 'approved',
          updatedAt: serverTs(),
        })
      );

      // Verified active admin CAN approve pending salon
      await assertSucceeds(
        adminDb.collection('salons').doc(SALON_PENDING_ID).update({
          approvalStatus: 'approved',
          updatedAt: serverTs(),
        })
      );
    });

    it('enforces /users/{uid} role immutability and prevents self-assigned salon_owner or admin roles', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const c2Db = authedDb(UID_CUSTOMER_2, true);

      await assertFails(
        c1Db.collection('users').doc(UID_CUSTOMER_1).set({
          uid: UID_CUSTOMER_1,
          displayName: 'Escalated',
          email: 'c1@example.test',
          photoURL: '',
          role: 'salon_owner',
          createdAt: serverTs(),
          updatedAt: serverTs(),
        })
      );

      await assertSucceeds(
        c1Db.collection('users').doc(UID_CUSTOMER_1).set({
          uid: UID_CUSTOMER_1,
          displayName: 'Aysel Həsənova',
          email: 'c1@example.test',
          photoURL: '',
          role: 'customer',
          createdAt: serverTs(),
          updatedAt: serverTs(),
        })
      );

      await assertFails(
        c1Db.collection('users').doc(UID_CUSTOMER_1).update({
          role: 'salon_owner',
          updatedAt: serverTs(),
        })
      );
      await assertFails(c2Db.collection('users').doc(UID_CUSTOMER_1).get());
      await assertFails(c2Db.collection('users').get());
    });

    it('blocks cross-salon edits, owner self-approval, and pre-approved salon creation', async () => {
      const ownerADb = authedDb(UID_OWNER_A, true);
      const ownerBDb = authedDb(UID_OWNER_B, true);

      // Owner B cannot edit Owner A's services, staff, or schedules
      await assertFails(
        ownerBDb.collection('salons').doc(SALON_APPROVED_ID).update({
          name: 'Hijacked Salon',
          updatedAt: serverTs(),
        })
      );
      await assertFails(
        ownerBDb.collection('salons').doc(SALON_APPROVED_ID).update({
          staff: [],
          updatedAt: serverTs(),
        })
      );

      // Owner A cannot self-approve their pending salon or change ownerUid
      await assertFails(
        ownerADb.collection('salons').doc(SALON_PENDING_ID).update({
          approvalStatus: 'approved',
          updatedAt: serverTs(),
        })
      );
      await assertFails(
        ownerADb.collection('salons').doc(SALON_APPROVED_ID).update({
          ownerUid: UID_OWNER_B,
          updatedAt: serverTs(),
        })
      );

      // Owner B cannot create a salon pre-marked as approved
      const preApproved = makeValidSalonDoc({
        id: 'salon-owner-b-new',
        ownerUid: UID_OWNER_B,
        approvalStatus: 'approved',
      });
      await assertFails(
        ownerBDb.collection('salons').doc('salon-owner-b-new').set(preApproved)
      );

      // Owner A CAN update scheduling on their own approved salon
      await assertSucceeds(
        ownerADb.collection('salons').doc(SALON_APPROVED_ID).update({
          startingPriceAzn: 55,
          updatedAt: serverTs(),
        })
      );
    });

    it('isolates private bookings, blocks unauthenticated writes, prevents customerUid tampering, and protects slotLocks', async () => {
      const anonDb = testEnv.unauthenticatedContext().firestore();
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const c2Db = authedDb(UID_CUSTOMER_2, true);
      const ownerADb = authedDb(UID_OWNER_A, true);
      const adminDb = authedDb(UID_ADMIN, true);

      const { booking, locks } = makeValidBookingWithLocks({
        bookingId: 'bk-valid-1',
        customerUid: UID_CUSTOMER_1,
      });

      // Unauthenticated user cannot create booking
      const unauthedBatch = anonDb.batch();
      unauthedBatch.set(anonDb.collection('bookings').doc('bk-anon'), booking);
      for (const l of locks) {
        unauthedBatch.set(anonDb.collection('slotLocks').doc(l.lockId), {
          ...l.data,
          bookingId: 'bk-anon',
        });
      }
      await assertDeniedWithoutBudgetError(
        unauthedBatch.commit(),
        'unauthenticated booking create'
      );

      // Customer 1 cannot create booking without paired slotLocks (lockless bypass)
      await assertDeniedWithoutBudgetError(
        c1Db.collection('bookings').doc('bk-lockless').set({
          ...booking,
          id: 'bk-lockless',
        }),
        'lockless booking create'
      );

      // Customer 1 cannot spoof another customer's UID
      const spoofBatch = c1Db.batch();
      spoofBatch.set(c1Db.collection('bookings').doc('bk-spoof'), {
        ...booking,
        id: 'bk-spoof',
        customerUid: UID_CUSTOMER_2,
      });
      for (const l of locks) {
        spoofBatch.set(c1Db.collection('slotLocks').doc(l.lockId), {
          ...l.data,
          bookingId: 'bk-spoof',
        });
      }
      await assertDeniedWithoutBudgetError(
        spoofBatch.commit(),
        'spoofed customerUid booking create'
      );

      // Customer 1 CAN create valid atomic booking + deterministic slotLocks
      const validBatch = c1Db.batch();
      validBatch.set(c1Db.collection('bookings').doc('bk-valid-1'), booking);
      for (const l of locks) {
        validBatch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertSucceeds(validBatch.commit());

      // Customer 2 cannot read or list Customer 1's booking
      await assertDeniedWithoutBudgetError(
        c2Db.collection('bookings').doc('bk-valid-1').get(),
        'customer 2 reading customer 1 booking'
      );
      await assertDeniedWithoutBudgetError(
        c2Db.collection('bookings').get(),
        'customer 2 listing bookings'
      );
      await assertSucceeds(
        c1Db.collection('bookings').doc('bk-valid-1').get()
      );
      await assertSucceeds(
        ownerADb.collection('bookings').doc('bk-valid-1').get()
      );
      await assertSucceeds(
        adminDb.collection('bookings').doc('bk-valid-1').get()
      );

      // Customer 2 cannot create an overlapping booking overwriting locked bucket
      const overlap = makeValidBookingWithLocks({
        bookingId: 'bk-overlap-2',
        customerUid: UID_CUSTOMER_2,
        appointmentTime: '10:30',
        endTime: '11:30',
        startMinutes: 630,
        endMinutes: 690,
        totalDurationMinutes: 60,
      });
      const overlapBatch = c2Db.batch();
      overlapBatch.set(
        c2Db.collection('bookings').doc('bk-overlap-2'),
        overlap.booking
      );
      for (const l of overlap.locks) {
        overlapBatch.set(c2Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertDeniedWithoutBudgetError(
        overlapBatch.commit(),
        'overlapping booking overwriting locked bucket'
      );

      // Customer 1 cannot change customerUid, price, or self-confirm booking
      await assertDeniedWithoutBudgetError(
        c1Db.collection('bookings').doc('bk-valid-1').update({
          customerUid: UID_CUSTOMER_2,
          updatedAt: serverTs(),
        }),
        'booking update customerUid tamper'
      );
      await assertDeniedWithoutBudgetError(
        c1Db.collection('bookings').doc('bk-valid-1').update({
          totalPriceAzn: 1,
          updatedAt: serverTs(),
        }),
        'booking update price tamper'
      );
      await assertDeniedWithoutBudgetError(
        c1Db.collection('bookings').doc('bk-valid-1').update({
          status: 'confirmed',
          updatedAt: serverTs(),
        }),
        'booking update customer self-confirm'
      );

      // Customer 2 cannot delete Customer 1's slotLocks or cancel Customer 1's booking
      await assertDeniedWithoutBudgetError(
        c2Db.collection('slotLocks').doc(locks[0].lockId).delete(),
        'customer 2 deleting customer 1 slotLock'
      );
      const hijackCancel = c2Db.batch();
      hijackCancel.update(c2Db.collection('bookings').doc('bk-valid-1'), {
        status: 'cancelled',
        updatedAt: serverTs(),
      });
      hijackCancel.delete(c2Db.collection('slotLocks').doc(locks[0].lockId));
      await assertDeniedWithoutBudgetError(
        hijackCancel.commit(),
        'customer 2 hijack cancel'
      );

      // Direct /slotLocks update or listing across salons by customer fails
      await assertDeniedWithoutBudgetError(
        c2Db.collection('slotLocks').doc(locks[0].lockId).update({
          bookingId: 'bk-hijack',
        }),
        'direct slotLock update'
      );
      await assertDeniedWithoutBudgetError(
        c2Db.collection('slotLocks').get(),
        'customer listing slotLocks'
      );

      // Customer 1 CANNOT delete slotLocks alone without cancelling paired booking
      await assertDeniedWithoutBudgetError(
        c1Db.collection('slotLocks').doc(locks[0].lockId).delete(),
        'lock-only delete without cancelling booking'
      );

      // Customer 1 CAN atomically cancel own booking and release own locks
      const validCancel = c1Db.batch();
      validCancel.update(c1Db.collection('bookings').doc('bk-valid-1'), {
        status: 'cancelled',
        updatedAt: serverTs(),
      });
      for (const l of locks) {
        validCancel.delete(c1Db.collection('slotLocks').doc(l.lockId));
      }
      await assertSucceeds(validCancel.commit());
    });

    it('rejects malformed booking times, string/minute mismatches, non-30-min buckets, and pending-salon bookings', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);

      // 1) Display appointmentTime ('10:00') disagrees with numeric startMinutes (660 = 11:00)
      const mismatched = makeValidBookingWithLocks({
        bookingId: 'bk-malformed-time',
        customerUid: UID_CUSTOMER_1,
        appointmentTime: '10:00',
        endTime: '12:00',
        startMinutes: 660,
        endMinutes: 720,
      });
      const mismatchBatch = c1Db.batch();
      mismatchBatch.set(
        c1Db.collection('bookings').doc('bk-malformed-time'),
        mismatched.booking
      );
      for (const l of mismatched.locks) {
        mismatchBatch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertDeniedWithoutBudgetError(
        mismatchBatch.commit(),
        'display appointmentTime vs startMinutes mismatch'
      );

      // 2) Non-30-minute boundary startMinutes (615 = 10:15)
      const badStep = makeValidBookingWithLocks({
        bookingId: 'bk-bad-step',
        customerUid: UID_CUSTOMER_1,
        appointmentTime: '10:15',
        endTime: '11:15',
        startMinutes: 615,
        endMinutes: 675,
        totalDurationMinutes: 60,
      });
      const stepBatch = c1Db.batch();
      stepBatch.set(
        c1Db.collection('bookings').doc('bk-bad-step'),
        badStep.booking
      );
      for (const l of badStep.locks) {
        stepBatch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertDeniedWithoutBudgetError(
        stepBatch.commit(),
        'non-30-min startMinutes step'
      );

      // 3) Display endTime ('11:00') disagrees with endMinutes (720 = 12:00)
      const endMismatch = makeValidBookingWithLocks({
        bookingId: 'bk-end-mismatch',
        customerUid: UID_CUSTOMER_1,
        appointmentTime: '11:00',
        endTime: '11:00',
        startMinutes: 660,
        endMinutes: 720,
        totalDurationMinutes: 60,
      });
      const endMismatchBatch = c1Db.batch();
      endMismatchBatch.set(
        c1Db.collection('bookings').doc('bk-end-mismatch'),
        endMismatch.booking
      );
      for (const l of endMismatch.locks) {
        endMismatchBatch.set(
          c1Db.collection('slotLocks').doc(l.lockId),
          l.data
        );
      }
      await assertDeniedWithoutBudgetError(
        endMismatchBatch.commit(),
        'display endTime vs endMinutes mismatch'
      );

      // 4) Valid 45-minute and 120-minute bookings succeed when aligned with buckets
      const bk45 = makeValidBookingWithLocks({
        bookingId: 'bk-valid-45',
        customerUid: UID_CUSTOMER_1,
        appointmentTime: '10:00',
        endTime: '10:45',
        startMinutes: 600,
        endMinutes: 645,
        totalDurationMinutes: 45,
      });
      const batch45 = c1Db.batch();
      batch45.set(c1Db.collection('bookings').doc('bk-valid-45'), bk45.booking);
      for (const l of bk45.locks) {
        batch45.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertSucceeds(batch45.commit());

      const bk120 = makeValidBookingWithLocks({
        bookingId: 'bk-valid-120',
        customerUid: UID_CUSTOMER_1,
        appointmentTime: '14:00',
        endTime: '16:00',
        startMinutes: 840,
        endMinutes: 960,
        totalDurationMinutes: 120,
      });
      const batch120 = c1Db.batch();
      batch120.set(
        c1Db.collection('bookings').doc('bk-valid-120'),
        bk120.booking
      );
      for (const l of bk120.locks) {
        batch120.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertSucceeds(batch120.commit());

      // 5) Pending salon cannot receive bookings
      const pendingSalonBk = makeValidBookingWithLocks({
        bookingId: 'bk-pending-salon',
        salonId: SALON_PENDING_ID,
        customerUid: UID_CUSTOMER_1,
      });
      const pendingBatch = c1Db.batch();
      pendingBatch.set(
        c1Db.collection('bookings').doc('bk-pending-salon'),
        pendingSalonBk.booking
      );
      for (const l of pendingSalonBk.locks) {
        pendingBatch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertDeniedWithoutBudgetError(
        pendingBatch.commit(),
        'pending salon booking create'
      );
    });

    it('regression: stays within 1000-expression and doc-access limits across 30, 45, 60, 120, and worst-case 240-min (8-lock) bookings & cancellations', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const c2Db = authedDb(UID_CUSTOMER_2, true);

      async function commitBooking(params: {
        bookingId: string;
        customerUid: string;
        appointmentDate: string;
        appointmentTime: string;
        endTime: string;
        startMinutes: number;
        totalDurationMinutes: number;
        expectedLockCount: number;
      }) {
        const db = params.customerUid === UID_CUSTOMER_1 ? c1Db : c2Db;
        const { booking, locks } = makeValidBookingWithLocks({
          bookingId: params.bookingId,
          customerUid: params.customerUid,
          appointmentDate: params.appointmentDate,
          appointmentTime: params.appointmentTime,
          endTime: params.endTime,
          startMinutes: params.startMinutes,
          endMinutes: params.startMinutes + params.totalDurationMinutes,
          totalDurationMinutes: params.totalDurationMinutes,
        });
        assert.equal(locks.length, params.expectedLockCount);
        const batch = db.batch();
        batch.set(db.collection('bookings').doc(params.bookingId), booking);
        for (const l of locks) {
          batch.set(db.collection('slotLocks').doc(l.lockId), l.data);
        }
        await assertSucceeds(batch.commit());
        return locks;
      }

      // 30-min (1 lock), 45-min (2 locks), 60-min (2 locks), 120-min (4 locks), 240-min (8 locks)
      await commitBooking({
        bookingId: 'bk-dur-30',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: '2026-11-26',
        appointmentTime: '09:00',
        endTime: '09:30',
        startMinutes: 540,
        totalDurationMinutes: 30,
        expectedLockCount: 1,
      });

      await commitBooking({
        bookingId: 'bk-dur-45',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: '2026-11-26',
        appointmentTime: '09:30',
        endTime: '10:15',
        startMinutes: 570,
        totalDurationMinutes: 45,
        expectedLockCount: 2,
      });

      const locks60 = await commitBooking({
        bookingId: 'bk-dur-60',
        customerUid: UID_CUSTOMER_2,
        appointmentDate: '2026-11-26',
        appointmentTime: '10:30',
        endTime: '11:30',
        startMinutes: 630,
        totalDurationMinutes: 60,
        expectedLockCount: 2,
      });

      await commitBooking({
        bookingId: 'bk-dur-120',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: '2026-11-26',
        appointmentTime: '12:00',
        endTime: '14:00',
        startMinutes: 720,
        totalDurationMinutes: 120,
        expectedLockCount: 4,
      });

      // Worst-case 240-minute booking: 1 booking + 8 slotLocks (9 writes, 17 doc accesses <= 20)
      const locks240 = await commitBooking({
        bookingId: 'bk-dur-240',
        customerUid: UID_CUSTOMER_1,
        appointmentDate: '2026-11-26',
        appointmentTime: '15:00',
        endTime: '19:00',
        startMinutes: 900,
        totalDurationMinutes: 240,
        expectedLockCount: 8,
      });

      // Worst-case 240-minute atomic cancellation: 1 booking update + 8 slotLock deletes
      const cancel240Batch = c1Db.batch();
      cancel240Batch.update(c1Db.collection('bookings').doc('bk-dur-240'), {
        status: 'cancelled',
        updatedAt: serverTs(),
      });
      for (const l of locks240) {
        cancel240Batch.delete(c1Db.collection('slotLocks').doc(l.lockId));
      }
      await assertSucceeds(cancel240Batch.commit());

      // Security invariant: cannot attach a rogue extra slotLock to an existing older booking
      const rogueBucket = 23; // 11:30 bucket outside bk-dur-60 (buckets 21..22)
      const rogueLockId = `${SALON_APPROVED_ID}__${STAFF_ACTIVE_ID}__2026-11-26__b${rogueBucket}`;
      await assertDeniedWithoutBudgetError(
        c2Db.collection('slotLocks').doc(rogueLockId).set({
          ...locks60[0].data,
          id: rogueLockId,
          bucketIndex: rogueBucket,
          createdAt: serverTs(),
        }),
        'rogue extra slotLock on existing booking'
      );

      // Security invariant: 240-min booking missing 1 of 8 slotLocks MUST fail
      const incomplete240 = makeValidBookingWithLocks({
        bookingId: 'bk-dur-240-missing-lock',
        customerUid: UID_CUSTOMER_2,
        appointmentDate: '2026-11-27',
        appointmentTime: '10:00',
        endTime: '14:00',
        startMinutes: 600,
        endMinutes: 840,
        totalDurationMinutes: 240,
      });
      const partial240Batch = c2Db.batch();
      partial240Batch.set(
        c2Db.collection('bookings').doc('bk-dur-240-missing-lock'),
        incomplete240.booking
      );
      for (const l of incomplete240.locks.slice(0, 7)) {
        partial240Batch.set(
          c2Db.collection('slotLocks').doc(l.lockId),
          l.data
        );
      }
      await assertDeniedWithoutBudgetError(
        partial240Batch.commit(),
        'incomplete 240-min batch missing 8th lock'
      );

      // Security invariant: same-batch booking + extra out-of-range slotLock MUST fail
      const extraLockBk = makeValidBookingWithLocks({
        bookingId: 'bk-dur-60-extra-lock',
        customerUid: UID_CUSTOMER_2,
        appointmentDate: '2026-11-28',
        appointmentTime: '10:00',
        endTime: '11:00',
        startMinutes: 600,
        endMinutes: 660,
        totalDurationMinutes: 60,
      });
      const extraBucket = 22; // 11:00 bucket outside 10:00-11:00 (buckets 20..21)
      const extraLockId = `${SALON_APPROVED_ID}__${STAFF_ACTIVE_ID}__2026-11-28__b${extraBucket}`;
      const extraBatch = c2Db.batch();
      extraBatch.set(
        c2Db.collection('bookings').doc('bk-dur-60-extra-lock'),
        extraLockBk.booking
      );
      for (const l of extraLockBk.locks) {
        extraBatch.set(c2Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      extraBatch.set(c2Db.collection('slotLocks').doc(extraLockId), {
        ...extraLockBk.locks[0].data,
        id: extraLockId,
        bucketIndex: extraBucket,
      });
      await assertDeniedWithoutBudgetError(
        extraBatch.commit(),
        'same-batch extra out-of-range slotLock'
      );

      // Security invariant: tampered slotLock metadata (forged salonOwnerId) MUST fail
      const tamperedLockBk = makeValidBookingWithLocks({
        bookingId: 'bk-dur-60-tampered-lock',
        customerUid: UID_CUSTOMER_2,
        appointmentDate: '2026-11-29',
        appointmentTime: '10:00',
        endTime: '11:00',
        startMinutes: 600,
        endMinutes: 660,
        totalDurationMinutes: 60,
      });
      const tamperedBatch = c2Db.batch();
      tamperedBatch.set(
        c2Db.collection('bookings').doc('bk-dur-60-tampered-lock'),
        tamperedLockBk.booking
      );
      for (const [idx, l] of tamperedLockBk.locks.entries()) {
        tamperedBatch.set(
          c2Db.collection('slotLocks').doc(l.lockId),
          idx === 0 ? { ...l.data, salonOwnerId: UID_OWNER_B } : l.data
        );
      }
      await assertDeniedWithoutBudgetError(
        tamperedBatch.commit(),
        'tampered slotLock salonOwnerId parity check'
      );
    });
  });

  describe('Section B: UNRESOLVED Vulnerabilities in Current Rules (PHASE 3B REQUIRED — Expected assertFails Failures)', () => {
    it('[UNRESOLVED VULNERABILITY #1] rejects forged service price (e.g. 1 AZN for a 50 AZN service)', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const forgedPrice = makeValidBookingWithLocks({
        bookingId: 'bk-forged-price',
        customerUid: UID_CUSTOMER_1,
        serviceIds: [SRV_60_ID],
        totalDurationMinutes: 60,
        totalPriceAzn: 1, // Real service price is 50 AZN!
      });
      const batch = c1Db.batch();
      batch.set(
        c1Db.collection('bookings').doc('bk-forged-price'),
        forgedPrice.booking
      );
      for (const l of forgedPrice.locks) {
        batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      // Secure rules MUST deny forged price; current rules allow 1..10000 because servicesById is not enforced yet.
      await assertFails(batch.commit());
    });

    it('[UNRESOLVED VULNERABILITY #2] rejects forged service duration (e.g. 30 min booked for a 60 min service)', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const forgedDuration = makeValidBookingWithLocks({
        bookingId: 'bk-forged-duration',
        customerUid: UID_CUSTOMER_1,
        serviceIds: [SRV_60_ID],
        appointmentTime: '10:00',
        endTime: '10:30',
        startMinutes: 600,
        endMinutes: 630,
        totalDurationMinutes: 30, // Real service duration is 60 min!
        totalPriceAzn: 50,
      });
      const batch = c1Db.batch();
      batch.set(
        c1Db.collection('bookings').doc('bk-forged-duration'),
        forgedDuration.booking
      );
      for (const l of forgedDuration.locks) {
        batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertFails(batch.commit());
    });

    it('[UNRESOLVED VULNERABILITY #3] rejects booking assigned to an inactive staff member', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const inactiveStaffBk = makeValidBookingWithLocks({
        bookingId: 'bk-inactive-staff',
        customerUid: UID_CUSTOMER_1,
        staffId: STAFF_INACTIVE_ID, // isActive === false!
      });
      const batch = c1Db.batch();
      batch.set(
        c1Db.collection('bookings').doc('bk-inactive-staff'),
        inactiveStaffBk.booking
      );
      for (const l of inactiveStaffBk.locks) {
        batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertFails(batch.commit());
    });

    it('[UNRESOLVED VULNERABILITY #3b] rejects booking assigned to a nonexistent staff member', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const ghostStaffBk = makeValidBookingWithLocks({
        bookingId: 'bk-ghost-staff',
        customerUid: UID_CUSTOMER_1,
        staffId: 'staff-does-not-exist',
      });
      const batch = c1Db.batch();
      batch.set(
        c1Db.collection('bookings').doc('bk-ghost-staff'),
        ghostStaffBk.booking
      );
      for (const l of ghostStaffBk.locks) {
        batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertFails(batch.commit());
    });

    it('[UNRESOLVED VULNERABILITY #4] rejects booking referencing nonexistent or inactive service IDs', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const invalidServiceBk = makeValidBookingWithLocks({
        bookingId: 'bk-invalid-service',
        customerUid: UID_CUSTOMER_1,
        serviceIds: ['srv-does-not-exist', SRV_INACTIVE_ID],
      });
      const batch = c1Db.batch();
      batch.set(
        c1Db.collection('bookings').doc('bk-invalid-service'),
        invalidServiceBk.booking
      );
      for (const l of invalidServiceBk.locks) {
        batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertFails(batch.commit());
    });

    it('[UNRESOLVED VULNERABILITY #5] rejects booking outside staff working hours (e.g. 03:00–04:00 or during break)', async () => {
      const c1Db = authedDb(UID_CUSTOMER_1, true);
      const afterHoursBk = makeValidBookingWithLocks({
        bookingId: 'bk-outside-hours',
        customerUid: UID_CUSTOMER_1,
        appointmentTime: '03:00',
        endTime: '04:00',
        startMinutes: 180,
        endMinutes: 240,
        totalDurationMinutes: 60,
      });
      const batch = c1Db.batch();
      batch.set(
        c1Db.collection('bookings').doc('bk-outside-hours'),
        afterHoursBk.booking
      );
      for (const l of afterHoursBk.locks) {
        batch.set(c1Db.collection('slotLocks').doc(l.lockId), l.data);
      }
      await assertFails(batch.commit());
    });
  });
});
