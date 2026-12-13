# Tirmo

Tirmo is a full-stack appointment-booking platform for barbershops and beauty salons in Azerbaijan. It combines a customer salon directory and booking experience with authenticated salon-owner and administrator workspaces.

## Implemented features

- Customer email/password registration, sign-in, profiles, and Google sign-in through Firebase Authentication
- Salon discovery with category, location, opening-hours, and recommendation filters
- Salon profiles with services, prices, staff, photos, ratings, favorites, and sharing
- Availability-aware booking, appointment history, cancellation, rescheduling, waitlists, and configured reminders
- In-app customer chat with optional Gemini responses and deterministic fallback
- Salon registration and onboarding
- Owner dashboard, appointment agenda, calendar filters, status and rescheduling controls
- Salon details, hours, services, employees, photos, plans, readiness, revenue, and reputation panels
- Administrator dashboard and service controls
- Firebase owner authorization and Firestore security rules
- Server-side bookings, email-account and booking-notification integrations, and optional Epoint payments
- Firebase Emulator support
- Azerbaijani, English, Russian, and Turkish localization

External notifications, payments, and AI responses require provider credentials and configuration.

## Technology stack

Verified from source and package manifests:

- React 19, TypeScript, Vite 8, Tailwind CSS 4, Motion, Lucide React
- Node.js 22, Express 4, tsx, and esbuild
- Firebase Authentication, Firestore, Firebase Admin SDK, and Firebase REST APIs
- Google GenAI SDK for optional chat
- Epoint integration
- Node test runner, Firebase Emulator Suite, Firestore Rules Unit Testing
- i18next

## Project structure

    src/          React pages, components, services, context, locales, types, utilities
    server/       Express API, bookings, chat, Firebase access, authorization, payments
    scripts/      Startup, build, setup, and diagnostics
    tests/        Unit, integration, localization, media, chat, and security tests
    public/       Static assets and brand images
    firestore.rules
    firebase.json
    vite.config.ts
    server.ts     Express/Vite entry point

## Requirements

- Node.js 22.x
- npm
- A Firebase project, or Firebase Emulator Suite for isolated testing
- Java 21 for Firebase emulators

## Installation

    git clone <your-fork-url>
    cd tirmo
    npm ci

The frontend imports firebase-applet-config.json from the repository root. Use the maintainer configuration or create your own Firebase web app configuration. Never commit private credentials, passwords, API keys, service-account files, or customer data.

## Configuration

There is currently no .env.example file. The app loads .env.local first and then .env with dotenv. Create an untracked .env.local containing only values needed for your environment.

| Variable | Purpose |
| --- | --- |
| PORT | Express port, default 3000 |
| NODE_ENV | Production static serving when production |
| BOOKING_BACKEND_EMAIL | Firebase backend identity email |
| BOOKING_BACKEND_PASSWORD | Backend identity password |
| BOOKING_BACKEND_UID | Expected backend identity UID |
| GEMINI_API_KEY | Optional Gemini chat key |
| CHAT_MODEL | Optional Gemini model override |
| EPOINT_PRIVATE_KEY / EPOINT_PUBLIC_KEY | Optional Epoint credentials |
| SALONBOOK_PUBLIC_URL | Public callback/payment URL |
| DISABLE_HMR | Vite configuration option |
| SALONBOOK_USE_EMULATORS | Enables server emulator mode |
| FIREBASE_AUTH_EMULATOR_HOST | Usually 127.0.0.1:9099 |
| FIRESTORE_EMULATOR_HOST | Usually 127.0.0.1:8080 |
| GCLOUD_PROJECT | Emulator project ID |
| VITE_USE_FIREBASE_EMULATORS | Enables frontend emulator connections |
| VITE_ENABLE_CARD_DEMO | Development-only owner plan demo toggle |

## Local development

    npm run dev

The combined Express/Vite development server listens on port 3000 unless PORT is set. Production-style execution:

    npm run build
    npm start

The build writes frontend assets to dist/ and the bundled server to build/server.mjs. Use firebase.json and the emulator variables above for isolated Auth and Firestore development.

Useful backend probes:

    npm run booking:check
    npm run booking:setup

## Testing

    npm run lint
    npm run lint:server
    npm run test:unit
    npm run test:i18n
    npm run build

Security and emulator-backed suites include:

    npm run test:secure
    npm run test:roles
    npm run test:rules:canonical
    npm run test:rules:v3

## Architecture

The React application starts at src/main.tsx and src/App.tsx. Hash-based views select public home, directory, salon profile, customer, owner, and admin pages. Firebase context supplies auth, profiles, approved salons, and role information.

Client services call the Express API for protected booking operations. The server validates Firebase identity and owner authorization before Firestore access. Firestore Rules provide the database authorization boundary. Production Express serves dist/; development attaches Vite middleware.

    React/Vite browser
      |-- Firebase Auth and Firestore client SDK
      |-- Express API
            |-- Identity and REST helpers
            |-- Booking and notifications
            |-- Owner authorization
            |-- Optional Gemini chat
            |-- Optional Epoint payments
                  |-- Firebase Auth / Firestore

## Screenshots

Add current, sanitized screenshots here:

- <!-- Customer home and salon discovery screenshot -->
- <!-- Salon profile and booking screenshot -->
- <!-- Salon owner dashboard screenshot -->
- <!-- Administrator dashboard screenshot -->

## Security and privacy

Keep backend credentials, AI keys, payment keys, and personal data out of Git. Use Firebase emulators for authorization development. Owner and administrator actions must be authorized server-side and by Firestore Rules. Review provider configuration before enabling production notifications or payments.

## Contributing

1. Fork the repository and create a focused branch.
2. Install with npm ci.
3. Make a focused change and add or update tests.
4. Run relevant lint, unit, emulator, and build checks.
5. Do not commit env files, credentials, generated secrets, or customer data.
6. Open a pull request describing behavior changes, tests, configuration requirements, and rollout considerations.

Preserve localization, accessibility, authorization, and customer-versus-owner boundaries.

## Development disclosure

AI-assisted development tools, including OpenAI Codex, were used during development and review. Human maintainers remain responsible for validating changes, security rules, provider configuration, and production behavior.

## License

No license is declared in this repository. Licensing decisions are left to the maintainer.

