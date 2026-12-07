# Tirmo — Salon Booking Web App (project brief for AI review)

## What this is
A production salon-booking website for Azerbaijan (brand: **Tirmo**, formerly "SalonBook").
Customers find salons, pick a service/staff/time, and book. Salon owners manage their salon,
services, staff, working hours and bookings. Admins approve salons.

Live stack: React 19 + Vite + TypeScript (frontend), Express + TypeScript (backend),
Firebase (Auth + Firestore), Google Gemini (chat assistant). Deployed on Google AI Studio / Cloud Run.

## Repository layout
```
index.html              app shell (title placeholder __BRAND_NAME__)
server.ts               Express server: serves dist/, /api/health, /api/chat, /api/booking/*
scripts/                start.mjs (prod launcher), i18nCheck.mjs (i18n guard), booking checks
src/
  App.tsx               hash router: #ana-sehife #salonlar #salon/<slug> #salon-qeydiyyati
                        #sahib-paneli #salonlarim #admin #daxil-ol #randevularim #profilim #haqqimizda
  components/           UI (SalonCard, SalonProfilePage, DirectoryPage, OwnerDashboardPage,
                        SalonPhotoManager, ChatWidget, ...)
  services/             Firestore access (salonService, salonMediaService, emailAccountService,
                        adminService, booking ...)
  utils/                pure logic (bookingEngine, availability, salonRegistration, filters)
  i18n/                 core.ts (tx/systemText), dataValues.ts (canonical stored values)
  locales/              az.json en.json ru.json tr.json  (4 languages, 2162 keys)
  types/                domain types (Salon, Booking, StaffMember, ...)
  data/                 demo salons, stock images, demo translations
server/                 server-side TS (tsconfig.json separate)
tests/                  node:test suites (155 tests)
firestore.rules         security rules (owners, admins, public catalog)
```

## Key domain rules
- 4 languages: az / en / ru / tr. All UI text goes through `tx('key')`; canonical stored
  values (city names, service categories) live in `src/i18n/dataValues.ts` and are never translated.
- `npm run i18n:check` fails the build if Azerbaijani text is hardcoded in `src/` outside an allowlist.
- Salons have `approvalStatus`: pending | approved | rejected. Only approved salons are public
  (Firestore rules enforce this on list/read).
- Salon photos are NOT stored in the salon document. They live in
  `salonMedia/{salonId}/photos/{slot}` where slot ∈ cover | gallery-1..4 | staff-<id>,
  each `{src}` (base64 webp ≤100KB or https URL). The salon doc only stores `coverImageKey`
  (a stock style key), which is mapped to a bundled stock image by `mapFirestoreDocToSalon`.
- Bookings are created through `/api/booking/*` (server-side validation + transaction),
  not directly from the client.

## Commands
```
npm install
npm run dev            # tsx server.ts -> http://localhost:3000 (Vite middleware, HMR)
npm run build          # tsc + vite build + esbuild server -> build/server.mjs
npm start              # production server (scripts/start.mjs)
npm run lint           # tsc --noEmit
npm run lint:server    # tsc --noEmit -p server/tsconfig.json
npm test               # node:test, 155 tests
npm run i18n:check     # locale key parity + hardcoded-string scan
```

## Environment
`.env.local` is intentionally NOT included here (it contains live credentials).
See `.env.example` for the expected variable names:
`BOOKING_BACKEND_EMAIL`, `BOOKING_BACKEND_PASSWORD`, `BOOKING_BACKEND_UID`, `GEMINI_API_KEY`.
`firebase-applet-config.json` contains the public Firebase web config (project id, web API key).

## Current state (all green)
- `npm run lint` — clean
- `npm run lint:server` — clean
- `npm test` — 155/155
- `npm run build` — succeeds (single JS chunk ~888 kB, gzip ~269 kB)
- `npm run i18n:check` — 2162 keys in az/en/ru/tr
- `npm audit --omit=dev` — 5 moderate, 0 high, 0 critical

## Known weak points / good places to start
1. **Bundle size**: main chunk ~888 kB (gzip 269 kB). No route-level code splitting yet.
2. **`npm audit`**: 5 moderate advisories in production dependencies.
3. **Untested flows**: Google sign-in and real booking creation were never exercised end-to-end
   (they require a live account and write to the real Firestore database).
4. Some large page components (OwnerDashboardPage, SalonProfilePage, CustomerProfilePage) mix
   layout, state and data loading in one file — candidates for splitting.
5. Accessibility and mobile layout were not audited systematically.

## Suggested questions to ask about this codebase
- "Review `src/utils/bookingEngine.ts` and `availability.ts` for edge cases and race conditions."
- "How would you split the 888 kB bundle by route with React 19 + Vite?"
- "Check `firestore.rules` for privilege-escalation or data-leak risks."
- "Refactor `OwnerDashboardPage.tsx` into smaller components without changing behaviour."
- "Review the i18n approach (`src/i18n/core.ts`, `dataValues.ts`, `scripts/i18nCheck.mjs`)."
