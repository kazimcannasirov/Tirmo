import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Salon } from '../types/salon';
import {
  canPerformAdminApprovalAction,
  canShowAdminNavButton,
  computeAdminSummaryStats,
  filterAdminSalons,
  getAdminDecisionDialogCopy,
  getPendingSalons,
  mapUsersToAdminOverview,
} from './adminDashboard';

function makeSalon(overrides: Partial<Salon>): Salon {
  return {
    id: 'salon-1',
    slug: 'salon-1',
    tenantId: 'tenant-1',
    ownerUid: 'owner-1',
    approvalStatus: 'pending',
    salonType: 'beauty',
    isDemo: false,
    name: 'Nümunə Salon',
    category: 'cosmetology',
    categories: ['cosmetology'],
    unisex: false,
    categoryLabel: 'Gözəllik salonu',
    tagline: 'Zərif baxım',
    description: 'Bakı mərkəzində peşəkar gözəllik xidmətləri.',
    city: 'Bakı',
    district: 'Nəsimi',
    address: '28 May küçəsi 12',
    phone: '+994 50 111 22 33',
    instagramHandle: '@numune',
    rating: 0,
    reviewCount: 0,
    startingPriceAzn: 25,
    isOpenNow: true,
    todayHours: '09:00 – 20:00',
    isFeatured: false,
    coverImageKey: 'beautyStudio',
    coverImage: '',
    galleryImages: [],
    highlights: [],
    workingHours: [{ dayLabel: 'B.e', hours: '09:00 – 20:00' }],
    services: [],
    staff: [],
    reviews: [],
    availableDates: [],
    availableTimeSlots: [],
    ...overrides,
  };
}

test('computeAdminSummaryStats aggregates only real Firestore salons and user count', () => {
  const salons: Salon[] = [
    makeSalon({ id: 's1', approvalStatus: 'pending' }),
    makeSalon({ id: 's2', approvalStatus: 'approved' }),
    makeSalon({ id: 's3', approvalStatus: 'approved' }),
    makeSalon({ id: 's4', approvalStatus: 'rejected' }),
    makeSalon({ id: 'demo-1', isDemo: true, approvalStatus: 'approved' }),
  ];

  const stats = computeAdminSummaryStats(salons, 14);
  assert.deepEqual(stats, {
    totalUsers: 14,
    totalSalons: 4,
    pendingSalons: 1,
    approvedSalons: 2,
    rejectedSalons: 1,
  });
});

test('getPendingSalons and filterAdminSalons filter accurately across Azerbaijani text and status', () => {
  const salons: Salon[] = [
    makeSalon({
      id: 's1',
      name: 'Şəhər Bərbər Evi',
      city: 'Bakı',
      district: 'Səbail',
      approvalStatus: 'pending',
    }),
    makeSalon({
      id: 's2',
      name: 'Gəncə Gözəllik Mərkəzi',
      city: 'Gəncə',
      district: 'Kəpəz',
      approvalStatus: 'approved',
    }),
    makeSalon({
      id: 's3',
      name: 'Xəzər Spa',
      city: 'Sumqayıt',
      district: 'Mərkəz',
      approvalStatus: 'rejected',
    }),
    makeSalon({
      id: 'demo',
      isDemo: true,
      name: 'Demo Bərbər',
      approvalStatus: 'approved',
    }),
  ];

  assert.deepEqual(
    getPendingSalons(salons).map((s) => s.id),
    ['s1']
  );

  assert.deepEqual(
    filterAdminSalons(salons, { query: '', status: 'all' }).map((s) => s.id),
    ['s1', 's2', 's3']
  );

  assert.deepEqual(
    filterAdminSalons(salons, { query: 'gence', status: 'approved' }).map(
      (s) => s.id
    ),
    ['s2']
  );

  assert.deepEqual(
    filterAdminSalons(salons, { query: 'seher', status: 'all' }).map(
      (s) => s.id
    ),
    ['s1']
  );
});

test('mapUsersToAdminOverview exposes only non-sensitive user fields and never exposes PII', () => {
  const salons: Salon[] = [
    makeSalon({ id: 's1', ownerUid: 'uid-owner-1', approvalStatus: 'approved' }),
    makeSalon({ id: 's2', ownerUid: 'uid-owner-1', approvalStatus: 'pending' }),
  ];

  const items = mapUsersToAdminOverview(
    [
      {
        uid: 'uid-customer-1',
        displayName: 'Nigar Əliyeva',
        role: 'customer',
        createdAt: new Date(2026, 9, 5),
      },
      {
        uid: 'uid-owner-1',
        displayName: 'Elvin Səfərov',
        role: 'customer',
        createdAt: new Date(2026, 10, 12),
      },
    ],
    salons
  );

  assert.equal(items.length, 2);
  // Sorted newest first
  assert.equal(items[0].displayName, 'Elvin Səfərov');
  assert.equal(items[0].roleLabel, 'Salon sahibi');
  assert.equal(items[0].ownedSalonsCount, 2);
  assert.equal(items[0].createdAtLabel, '12 Noyabr 2026');

  assert.equal(items[1].displayName, 'Nigar Əliyeva');
  assert.equal(items[1].roleLabel, 'Müştəri');
  assert.equal(items[1].ownedSalonsCount, 0);

  for (const item of items) {
    const raw = item as unknown as Record<string, unknown>;
    assert.equal('uid' in raw, false);
    assert.equal('email' in raw, false);
    assert.equal('phone' in raw, false);
    assert.equal('photoURL' in raw, false);
  }
});

test('canPerformAdminApprovalAction and confirmation copy handle approval transitions', () => {
  assert.equal(canPerformAdminApprovalAction('pending', 'approved'), true);
  assert.equal(canPerformAdminApprovalAction('pending', 'rejected'), true);
  assert.equal(canPerformAdminApprovalAction('approved', 'approved'), false);
  assert.equal(canPerformAdminApprovalAction('approved', 'rejected'), true);
  assert.equal(canPerformAdminApprovalAction('rejected', 'rejected'), false);

  const approveCopy = getAdminDecisionDialogCopy('Atelier Bakı', 'approved');
  assert.match(approveCopy.title, /təsdiqləmək/i);
  assert.match(approveCopy.description, /Atelier Bakı/);

  const rejectCopy = getAdminDecisionDialogCopy('Atelier Bakı', 'rejected');
  assert.match(rejectCopy.title, /rədd etmək/i);
});

test('firestore.rules restricts admin privileges strictly to admins/{uid} with active == true and blocks client writes', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // Strict admins/{uid} with active == true
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/admins\/\$\(request\.auth\.uid\)\)/);
  assert.match(rules, /get\(\/databases\/\$\(database\)\/documents\/admins\/\$\(request\.auth\.uid\)\)\.data\.active == true/);

  // Must NEVER hardcode an email address for admin authorization
  assert.equal(rules.includes('6nasirov@gmail.com'), false);
  assert.equal(/request\.auth\.token\.email\s*==/.test(rules), false);

  // Admins collection forbids listing and all client writes
  assert.match(rules, /match \/admins\/\{userId\}[\s\S]*allow list: if false;/);
  assert.match(rules, /match \/admins\/\{userId\}[\s\S]*allow create, update, delete: if false;/);

  assert.match(rules, /let changed = data\.diff\(before\)\.affectedKeys\(\)/);
  assert.match(rules, /let data = request\.resource\.data/);
  assert.match(rules, /let before = resource\.data/);

  // Admin salon update strictly restricted to approvalStatus / isFeatured / scheduling fields / updatedAt
  assert.match(rules, /isAdmin\(\)\s*&&\s*changed\.hasOnly\(\[\s*'approvalStatus', 'isFeatured', 'services', 'staff',\s*'workingHours', 'startingPriceAzn', 'todayHours', 'cancellationNoticeHours', 'updatedAt'\s*\]\)/);
});

test('canShowAdminNavButton returns true ONLY for verified authenticated active admins', () => {
  assert.equal(
    canShowAdminNavButton({
      authReady: false,
      isAuthenticated: true,
      adminCheckLoading: false,
      isAdmin: true,
    }),
    false
  );
  assert.equal(
    canShowAdminNavButton({
      authReady: true,
      isAuthenticated: false,
      adminCheckLoading: false,
      isAdmin: true,
    }),
    false
  );
  assert.equal(
    canShowAdminNavButton({
      authReady: true,
      isAuthenticated: true,
      adminCheckLoading: true,
      isAdmin: true,
    }),
    false
  );
  assert.equal(
    canShowAdminNavButton({
      authReady: true,
      isAuthenticated: true,
      adminCheckLoading: false,
      isAdmin: false,
    }),
    false
  );
  assert.equal(
    canShowAdminNavButton({
      authReady: true,
      isAuthenticated: true,
      adminCheckLoading: false,
      isAdmin: true,
    }),
    true
  );
});
