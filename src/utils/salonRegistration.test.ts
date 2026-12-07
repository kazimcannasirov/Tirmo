import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  APPROVAL_STATUS_META,
  DEFAULT_WORKING_HOURS,
  buildNewSalonCreatePayload,
  buildOwnerSalonUpdatePayload,
  buildSalonSlug,
  mapSalonTypeToCategory,
  validateSalonRegistrationAll,
  validateSalonStep1,
  validateSalonStep2,
  validateSalonStep3,
  type SalonRegistrationDraft,
} from './salonRegistration';

const sampleDraft: SalonRegistrationDraft = {
  name: 'Nizami Bərbər Atelyesi',
  salonType: 'barber',
  tagline: 'Klassik kəsim və saqqal baxımı',
  description:
    'Bakı şəhərinin mərkəzində peşəkar kişi baxımı və fərdi konsultasiya xidməti.',
  city: 'Bakı',
  district: 'Səbail',
  address: 'Nizami küçəsi 54',
  businessPhone: '+994 50 444 22 11',
  instagramHandle: '@nizami.barber',
  coverImageKey: 'barberLounge',
  workingHours: DEFAULT_WORKING_HOURS,
  services: [
    {
      id: 'srv-1',
      category: 'Saç baxımı',
      name: 'Klassik saç kəsimi',
      description: 'Yuma və üslub daxil',
      durationMinutes: 45,
      priceAzn: 30,
    },
    {
      id: 'srv-2',
      category: 'Saqqal',
      name: 'Saqqal memarlığı',
      description: 'İsti dəsmal ilə',
      durationMinutes: 30,
      priceAzn: 20,
    },
  ],
};

test('mapSalonTypeToCategory maps barber, beauty, and both cleanly in Azerbaijani', () => {
  assert.deepEqual(mapSalonTypeToCategory('barber'), {
    category: 'barber',
    categoryLabel: 'Kişi bərbərxanası',
  });
  assert.deepEqual(mapSalonTypeToCategory('beauty'), {
    category: 'cosmetology',
    categoryLabel: 'Kosmetologiya',
  });
  assert.deepEqual(mapSalonTypeToCategory('both'), {
    category: 'cosmetology',
    categoryLabel: 'Kosmetologiya',
  });
});

test('buildSalonSlug transliterates Azerbaijani letters into URL-safe slugs', () => {
  assert.equal(
    buildSalonSlug('Səfərov Gözəllik Şəbəkəsi', 'ab12'),
    'seferov-gozellik-sebekesi-ab12'
  );
  assert.equal(buildSalonSlug('   ', '9f'), 'salon-9f');
});

test('step validations reject invalid input with natural Azerbaijani errors and accept valid data', () => {
  const s1Fail = validateSalonStep1({
    name: 'A',
    salonType: 'barber',
    tagline: 'Q',
    description: 'Qısa',
  });
  assert.equal(s1Fail.isValid, false);
  assert.ok(s1Fail.errors.name);
  assert.ok(s1Fail.errors.tagline);
  assert.ok(s1Fail.errors.description);

  const s1Ok = validateSalonStep1(sampleDraft);
  assert.equal(s1Ok.isValid, true);

  const s2Fail = validateSalonStep2({
    city: 'Bakı',
    district: 'A',
    address: 'Ab',
    businessPhone: '123',
    instagramHandle: '',
  });
  assert.equal(s2Fail.isValid, false);
  assert.ok(s2Fail.errors.district);
  assert.ok(s2Fail.errors.address);
  assert.ok(s2Fail.errors.businessPhone);

  const s2Ok = validateSalonStep2(sampleDraft);
  assert.equal(s2Ok.isValid, true);

  const s3Fail = validateSalonStep3({
    workingHours: DEFAULT_WORKING_HOURS.map((d) => ({ ...d, isClosed: true })),
    services: [],
  });
  assert.equal(s3Fail.isValid, false);
  assert.ok(s3Fail.errors.workingHours);
  assert.ok(s3Fail.errors.services);

  const allOk = validateSalonRegistrationAll(sampleDraft);
  assert.equal(allOk.isValid, true);
  assert.deepEqual(allOk.errors, {});
});

test('buildNewSalonCreatePayload enforces ownerUid, pending status, and starting price', () => {
  const payload = buildNewSalonCreatePayload(
    sampleDraft,
    'firebase_uid_991',
    'salon-test-01'
  );

  assert.equal(payload.id, 'salon-test-01');
  assert.equal(payload.ownerUid, 'firebase_uid_991');
  assert.equal(payload.approvalStatus, 'pending');
  assert.equal(payload.isFeatured, false);
  assert.equal(payload.rating, 0);
  assert.equal(payload.reviewCount, 0);
  assert.equal(payload.startingPriceAzn, 20);
  assert.equal(payload.salonType, 'barber');
  assert.equal(payload.businessPhone, '+994 50 444 22 11');
  assert.equal(payload.workingHours.length, 7);
  assert.equal(payload.services.length, 2);
});

test('buildOwnerSalonUpdatePayload strictly excludes protected ownership, approval, and role fields', () => {
  const update = buildOwnerSalonUpdatePayload(
    {
      ...sampleDraft,
      salonType: 'both',
      isOpenNow: false,
    },
    'salon-test-01'
  ) as Record<string, unknown>;

  assert.equal(update.salonType, 'both');
  assert.equal(update.categoryLabel, 'Kosmetologiya');
  assert.equal(update.isOpenNow, false);
  assert.equal(update.startingPriceAzn, 20);

  // Security invariants: protected fields must NEVER be included in owner updates
  for (const forbiddenKey of [
    'id',
    'ownerUid',
    'tenantId',
    'approvalStatus',
    'isFeatured',
    'rating',
    'reviewCount',
    'createdAt',
    'role',
  ]) {
    assert.equal(
      forbiddenKey in update,
      false,
      `Protected field ${forbiddenKey} must not appear in owner update payload`
    );
  }
});

test('APPROVAL_STATUS_META provides natural Azerbaijani labels for all statuses', () => {
  assert.equal(APPROVAL_STATUS_META.pending.label, 'Yoxlanış gözləyir');
  assert.equal(APPROVAL_STATUS_META.approved.label, 'Təsdiqlənib');
  assert.equal(APPROVAL_STATUS_META.rejected.label, 'Təsdiq edilməyib');
});

test('firestore.rules enforces pending status on create, ownerUid immutability, and approved-only public reads', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // Default deny net
  assert.match(rules, /allow read, write: if false;/);
  // Public salon listing/reading restricted to approved, owner, or admin
  assert.match(rules, /existing\(\)\.approvalStatus == 'approved'/);
  assert.match(rules, /resource\.data\.approvalStatus == 'approved'/);
  // Create requires verified email, matching ownerUid, pending status, non-featured, 0 reviews
  assert.match(rules, /incoming\(\)\.ownerUid == request\.auth\.uid/);
  assert.match(rules, /incoming\(\)\.approvalStatus == 'pending'/);
  assert.match(rules, /incoming\(\)\.isFeatured == false/);
  // Owner update locks ownerUid, tenantId, createdAt, approvalStatus, and restricts affectedKeys
  assert.match(rules, /data\.ownerUid == before\.ownerUid/);
  assert.match(rules, /data\.approvalStatus == before\.approvalStatus/);
  assert.match(rules, /changed\.hasOnly/);
  // Users collection locks role to 'customer' on create and immutable on update
  assert.match(rules, /incoming\(\)\.role == 'customer'/);
  assert.match(rules, /incoming\(\)\.role == existing\(\)\.role/);
});
