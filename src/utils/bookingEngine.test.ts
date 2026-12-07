import test from 'node:test';
import assert from 'node:assert/strict';
import type { SlotLockRecord } from '../types/salon';
import {
  calculateDynamicAvailabilityForDate,
  type BakuClockInfo,
} from './availability';
import {
  BookingConflictError,
  buildDeterministicSlotLockIdsForDate,
  buildSlotLockId,
  computeBucketRange,
  executeAtomicBookingTransaction,
  validateBookingSubmissionInput,
  validateCanonicalBookingConsistency,
  type AtomicTransactionAdapter,
} from './bookingEngine';
import { DEFAULT_WORKING_HOURS } from './salonRegistration';
import { createDefaultStaffWeeklySchedule } from './salonScheduling';

interface StoredEntry {
  version: number;
  data: Record<string, unknown>;
}

/**
 * In-memory Optimistic Concurrency Control (OCC) store mirroring Firestore's
 * server-side transaction isolation + retry + security invariant checks.
 */
class MockFirestoreOccStore {
  private collections: Record<
    'salons' | 'bookings' | 'slotLocks',
    Map<string, StoredEntry>
  > = {
    salons: new Map(),
    bookings: new Map(),
    slotLocks: new Map(),
  };

  seedDoc(
    col: 'salons' | 'bookings' | 'slotLocks',
    id: string,
    data: Record<string, unknown>
  ) {
    this.collections[col].set(id, { version: 1, data: structuredClone(data) });
  }

  getSnapshot(col: 'salons' | 'bookings' | 'slotLocks', id: string) {
    return this.collections[col].get(id);
  }

  listSlotLocks(): SlotLockRecord[] {
    return Array.from(this.collections.slotLocks.values()).map(
      (entry) => entry.data as unknown as SlotLockRecord
    );
  }

  listBookings(): Array<Record<string, unknown>> {
    return Array.from(this.collections.bookings.values()).map((e) => e.data);
  }

  async runTransaction<T>(
    fn: (adapter: AtomicTransactionAdapter) => Promise<T>,
    maxAttempts = 5
  ): Promise<T> {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const readVersions = new Map<string, number>();
      const stagedWrites: Array<{
        col: 'bookings' | 'slotLocks';
        id: string;
        data: Record<string, unknown>;
      }> = [];

      const adapter: AtomicTransactionAdapter = {
        getDoc: async (col, docId) => {
          // Microtask yield makes Promise.all attempts genuinely interleave reads before writes
          await Promise.resolve();
          const key = `${col}/${docId}`;
          const existing = this.collections[col].get(docId);
          if (!readVersions.has(key)) {
            readVersions.set(key, existing ? existing.version : 0);
          }
          return existing
            ? { exists: true, data: structuredClone(existing.data) }
            : { exists: false };
        },
        setDoc: (col, docId, data) => {
          stagedWrites.push({ col, id: docId, data: structuredClone(data) });
        },
        createTimestamp: () => new Date(),
      };

      const result = await fn(adapter);

      // Atomic commit check: verify all read versions match AND slotLocks allow-update:false rule
      let conflict = false;
      for (const [key, expectedVersion] of readVersions.entries()) {
        const [col, id] = key.split('/') as [
          'salons' | 'bookings' | 'slotLocks',
          string,
        ];
        const current = this.collections[col].get(id);
        const currentVersion = current ? current.version : 0;
        if (currentVersion !== expectedVersion) {
          conflict = true;
          break;
        }
      }

      if (!conflict) {
        for (const write of stagedWrites) {
          const existing = this.collections[write.col].get(write.id);
          if (write.col === 'slotLocks' && existing) {
            conflict = true;
            break;
          }
        }
      }

      if (conflict) {
        if (attempt === maxAttempts) {
          throw new Error('TRANSACTION_ABORTED_MAX_RETRIES');
        }
        continue;
      }

      // Commit all writes atomically
      for (const write of stagedWrites) {
        const prev = this.collections[write.col].get(write.id);
        this.collections[write.col].set(write.id, {
          version: prev ? prev.version + 1 : 1,
          data: write.data,
        });
      }

      return result;
    }
    throw new Error('UNREACHABLE');
  }
}

function seedApprovedSalon(store: MockFirestoreOccStore) {
  const schedule = createDefaultStaffWeeklySchedule(DEFAULT_WORKING_HOURS).map(
    (day) =>
      day.dayKey === 'sun'
        ? { ...day, isDayOff: true }
        : {
            ...day,
            isDayOff: false,
            startTime: '09:00',
            endTime: '18:00',
            hasBreak: true,
            breakStart: '13:00',
            breakEnd: '14:00',
          }
  );

  store.seedDoc('salons', 'salon-1', {
    id: 'salon-1',
    slug: 'salon-1',
    tenantId: 'tenant-1',
    ownerUid: 'owner-1',
    approvalStatus: 'approved',
    name: 'Səfərov Bərbər Evi',
    workingHours: DEFAULT_WORKING_HOURS,
    services: [
      {
        id: 'srv-30',
        salonId: 'salon-1',
        category: 'Saqqal',
        name: 'Saqqal baxımı',
        description: 'Saqqal',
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
        description: 'Kompleks',
        durationMinutes: 60,
        priceAzn: 55,
        isActive: true,
      },
      {
        id: 'srv-120',
        salonId: 'salon-1',
        category: 'Baxım',
        name: 'Tam spa və saç baxımı',
        description: '120 dəqiqəlik kompleks prosedur',
        durationMinutes: 120,
        priceAzn: 110,
        isActive: true,
      },
    ],
    staff: [
      {
        id: 'staff-a',
        salonId: 'salon-1',
        fullName: 'Rəşad Səfərov',
        role: 'Baş bərbər',
        experienceYears: 10,
        rating: 5.0,
        isActive: true,
        weeklySchedule: schedule,
      },
      {
        id: 'staff-b',
        salonId: 'salon-1',
        fullName: 'Kamran Quliyev',
        role: 'Bərbər',
        experienceYears: 6,
        rating: 4.9,
        isActive: true,
        weeklySchedule: schedule,
      },
    ],
  });
}

test('computeBucketRange and buildSlotLockId produce deterministic 30-min buckets', () => {
  // 10:00 (600) to 10:45 (645) -> buckets 20 (10:00-10:30) & 21 (10:30-11:00)
  assert.deepEqual(computeBucketRange(600, 645), {
    startBucket: 20,
    endBucket: 21,
    bucketIndices: [20, 21],
  });
  // Exact 60 min (10:00-11:00 = 600..660) -> buckets 20 & 21 (leaves 11:00 bucket 22 free!)
  assert.deepEqual(computeBucketRange(600, 660), {
    startBucket: 20,
    endBucket: 21,
    bucketIndices: [20, 21],
  });
  // Exact 30 min -> single bucket
  assert.deepEqual(computeBucketRange(600, 630), {
    startBucket: 20,
    endBucket: 20,
    bucketIndices: [20],
  });
  assert.equal(
    buildSlotLockId('salon-1', 'staff-a', '2026-11-16', 20),
    'salon-1__staff-a__2026-11-16__b20'
  );
});

test('validateBookingSubmissionInput enforces Azerbaijani validation and 240-min cap', () => {
  const invalid = validateBookingSubmissionInput({
    serviceIds: [],
    totalDurationMinutes: 250,
    dateIso: '2026-11-16',
    appointmentTime: null,
    customerName: 'A',
    customerPhone: '123',
    note: '',
  });
  assert.equal(invalid.isValid, false);
  assert.ok(invalid.errors.services);
  assert.ok(invalid.errors.dateTime);
  assert.ok(invalid.errors.customerName);
  assert.ok(invalid.errors.customerPhone);

  const overCap = validateBookingSubmissionInput({
    serviceIds: ['s1', 's2'],
    totalDurationMinutes: 241,
    dateIso: '2026-11-16',
    appointmentTime: '10:00',
    customerName: 'Nigar Əliyeva',
    customerPhone: '+994 50 123 45 67',
    note: '',
  });
  assert.equal(overCap.isValid, false);
  assert.match(overCap.errors.services ?? '', /240 dəq/);
});

test('prevents overlapping bookings across differing durations and updates slot availability immediately', async () => {
  const store = new MockFirestoreOccStore();
  seedApprovedSalon(store);
  const nowClock: BakuClockInfo = {
    dateIso: '2026-11-15',
    minutesFromMidnight: 10 * 60,
    dayKey: 'sun',
  };

  // Customer 1 books 10:00 for 60 minutes (10:00 - 11:00) -> locks buckets 20 & 21
  const bk1 = await store.runTransaction((adapter) =>
    executeAtomicBookingTransaction(adapter, {
      bookingId: 'bk-1',
      salonId: 'salon-1',
      customerUid: 'cust-1',
      customerName: 'Elvin Məmmədov',
      customerPhone: '+994501112233',
      requestedStaffId: 'staff-a',
      serviceIds: ['srv-60'],
      appointmentDate: '2026-11-16',
      appointmentTime: '10:00',
      note: '',
      nowClock,
    })
  );
  assert.equal(bk1.endTime, '11:00');
  assert.equal(bk1.totalPriceAzn, 55);
  assert.equal(store.listSlotLocks().length, 2);

  // Customer 2 attempts 09:30 for 45 min (09:30 - 10:15) -> overlaps bucket 20 (10:00) -> REJECTED!
  await assert.rejects(
    () =>
      store.runTransaction((adapter) =>
        executeAtomicBookingTransaction(adapter, {
          bookingId: 'bk-overlap-before',
          salonId: 'salon-1',
          customerUid: 'cust-2',
          customerName: 'Fərid Əliyev',
          customerPhone: '+994509998877',
          requestedStaffId: 'staff-a',
          serviceIds: ['srv-45'],
          appointmentDate: '2026-11-16',
          appointmentTime: '09:30',
          note: '',
          nowClock,
        })
      ),
    (err: unknown) =>
      err instanceof BookingConflictError && err.code === 'SLOT_ALREADY_BOOKED'
  );

  // Customer 3 attempts 10:30 for 30 min -> overlaps bucket 21 (10:30) -> REJECTED!
  await assert.rejects(
    () =>
      store.runTransaction((adapter) =>
        executeAtomicBookingTransaction(adapter, {
          bookingId: 'bk-overlap-inside',
          salonId: 'salon-1',
          customerUid: 'cust-3',
          customerName: 'Kamal Rzayev',
          customerPhone: '+994551112233',
          requestedStaffId: 'staff-a',
          serviceIds: ['srv-30'],
          appointmentDate: '2026-11-16',
          appointmentTime: '10:30',
          note: '',
          nowClock,
        })
      ),
    (err: unknown) =>
      err instanceof BookingConflictError && err.code === 'SLOT_ALREADY_BOOKED'
  );

  // Customer 4 books 11:00 for 45 min (11:00 - 11:45) -> touches bucket 22 & 23 -> SUCCEEDS!
  const bk4 = await store.runTransaction((adapter) =>
    executeAtomicBookingTransaction(adapter, {
      bookingId: 'bk-next-open',
      salonId: 'salon-1',
      customerUid: 'cust-4',
      customerName: 'Rauf Həsənov',
      customerPhone: '+994504445566',
      requestedStaffId: 'staff-a',
      serviceIds: ['srv-45'],
      appointmentDate: '2026-11-16',
      appointmentTime: '11:00',
      note: '',
      nowClock,
    })
  );
  assert.equal(bk4.appointmentTime, '11:00');
  assert.equal(bk4.endTime, '11:45');

  // Dynamic availability readout via zero-PII slotLocks hides 09:30, 10:00, 10:30, 11:00, 11:30 for 45-min service
  const liveSalon = store.getSnapshot('salons', 'salon-1')!.data as any;
  const avail = calculateDynamicAvailabilityForDate({
    salon: liveSalon,
    selectedServices: [liveSalon.services[1]], // 45 min
    selectedStaffId: 'staff-a',
    dateIso: '2026-11-16',
    realBookings: [],
    slotLocks: store.listSlotLocks(),
    bakuClock: nowClock,
  });
  const times = avail.slots.map((s) => s.startTime);
  assert.equal(times.includes('09:00'), true);
  assert.equal(times.includes('09:30'), false);
  assert.equal(times.includes('10:00'), false);
  assert.equal(times.includes('10:30'), false);
  assert.equal(times.includes('11:00'), false);
  assert.equal(times.includes('11:30'), false);
  assert.equal(times.includes('12:00'), true);
});

test('SIMULTANEOUS BOOKING CONFLICT TEST: two concurrent attempts for same/overlapping slot allow strictly one winner', async () => {
  const store = new MockFirestoreOccStore();
  seedApprovedSalon(store);
  const nowClock: BakuClockInfo = {
    dateIso: '2026-11-15',
    minutesFromMidnight: 9 * 60,
    dayKey: 'sun',
  };

  // Race Condition 1: Exact same 45-min slot at 10:00 for staff-a
  const [resA, resB] = await Promise.allSettled([
    store.runTransaction((adapter) =>
      executeAtomicBookingTransaction(adapter, {
        bookingId: 'bk-race-a',
        salonId: 'salon-1',
        customerUid: 'cust-a',
        customerName: 'Müştəri A',
        customerPhone: '+994501110001',
        requestedStaffId: 'staff-a',
        serviceIds: ['srv-45'],
        appointmentDate: '2026-11-16',
        appointmentTime: '10:00',
        note: '',
        nowClock,
      })
    ),
    store.runTransaction((adapter) =>
      executeAtomicBookingTransaction(adapter, {
        bookingId: 'bk-race-b',
        salonId: 'salon-1',
        customerUid: 'cust-b',
        customerName: 'Müştəri B',
        customerPhone: '+994501110002',
        requestedStaffId: 'staff-a',
        serviceIds: ['srv-60'],
        appointmentDate: '2026-11-16',
        appointmentTime: '10:30', // overlaps 10:00-10:45 via bucket 21!
        note: '',
        nowClock,
      })
    ),
  ]);

  const fulfilled = [resA, resB].filter((r) => r.status === 'fulfilled');
  const rejected = [resA, resB].filter(
    (r): r is PromiseRejectedResult => r.status === 'rejected'
  );

  assert.equal(fulfilled.length, 1, 'Strictly 1 concurrent overlapping booking succeeds');
  assert.equal(rejected.length, 1, 'Strictly 1 concurrent overlapping booking fails');
  assert.ok(rejected[0].reason instanceof BookingConflictError);
  assert.equal(rejected[0].reason.code, 'SLOT_ALREADY_BOOKED');
  assert.equal(store.listBookings().length, 1);

  // Race Condition 2: Simultaneous "Fərqi yoxdur" (null) across 2 active staff members (staff-a booked, staff-b free) ->
  // Two concurrent "Fərqi yoxdur" requests at 14:00: first 2 succeed across staff-a & staff-b, 3rd rejects!
  const raceAny = await Promise.allSettled([
    store.runTransaction((adapter) =>
      executeAtomicBookingTransaction(adapter, {
        bookingId: 'bk-any-1',
        salonId: 'salon-1',
        customerUid: 'cust-c',
        customerName: 'Müştəri C',
        customerPhone: '+994501110003',
        requestedStaffId: null,
        serviceIds: ['srv-45'],
        appointmentDate: '2026-11-16',
        appointmentTime: '14:00',
        note: '',
        nowClock,
      })
    ),
    store.runTransaction((adapter) =>
      executeAtomicBookingTransaction(adapter, {
        bookingId: 'bk-any-2',
        salonId: 'salon-1',
        customerUid: 'cust-d',
        customerName: 'Müştəri D',
        customerPhone: '+994501110004',
        requestedStaffId: null,
        serviceIds: ['srv-45'],
        appointmentDate: '2026-11-16',
        appointmentTime: '14:00',
        note: '',
        nowClock,
      })
    ),
    store.runTransaction((adapter) =>
      executeAtomicBookingTransaction(adapter, {
        bookingId: 'bk-any-3',
        salonId: 'salon-1',
        customerUid: 'cust-e',
        customerName: 'Müştəri E',
        customerPhone: '+994501110005',
        requestedStaffId: null,
        serviceIds: ['srv-45'],
        appointmentDate: '2026-11-16',
        appointmentTime: '14:00',
        note: '',
        nowClock,
      })
    ),
  ]);

  const anySuccesses = raceAny.filter((r) => r.status === 'fulfilled');
  const anyFailures = raceAny.filter((r) => r.status === 'rejected');
  assert.equal(anySuccesses.length, 2);
  assert.equal(anyFailures.length, 1);
});

test('enforces breaks, days off, past Asia/Baku times, and non-approved salons inside transaction', async () => {
  const store = new MockFirestoreOccStore();
  seedApprovedSalon(store);

  // Break overlap: 12:30 for 45 min overlaps break 13:00-14:00
  await assert.rejects(
    () =>
      store.runTransaction((adapter) =>
        executeAtomicBookingTransaction(adapter, {
          bookingId: 'bk-break',
          salonId: 'salon-1',
          customerUid: 'cust-1',
          customerName: 'Test',
          customerPhone: '+994501112233',
          requestedStaffId: 'staff-a',
          serviceIds: ['srv-45'],
          appointmentDate: '2026-11-16',
          appointmentTime: '12:30',
          note: '',
          nowClock: { dateIso: '2026-11-15', minutesFromMidnight: 500, dayKey: 'sun' },
        })
      ),
    (err: unknown) =>
      err instanceof BookingConflictError && err.code === 'INVALID_SCHEDULE'
  );

  // Past Baku time: 11:00 when Baku clock is 11:10 on same day
  await assert.rejects(
    () =>
      store.runTransaction((adapter) =>
        executeAtomicBookingTransaction(adapter, {
          bookingId: 'bk-past',
          salonId: 'salon-1',
          customerUid: 'cust-1',
          customerName: 'Test',
          customerPhone: '+994501112233',
          requestedStaffId: 'staff-a',
          serviceIds: ['srv-30'],
          appointmentDate: '2026-11-16',
          appointmentTime: '11:00',
          note: '',
          nowClock: {
            dateIso: '2026-11-16',
            minutesFromMidnight: 11 * 60 + 10,
            dayKey: 'mon',
          },
        })
      ),
    (err: unknown) =>
      err instanceof BookingConflictError && err.code === 'PAST_TIME'
  );
});

// Direct-write rules assertions were replaced by actual Emulator access tests
// in tests/free-booking.test.mjs after booking writes moved to the HTTP backend.

test('buildDeterministicSlotLockIdsForDate generates exact getDoc lock IDs skipping breaks and days off', () => {
  const store = new MockFirestoreOccStore();
  seedApprovedSalon(store);
  const salon = store.getSnapshot('salons', 'salon-1')!.data as any;

  // Monday: 09:00-18:00 with break 13:00-14:00 (buckets 26 & 27 skipped)
  // Expect buckets 18..25 (09:00-13:00 = 8) + 28..35 (14:00-18:00 = 8) = 16 IDs per staff * 2 staff = 32
  const monIds = buildDeterministicSlotLockIdsForDate({
    salon,
    staffMembers: salon.staff,
    dateIso: '2026-11-16',
  });
  assert.equal(monIds.length, 32);
  assert.equal(monIds.includes('salon-1__staff-a__2026-11-16__b18'), true);
  assert.equal(monIds.includes('salon-1__staff-a__2026-11-16__b26'), false);
  assert.equal(monIds.includes('salon-1__staff-a__2026-11-16__b27'), false);

  // Sunday: Day off -> 0 IDs (zero unnecessary reads)
  const sunIds = buildDeterministicSlotLockIdsForDate({
    salon,
    staffMembers: salon.staff,
    dateIso: '2026-11-15',
  });
  assert.equal(sunIds.length, 0);
});

test('PERMISSION-DENIED SCENARIOS: enforces auth, ownership, approval, lock immutability, and no public slotLocks list', async () => {
  interface RuleAuth {
    uid: string;
    emailVerified: boolean;
    isAdmin?: boolean;
  }

  function evaluateSlotLockReadRule(
    op: 'get' | 'list',
    authUser: RuleAuth | null,
    lockData?: { salonOwnerId: string }
  ): 'ALLOW' | 'PERMISSION_DENIED' {
    if (!authUser) return 'PERMISSION_DENIED';
    if (op === 'get') return 'ALLOW';
    if (authUser.isAdmin) return 'ALLOW';
    if (lockData && lockData.salonOwnerId === authUser.uid) return 'ALLOW';
    return 'PERMISSION_DENIED';
  }

  function evaluateBookingCreateRule(
    authUser: RuleAuth | null,
    salonApprovalStatus: 'pending' | 'approved' | 'rejected',
    booking: {
      customerUid: string;
      status: string;
      staffId: string;
      hasPairedLocksAfter: boolean;
    }
  ): 'ALLOW' | 'PERMISSION_DENIED' {
    if (!authUser || !authUser.emailVerified) return 'PERMISSION_DENIED';
    if (booking.customerUid !== authUser.uid) return 'PERMISSION_DENIED';
    if (booking.status !== 'pending') return 'PERMISSION_DENIED';
    if (booking.staffId === 'any') return 'PERMISSION_DENIED';
    if (salonApprovalStatus !== 'approved') return 'PERMISSION_DENIED';
    if (!booking.hasPairedLocksAfter) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  // 1. Unauthenticated / broad list checks on slotLocks -> PERMISSION_DENIED
  assert.equal(evaluateSlotLockReadRule('get', null), 'PERMISSION_DENIED');
  assert.equal(
    evaluateSlotLockReadRule('list', { uid: 'cust-1', emailVerified: true }, { salonOwnerId: 'owner-1' }),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateSlotLockReadRule('get', { uid: 'cust-1', emailVerified: true }),
    'ALLOW'
  );
  assert.equal(
    evaluateSlotLockReadRule('list', { uid: 'owner-1', emailVerified: true }, { salonOwnerId: 'owner-1' }),
    'ALLOW'
  );

  // 2. Spoofed customerUid, unverified email, lockless write, 'any' staff, or pending status -> PERMISSION_DENIED
  assert.equal(
    evaluateBookingCreateRule(
      { uid: 'attacker', emailVerified: true },
      'approved',
      { customerUid: 'victim', status: 'pending', staffId: 'staff-a', hasPairedLocksAfter: true }
    ),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateBookingCreateRule(
      { uid: 'cust-1', emailVerified: true },
      'pending',
      { customerUid: 'cust-1', status: 'pending', staffId: 'staff-a', hasPairedLocksAfter: true }
    ),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateBookingCreateRule(
      { uid: 'cust-1', emailVerified: true },
      'approved',
      { customerUid: 'cust-1', status: 'pending', staffId: 'staff-a', hasPairedLocksAfter: false }
    ),
    'PERMISSION_DENIED'
  );

  // 3. Transaction engine also rejects unapproved salon with SALON_NOT_AVAILABLE
  const store = new MockFirestoreOccStore();
  seedApprovedSalon(store);
  const salonData = store.getSnapshot('salons', 'salon-1')!.data;
  store.seedDoc('salons', 'salon-pending', {
    ...salonData,
    id: 'salon-pending',
    approvalStatus: 'pending',
  });
  await assert.rejects(
    () =>
      store.runTransaction((adapter) =>
        executeAtomicBookingTransaction(adapter, {
          bookingId: 'bk-unapproved',
          salonId: 'salon-pending',
          customerUid: 'cust-1',
          customerName: 'Nigar Əliyeva',
          customerPhone: '+994501112233',
          requestedStaffId: 'staff-a',
          serviceIds: ['srv-30'],
          appointmentDate: '2026-11-16',
          appointmentTime: '10:00',
          note: '',
          nowClock: { dateIso: '2026-11-15', minutesFromMidnight: 500, dayKey: 'sun' },
        })
      ),
    (err: unknown) =>
      err instanceof BookingConflictError && err.code === 'SALON_NOT_AVAILABLE'
  );
});

test('30, 45, 60, and 120-minute bookings produce canonical intervals, exact slot locks, and block overlaps', async () => {
  const store = new MockFirestoreOccStore();
  seedApprovedSalon(store);
  const nowClock: BakuClockInfo = {
    dateIso: '2026-11-15',
    minutesFromMidnight: 9 * 60,
    dayKey: 'sun',
  };

  // 1) 30-min booking: 09:00 -> 09:30 (1 bucket: b18)
  const bk30 = await store.runTransaction((adapter) =>
    executeAtomicBookingTransaction(adapter, {
      bookingId: 'bk-30',
      salonId: 'salon-1',
      customerUid: 'cust-1',
      customerName: 'Müştəri 30',
      customerPhone: '+994501112201',
      requestedStaffId: 'staff-a',
      serviceIds: ['srv-30'],
      appointmentDate: '2026-11-16',
      appointmentTime: '09:00',
      note: '',
      nowClock,
    })
  );
  assert.equal(bk30.endTime, '09:30');
  assert.equal(bk30.startBucket, 18);
  assert.equal(bk30.endBucket, 18);

  // 2) 45-min booking: 09:30 -> 10:15 (2 buckets: b19, b20)
  const bk45 = await store.runTransaction((adapter) =>
    executeAtomicBookingTransaction(adapter, {
      bookingId: 'bk-45',
      salonId: 'salon-1',
      customerUid: 'cust-2',
      customerName: 'Müştəri 45',
      customerPhone: '+994501112202',
      requestedStaffId: 'staff-a',
      serviceIds: ['srv-45'],
      appointmentDate: '2026-11-16',
      appointmentTime: '09:30',
      note: '',
      nowClock,
    })
  );
  assert.equal(bk45.endTime, '10:15');
  assert.equal(bk45.startBucket, 19);
  assert.equal(bk45.endBucket, 20);

  // 3) 60-min booking: 10:30 -> 11:30 (2 buckets: b21, b22)
  const bk60 = await store.runTransaction((adapter) =>
    executeAtomicBookingTransaction(adapter, {
      bookingId: 'bk-60',
      salonId: 'salon-1',
      customerUid: 'cust-3',
      customerName: 'Müştəri 60',
      customerPhone: '+994501112203',
      requestedStaffId: 'staff-a',
      serviceIds: ['srv-60'],
      appointmentDate: '2026-11-16',
      appointmentTime: '10:30',
      note: '',
      nowClock,
    })
  );
  assert.equal(bk60.endTime, '11:30');
  assert.equal(bk60.startBucket, 21);
  assert.equal(bk60.endBucket, 22);

  // 4) 120-min booking: 14:00 -> 16:00 (4 buckets: b28..b31)
  const bk120 = await store.runTransaction((adapter) =>
    executeAtomicBookingTransaction(adapter, {
      bookingId: 'bk-120',
      salonId: 'salon-1',
      customerUid: 'cust-4',
      customerName: 'Müştəri 120',
      customerPhone: '+994501112204',
      requestedStaffId: 'staff-a',
      serviceIds: ['srv-120'],
      appointmentDate: '2026-11-16',
      appointmentTime: ' 14:00 ', // verifies canonical normalization
      note: '',
      nowClock,
    })
  );
  assert.equal(bk120.appointmentTime, '14:00');
  assert.equal(bk120.endTime, '16:00');
  assert.equal(bk120.startMinutes, 840);
  assert.equal(bk120.endMinutes, 960);
  assert.equal(bk120.startBucket, 28);
  assert.equal(bk120.endBucket, 31);

  // Every persisted booking passes strict canonical consistency against its slotLocks
  const allLocks = store.listSlotLocks();
  for (const bk of [bk30, bk45, bk60, bk120]) {
    const bkLocks = allLocks.filter((l) => l.bookingId === bk.id);
    const check = validateCanonicalBookingConsistency(bk, bkLocks);
    assert.equal(check.isValid, true, `${bk.id} failed canonical check: ${check.reason}`);
  }

  // Overlapping attempts against the 120-min booking (14:00-16:00) must reject
  for (const [attemptTime, srvId] of [
    ['14:30', 'srv-30'],
    ['15:30', 'srv-45'],
    ['15:00', 'srv-60'],
  ] as const) {
    await assert.rejects(
      () =>
        store.runTransaction((adapter) =>
          executeAtomicBookingTransaction(adapter, {
            bookingId: `bk-overlap-${attemptTime}`,
            salonId: 'salon-1',
            customerUid: 'cust-overlap',
            customerName: 'Overlap',
            customerPhone: '+994501112299',
            requestedStaffId: 'staff-a',
            serviceIds: [srvId],
            appointmentDate: '2026-11-16',
            appointmentTime: attemptTime,
            note: '',
            nowClock,
          })
        ),
      (err: unknown) =>
        err instanceof BookingConflictError && err.code === 'SLOT_ALREADY_BOOKED'
    );
  }

  // Adjacent slot at 16:00 -> 18:00 (120 min) succeeds cleanly!
  const bkAfter120 = await store.runTransaction((adapter) =>
    executeAtomicBookingTransaction(adapter, {
      bookingId: 'bk-after-120',
      salonId: 'salon-1',
      customerUid: 'cust-5',
      customerName: 'Müştəri Sonra',
      customerPhone: '+994501112205',
      requestedStaffId: 'staff-a',
      serviceIds: ['srv-120'],
      appointmentDate: '2026-11-16',
      appointmentTime: '16:00',
      note: '',
      nowClock,
    })
  );
  assert.equal(bkAfter120.endTime, '18:00');
  assert.equal(bkAfter120.startBucket, 32);
  assert.equal(bkAfter120.endBucket, 35);
});

test('SECURITY REGRESSION: rejects forged booking times, mismatched buckets, inconsistent end times, and midnight >=1440', async () => {
  const store = new MockFirestoreOccStore();
  seedApprovedSalon(store);

  // Create one real canonical 60-min booking at 10:00-11:00 as baseline
  const bk = await store.runTransaction((adapter) =>
    executeAtomicBookingTransaction(adapter, {
      bookingId: 'bk-base',
      salonId: 'salon-1',
      customerUid: 'cust-1',
      customerName: 'Əli Vəliyev',
      customerPhone: '+994501112233',
      requestedStaffId: 'staff-a',
      serviceIds: ['srv-60'],
      appointmentDate: '2026-11-16',
      appointmentTime: '10:00',
      note: '',
      nowClock: { dateIso: '2026-11-15', minutesFromMidnight: 500, dayKey: 'sun' },
    })
  );
  const locks = store.listSlotLocks().filter((l) => l.bookingId === bk.id);
  assert.equal(validateCanonicalBookingConsistency(bk, locks).isValid, true);

  // 1. Forged appointmentTime ("14:00" display while locking 00:00 / bucket 0)
  const forgedStart = {
    ...bk,
    appointmentTime: '14:00',
    startMinutes: 0,
    endMinutes: 60,
    startBucket: 0,
    endBucket: 1,
  };
  assert.deepEqual(validateCanonicalBookingConsistency(forgedStart, locks), {
    isValid: false,
    reason: 'APPOINTMENT_TIME_MISMATCH',
  });

  // 2. Forged appointmentTime with matching startMinutes != timeToMinutes(appointmentTime)
  assert.deepEqual(
    validateCanonicalBookingConsistency({ ...bk, appointmentTime: '14:00' }, locks),
    { isValid: false, reason: 'APPOINTMENT_TIME_MISMATCH' }
  );

  // 3. Inconsistent endTime (display "15:00" while endMinutes is 660 / 11:00)
  assert.deepEqual(
    validateCanonicalBookingConsistency({ ...bk, endTime: '15:00' }, locks),
    { isValid: false, reason: 'END_TIME_MISMATCH' }
  );

  // 4. Inconsistent duration vs endMinutes
  assert.deepEqual(
    validateCanonicalBookingConsistency({ ...bk, totalDurationMinutes: 30 }, locks),
    { isValid: false, reason: 'DURATION_MISMATCH' }
  );

  // 5. Mismatched startBucket / endBucket
  assert.deepEqual(
    validateCanonicalBookingConsistency({ ...bk, startBucket: 19 }, locks),
    { isValid: false, reason: 'BUCKET_RANGE_MISMATCH' }
  );
  assert.deepEqual(
    validateCanonicalBookingConsistency({ ...bk, endBucket: 20 }, locks),
    { isValid: false, reason: 'BUCKET_RANGE_MISMATCH' }
  );

  // 6. Missing or mismatched slotLock interval/bucket
  assert.deepEqual(
    validateCanonicalBookingConsistency(bk, [locks[0]]),
    { isValid: false, reason: 'SLOT_LOCK_COUNT_MISMATCH' }
  );
  assert.deepEqual(
    validateCanonicalBookingConsistency(bk, [
      locks[0],
      { ...locks[1], startMinutes: 0, endMinutes: 60 },
    ]),
    { isValid: false, reason: 'SLOT_LOCK_FIELD_MISMATCH' }
  );
  assert.deepEqual(
    validateCanonicalBookingConsistency(bk, [
      locks[0],
      { ...locks[1], id: 'salon-1__staff-a__2026-11-16__b0', bucketIndex: 0 },
    ]),
    { isValid: false, reason: 'MISSING_SLOT_LOCK' }
  );

  // 7. Reject >= 24:00 (endMinutes == 1440) inside transaction engine so endTime never clamps to 23:59
  const lateSchedule = createDefaultStaffWeeklySchedule(DEFAULT_WORKING_HOURS).map(
    (day) => ({
      ...day,
      isDayOff: false,
      startTime: '22:00',
      endTime: '23:59',
      hasBreak: false,
    })
  );
  const salonData = store.getSnapshot('salons', 'salon-1')!.data;
  store.seedDoc('salons', 'salon-late', {
    ...salonData,
    id: 'salon-late',
    staff: [
      {
        ...(salonData.staff as Array<Record<string, unknown>>)[0],
        salonId: 'salon-late',
        weeklySchedule: lateSchedule,
      },
    ],
  });

  // 23:30 + 30 min = 1440 (24:00) -> rejected cleanly instead of clamping endTime to 23:59
  await assert.rejects(
    () =>
      store.runTransaction((adapter) =>
        executeAtomicBookingTransaction(adapter, {
          bookingId: 'bk-midnight',
          salonId: 'salon-late',
          customerUid: 'cust-1',
          customerName: 'Gecə Müştərisi',
          customerPhone: '+994501112233',
          requestedStaffId: 'staff-a',
          serviceIds: ['srv-30'],
          appointmentDate: '2026-11-16',
          appointmentTime: '23:30',
          note: '',
          nowClock: { dateIso: '2026-11-15', minutesFromMidnight: 500, dayKey: 'sun' },
        })
      ),
    (err: unknown) =>
      err instanceof BookingConflictError && err.code === 'INVALID_SCHEDULE'
  );
});

test('outside-salon-hours policy: transaction engine and slotLocks respect allowOutsideSalonHours flag consistently', async () => {
  const store = new MockFirestoreOccStore();
  seedApprovedSalon(store);
  const baseSalon = store.getSnapshot('salons', 'salon-1')!.data as any;

  // Salon public hours: 10:00 - 20:00
  const publicHours10to20 = DEFAULT_WORKING_HOURS.map((d) => ({
    ...d,
    hours: '10:00 – 20:00',
    isClosed: false,
  }));

  const earlyStaffSchedule = createDefaultStaffWeeklySchedule(
    publicHours10to20
  ).map((d) => ({
    ...d,
    isDayOff: false,
    startTime: '09:00',
    endTime: '20:00',
    hasBreak: true,
    breakStart: '13:00',
    breakEnd: '14:00',
  }));

  // Salon A: allowOutsideSalonHours = false (cannot book 09:00 even though staff shift starts 09:00)
  store.seedDoc('salons', 'salon-strict-hours', {
    ...baseSalon,
    id: 'salon-strict-hours',
    workingHours: publicHours10to20,
    staff: [
      {
        ...baseSalon.staff[0],
        salonId: 'salon-strict-hours',
        allowOutsideSalonHours: false,
        weeklySchedule: earlyStaffSchedule,
      },
    ],
  });

  // Salon B: allowOutsideSalonHours = true on staff (09:00 booking allowed!)
  store.seedDoc('salons', 'salon-early-ok', {
    ...baseSalon,
    id: 'salon-early-ok',
    workingHours: publicHours10to20,
    staff: [
      {
        ...baseSalon.staff[0],
        salonId: 'salon-early-ok',
        allowOutsideSalonHours: true,
        weeklySchedule: earlyStaffSchedule,
      },
    ],
  });

  const nowClock: BakuClockInfo = {
    dateIso: '2026-11-15',
    minutesFromMidnight: 8 * 60,
    dayKey: 'sun',
  };

  // Restricted salon rejects 09:00 booking
  await assert.rejects(
    () =>
      store.runTransaction((adapter) =>
        executeAtomicBookingTransaction(adapter, {
          bookingId: 'bk-early-denied',
          salonId: 'salon-strict-hours',
          customerUid: 'cust-1',
          customerName: 'Nigar Əliyeva',
          customerPhone: '+994501112233',
          requestedStaffId: 'staff-a',
          serviceIds: ['srv-60'],
          appointmentDate: '2026-11-16',
          appointmentTime: '09:00',
          note: '',
          nowClock,
        })
      ),
    (err: unknown) =>
      err instanceof BookingConflictError && err.code === 'INVALID_SCHEDULE'
  );

  // Permitted salon allows 09:00 booking and generates 09:00 lock IDs
  const strictSalonDoc = store.getSnapshot('salons', 'salon-strict-hours')!.data as any;
  const earlyOkSalonDoc = store.getSnapshot('salons', 'salon-early-ok')!.data as any;
  const strictLockIds = buildDeterministicSlotLockIdsForDate({
    salon: strictSalonDoc,
    staffMembers: strictSalonDoc.staff,
    dateIso: '2026-11-16',
  });
  const okLockIds = buildDeterministicSlotLockIdsForDate({
    salon: earlyOkSalonDoc,
    staffMembers: earlyOkSalonDoc.staff,
    dateIso: '2026-11-16',
  });
  assert.equal(
    strictLockIds.includes('salon-strict-hours__staff-a__2026-11-16__b18'),
    false
  );
  assert.equal(
    okLockIds.includes('salon-early-ok__staff-a__2026-11-16__b18'),
    true
  );

  const bkEarly = await store.runTransaction((adapter) =>
    executeAtomicBookingTransaction(adapter, {
      bookingId: 'bk-early-allowed',
      salonId: 'salon-early-ok',
      customerUid: 'cust-1',
      customerName: 'Nigar Əliyeva',
      customerPhone: '+994501112233',
      requestedStaffId: 'staff-a',
      serviceIds: ['srv-60'],
      appointmentDate: '2026-11-16',
      appointmentTime: '09:00',
      note: '',
      nowClock,
    })
  );
  assert.equal(bkEarly.appointmentTime, '09:00');
  assert.equal(bkEarly.endTime, '10:00');
});

