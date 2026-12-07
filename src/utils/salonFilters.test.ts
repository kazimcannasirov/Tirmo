import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSelectionTotals,
  filterAndSortSalons,
  formatDurationAz,
  formatPriceAzn,
  groupServicesByCategory,
  normalizeAzText,
  toggleServiceSelection,
  validateBookingDraft,
} from './salonFilters';
import type { Salon, SalonFilterState } from '../types/salon';

const mockSalons: Salon[] = [
  {
    id: 's1',
    slug: 'seferov-berber',
    tenantId: 't1',
    ownerUid: 'u1',
    name: 'Səfərov Bərbər Evi',
    category: 'barber',
    categories: ['barber'],
    unisex: false,
    categoryLabel: 'Bərbərxana',
    tagline: 'Klassik kəsim və saqqal baxımı',
    description: 'Bakının mərkəzində kişi baxım məkanı.',
    city: 'Bakı',
    district: 'Səbail',
    address: 'Nizami küç. 48',
    phone: '+994 50 210 10 10',
    instagramHandle: '@seferov.barber',
    rating: 4.9,
    reviewCount: 120,
    startingPriceAzn: 30,
    isOpenNow: true,
    todayHours: '09:00 – 21:00',
    isFeatured: true,
    coverImageKey: 'barberLounge',
    coverImage: '',
    galleryImages: [],
    highlights: [],
    workingHours: [],
    services: [
      {
        id: 'srv1',
        salonId: 's1',
        category: 'Saç kəsimi',
        name: 'Klassik saç kəsimi',
        description: 'Yuma və üslub daxil',
        durationMinutes: 45,
        priceAzn: 30,
      },
      {
        id: 'srv2',
        salonId: 's1',
        category: 'Saqqal',
        name: 'Saqqal formalaşdırılması',
        description: 'İsti dəsmal ilə',
        durationMinutes: 30,
        priceAzn: 20,
      },
    ],
    staff: [],
    reviews: [],
    availableDates: ['2026-11-14'],
    availableTimeSlots: ['11:00'],
  },
  {
    id: 's2',
    slug: 'ayten-dirnaq',
    tenantId: 't2',
    ownerUid: 'u2',
    name: 'Aytən Dırnaq Studiyası',
    category: 'nails',
    categories: ['nails'],
    unisex: false,
    categoryLabel: 'Dırnaq studiyası',
    tagline: 'Manikür və pedikür',
    description: 'Steril və səliqəli xidmət.',
    city: 'Bakı',
    district: 'Nəsimi',
    address: 'Bülbül pr. 22',
    phone: '+994 55 320 20 20',
    instagramHandle: '@ayten.nails',
    rating: 4.7,
    reviewCount: 64,
    startingPriceAzn: 25,
    isOpenNow: false,
    todayHours: '10:00 – 20:00',
    isFeatured: false,
    coverImageKey: 'nailAtelier',
    coverImage: '',
    galleryImages: [],
    highlights: [],
    workingHours: [],
    services: [
      {
        id: 'srv3',
        salonId: 's2',
        category: 'Manikür',
        name: 'Şellak manikür',
        description: 'Qoruyucu baza ilə',
        durationMinutes: 60,
        priceAzn: 35,
      },
    ],
    staff: [],
    reviews: [],
    availableDates: ['2026-11-14'],
    availableTimeSlots: ['14:00'],
  },
  {
    id: 's3',
    slug: 'gence-gozellik',
    tenantId: 't3',
    ownerUid: 'u3',
    name: 'Kəpəz Gözəllik Evi',
    category: 'cosmetology',
    categories: ['cosmetology'],
    unisex: false,
    categoryLabel: 'Gözəllik salonu',
    tagline: 'Saç və makiyaj',
    description: 'Gəncədə müasir gözəllik mərkəzi.',
    city: 'Gəncə',
    district: 'Mərkəz',
    address: 'Cavadxan küç. 15',
    phone: '+994 51 440 40 40',
    instagramHandle: '@kepez.studio',
    rating: 4.8,
    reviewCount: 41,
    startingPriceAzn: 40,
    isOpenNow: true,
    todayHours: '09:30 – 20:00',
    isFeatured: false,
    coverImageKey: 'beautyStudio',
    coverImage: '',
    galleryImages: [],
    highlights: [],
    workingHours: [],
    services: [],
    staff: [],
    reviews: [],
    availableDates: ['2026-11-14'],
    availableTimeSlots: ['16:00'],
  },
];

const defaultFilters: SalonFilterState = {
  query: '',
  category: 'all',
  location: 'all',
  onlyOpenNow: false,
  sortBy: 'recommended',
};

test('normalizeAzText handles Azerbaijani characters accurately', () => {
  assert.equal(normalizeAzText('Səfərov Bərbər'), 'seferov berber');
  assert.equal(normalizeAzText('Şəhər və Çeşid'), 'seher ve cesid');
  assert.equal(normalizeAzText('Gözəllik İşığı'), 'gozellik isigi');
});

test('filterAndSortSalons filters by query including ASCII approximations', () => {
  const res = filterAndSortSalons(mockSalons, {
    ...defaultFilters,
    query: 'seferov',
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].id, 's1');

  const serviceSearch = filterAndSortSalons(mockSalons, {
    ...defaultFilters,
    query: 'şellak',
  });
  assert.equal(serviceSearch.length, 1);
  assert.equal(serviceSearch[0].id, 's2');
});

test('filterAndSortSalons filters by category, location, and open status', () => {
  assert.equal(
    filterAndSortSalons(mockSalons, { ...defaultFilters, category: 'nails' }).length,
    1
  );
  assert.equal(
    filterAndSortSalons(mockSalons, { ...defaultFilters, location: 'Gəncə' }).length,
    1
  );
  assert.equal(
    filterAndSortSalons(mockSalons, { ...defaultFilters, location: 'Səbail' }).length,
    1
  );
  assert.equal(
    filterAndSortSalons(mockSalons, { ...defaultFilters, onlyOpenNow: true }).length,
    2
  );
});

test('filterAndSortSalons sorts by price and rating', () => {
  const byPriceAsc = filterAndSortSalons(mockSalons, {
    ...defaultFilters,
    sortBy: 'price-asc',
  });
  assert.deepEqual(
    byPriceAsc.map((s) => s.id),
    ['s2', 's1', 's3']
  );

  const byRatingDesc = filterAndSortSalons(mockSalons, {
    ...defaultFilters,
    sortBy: 'rating-desc',
  });
  assert.deepEqual(
    byRatingDesc.map((s) => s.id),
    ['s1', 's3', 's2']
  );
});

test('service selection, totals, grouping, and formatting work cleanly', () => {
  let ids = toggleServiceSelection([], 'srv1');
  ids = toggleServiceSelection(ids, 'srv2');
  assert.deepEqual(ids, ['srv1', 'srv2']);

  ids = toggleServiceSelection(ids, 'srv1');
  assert.deepEqual(ids, ['srv2']);

  const totals = calculateSelectionTotals(mockSalons[0].services);
  assert.equal(totals.totalPriceAzn, 50);
  assert.equal(totals.totalDurationMinutes, 75);
  assert.equal(totals.serviceCount, 2);

  assert.equal(formatDurationAz(45), '45 dəq');
  assert.equal(formatDurationAz(60), '1 saat');
  assert.equal(formatDurationAz(75), '1 saat 15 dəq');
  assert.equal(formatPriceAzn(50), new Intl.NumberFormat('az-AZ', {style:'currency',currency:'AZN',maximumFractionDigits:2}).format(50));

  const grouped = groupServicesByCategory(mockSalons[0].services);
  assert.equal(grouped.length, 2);
});

test('validateBookingDraft catches missing fields and passes valid draft', () => {
  const invalid = validateBookingDraft({
    salonId: 's1',
    selectedServiceIds: [],
    selectedStaffId: null,
    selectedDate: '',
    selectedTime: '',
    customerName: 'A',
    customerPhone: '123',
    note: '',
  });
  assert.equal(invalid.isValid, false);
  assert.ok(invalid.errors.services);
  assert.ok(invalid.errors.date);
  assert.ok(invalid.errors.time);
  assert.ok(invalid.errors.customerName);
  assert.ok(invalid.errors.customerPhone);

  const valid = validateBookingDraft({
    salonId: 's1',
    selectedServiceIds: ['srv1'],
    selectedStaffId: null,
    selectedDate: '2026-11-14',
    selectedTime: '11:00',
    customerName: 'Murad Əliyev',
    customerPhone: '050 555 44 33',
    note: '',
  });
  assert.equal(valid.isValid, true);
  assert.deepEqual(valid.errors, {});
});
