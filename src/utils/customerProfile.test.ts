import {BRAND_NAME} from '../config/brand';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  appViewToHash,
  buildCustomerProfileUpdatePayload,
  buildInitialCustomerProfilePayload,
  formatProfileDateAz,
  getProfileInitials,
  mapFirebaseAuthErrorAz,
  parseHashToAppView,
  sanitizePhotoUrl,
  validateCustomerProfileInput,
} from './customerProfile';

test('buildInitialCustomerProfilePayload always assigns customer role and sanitizes fields', () => {
  const payload = buildInitialCustomerProfilePayload({
    uid: 'uid_abc_123',
    displayName: '  Nigar Əliyeva  ',
    email: 'nigar@example.com ',
    photoURL: 'https://lh3.googleusercontent.com/avatar.jpg',
  });

  assert.equal(payload.uid, 'uid_abc_123');
  assert.equal(payload.displayName, 'Nigar Əliyeva');
  assert.equal(payload.email, 'nigar@example.com');
  assert.equal(payload.photoURL, 'https://lh3.googleusercontent.com/avatar.jpg');
  assert.equal(payload.phone, '');
  assert.equal(payload.role, 'customer');

  const fallback = buildInitialCustomerProfilePayload({
    uid: 'uid_2',
    displayName: '',
    email: 'user@example.com',
    photoURL: 'javascript:alert(1)',
  });
  assert.equal(fallback.displayName, `${BRAND_NAME} Müştərisi`);
  assert.equal(fallback.photoURL, '');
  assert.equal(fallback.role, 'customer');
});

test('sanitizePhotoUrl only accepts https URLs', () => {
  assert.equal(sanitizePhotoUrl('https://example.com/p.png'), 'https://example.com/p.png');
  assert.equal(sanitizePhotoUrl('http://example.com/p.png'), '');
  assert.equal(sanitizePhotoUrl('javascript:alert(1)'), '');
  assert.equal(sanitizePhotoUrl(null), '');
});

test('validateCustomerProfileInput validates Azerbaijani displayName and phone cleanly', () => {
  const emptyName = validateCustomerProfileInput({
    displayName: 'A',
    phone: '',
  });
  assert.equal(emptyName.isValid, false);
  assert.ok(emptyName.errors.displayName);

  const badPhone = validateCustomerProfileInput({
    displayName: 'Kamran Vəliyev',
    phone: '1234',
  });
  assert.equal(badPhone.isValid, false);
  assert.ok(badPhone.errors.phone);

  const valid = validateCustomerProfileInput({
    displayName: 'Kamran Vəliyev',
    phone: '+994 50 555 22 11',
  });
  assert.equal(valid.isValid, true);
  assert.deepEqual(valid.errors, {});

  const validWithoutPhone = validateCustomerProfileInput({
    displayName: 'Aysel Hüseynova',
    phone: '',
  });
  assert.equal(validWithoutPhone.isValid, true);
});

test('buildCustomerProfileUpdatePayload omits role, uid, and email from update payload', () => {
  const update = buildCustomerProfileUpdatePayload({
    displayName: '  Leyla Qasımova ',
    phone: ' +994 55 312 00 11 ',
    photoURL: 'https://lh3.googleusercontent.com/a.jpg',
  }) as Record<string, unknown>;

  assert.equal(update.displayName, 'Leyla Qasımova');
  assert.equal(update.phone, '+994 55 312 00 11');
  assert.equal(update.photoURL, 'https://lh3.googleusercontent.com/a.jpg');
  assert.equal('role' in update, false);
  assert.equal('uid' in update, false);
  assert.equal('email' in update, false);
});

test('mapFirebaseAuthErrorAz returns natural Azerbaijani messages', () => {
  const closed = mapFirebaseAuthErrorAz({ code: 'auth/popup-closed-by-user' });
  assert.match(closed, /bağlandı/i);

  const blocked = mapFirebaseAuthErrorAz({ code: 'auth/popup-blocked' });
  assert.match(blocked, /blokladı/i);

  const network = mapFirebaseAuthErrorAz({ code: 'auth/network-request-failed' });
  assert.match(network, /Şəbəkə/i);

  const generic = mapFirebaseAuthErrorAz(new Error('unknown'));
  assert.match(generic, /gözlənilməz xəta/i);
});

test('getProfileInitials and formatProfileDateAz format cleanly', () => {
  assert.equal(getProfileInitials('Nigar Əliyeva'), 'NƏ');
  assert.equal(getProfileInitials('Rəşad'), 'R');
  assert.equal(getProfileInitials('  '), 'S');

  const d = new Date(2026, 10, 12); // 12 noyabr 2026
  assert.equal(formatProfileDateAz(d), '12 Noyabr 2026');
  assert.equal(formatProfileDateAz(null), 'Yenilənir...');
});

test('hash routing helpers map views symmetrically', () => {
  const staffView = {name:'staffProfile',salonSlug:'aslan',staffId:'usta-2'} as const;
  assert.deepEqual(parseHashToAppView(appViewToHash(staffView)),staffView);
  const bookStaff = {name:'profile',salonSlug:'aslan',initialStaffId:'usta-2'} as const;
  assert.deepEqual(parseHashToAppView(appViewToHash(bookStaff)),bookStaff);
  const slotView = {name:'profile',salonSlug:'aslan',initialServiceId:'haircut',initialDateIso:'2026-12-14',initialTime:'14:30'} as const;
  assert.deepEqual(parseHashToAppView(appViewToHash(slotView)),slotView);
  assert.equal('initialTime' in parseHashToAppView('#salon/aslan?xidmet=haircut&tarix=2026-12-14&saat=25:30'),false);
  assert.deepEqual(parseHashToAppView('#usta/%/a'),{name:'home'});
  assert.deepEqual(parseHashToAppView('#daxil-ol'), { name: 'login' });
  assert.deepEqual(parseHashToAppView('#salon/%'), { name: 'home' });
  assert.deepEqual(parseHashToAppView('#salon/%C6%8F'), { name: 'profile', salonSlug: 'Ə' });
  assert.deepEqual(parseHashToAppView('#profilim'), { name: 'customerProfile' });
  assert.deepEqual(parseHashToAppView('#salon-qeydiyyati'), {
    name: 'registerSalon',
  });
  assert.deepEqual(parseHashToAppView('#salonlarim'), { name: 'mySalons' });
  assert.deepEqual(parseHashToAppView('#admin'), { name: 'admin' });
  assert.deepEqual(parseHashToAppView('#salon/seferov-berber-evi'), {
    name: 'profile',
    salonSlug: 'seferov-berber-evi',
  });
  assert.equal(appViewToHash({ name: 'login' }), '#daxil-ol');
  assert.equal(appViewToHash({ name: 'customerProfile' }), '#profilim');
  assert.equal(
    appViewToHash({ name: 'registerSalon' }),
    '#salon-qeydiyyati'
  );
  assert.equal(appViewToHash({ name: 'mySalons' }), '#salonlarim');
  assert.equal(appViewToHash({ name: 'admin' }), '#admin');
});

test('firestore.rules defines isValidUserProfile and enforces /users/{userId} create/get/update invariants', () => {
  const rulesText = fs.readFileSync(
    path.resolve(process.cwd(), 'firestore.rules'),
    'utf8'
  );

  // Blueprint helper must be defined so allow create / allow update never fail with undefined function
  assert.match(rulesText, /function\s+isValidUserProfile\s*\(\s*data\s*\)/);

  // Required and allowed keys match buildInitialCustomerProfilePayload + serverTimestamp fields
  const initial = buildInitialCustomerProfilePayload({
    uid: 'user_abc_123',
    displayName: 'Yeni İstifadəçi',
    email: 'yeni@example.com',
    photoURL: 'https://lh3.googleusercontent.com/a/photo',
  });
  const writtenKeys = [...Object.keys(initial), 'createdAt', 'updatedAt'].sort();
  assert.deepEqual(
    writtenKeys,
    ['createdAt', 'displayName', 'email', 'phone', 'photoURL', 'role', 'uid', 'updatedAt']
  );

  // Rules enforce owner-only or admin get, customer-only initial role, UID match, and server timestamps
  assert.match(rulesText, /match\s+\/users\/\{userId\}/);
  assert.match(
    rulesText,
    /allow\s+get:\s+if\s+isSignedIn\(\)\s*&&\s*isValidId\(userId\)\s*&&\s*\(request\.auth\.uid\s*==\s*userId\s*\|\|\s*isAdmin\(\)\s*\|\|\s*isBookingBackend\(\)\)/
  );
  assert.match(rulesText, /incoming\(\)\.uid\s*==\s*userId/);
  assert.match(rulesText, /incoming\(\)\.role\s*==\s*'customer'/);
  assert.match(rulesText, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
});

test('Brand logo assets, favicon links, and home accessible label are configured', () => {
  for (const tone of ['tirmo-mark', 'tirmo-mark-light']) {
    const svg = fs.readFileSync(path.join(process.cwd(), 'public/brand/'+tone+'.svg'),'utf8');
    assert.match(svg, /viewBox="0 0 480 564"/);
    assert.match(svg, /<path/);
  }
  const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  assert.match(indexHtml, /rel="icon"[^>]+href="\/brand\/tirmo-mark\.svg"/);
  assert.match(indexHtml, /rel="apple-touch-icon"[^>]+href="\/brand\/tirmo-touch\.png"/);

  const logoComponent = fs.readFileSync(
    path.join(process.cwd(), 'src/components/SalonBookLogo.tsx'),
    'utf8'
  );
  assert.match(logoComponent, /SALONBOOK_HOME_ARIA_LABEL/);
  const catalog = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/locales/az.json'), 'utf8'));
  assert.ok(Object.values(catalog.salon).includes('{{brand}} — Ana səhifə'));
  assert.match(logoComponent, /\/brand\/tirmo-mark\.svg/);
  assert.match(logoComponent, /\/brand\/tirmo-mark-light\.svg/);
});





test('separate customer navigation retains the existing profile URL and round-trips booking view',()=>{
 assert.deepEqual(parseHashToAppView('#randevularim'),{name:'customerProfile',tab:'bookings'});
 assert.equal(appViewToHash({name:'customerProfile',tab:'bookings'}),'#randevularim');
 assert.deepEqual(parseHashToAppView('#profilim'),{name:'customerProfile'});
 assert.equal(appViewToHash({name:'account'}),'#profilim');
});
