# Tirmo

Tirmo is a salon appointment platform for Azerbaijan. Customers can browse salons, compare services, and book available times. Salon owners manage staff, services, schedules, and appointments. The interface supports Azerbaijani, English, Russian, and Turkish.

The application uses React, TypeScript, and Vite on the frontend, with an Express server, Firebase Authentication, and Cloud Firestore.

## Local development

Use Node.js 22.

```sh
npm ci
npm run dev
```

Open the URL printed by the server. The repository includes synthetic demo listings. To use local Firebase emulators, start them with `npx firebase emulators:start --only firestore,auth --project demo-salonbook-security` in a separate terminal. Enable both emulator flags and set the emulator addresses in a local environment file using [.env.example](.env.example). See the [setup guide](FREE_SETUP_AZ.md) for backend credentials and deployment.

## Checks and builds

```sh
npm run lint
npm run lint:server
npm test
npm run i18n:check
npm run build
```

With Java 21 available, run `npm run test:secure` to check booking authorization on the Firebase emulators. Use `npm start` to serve the production build locally. See the [release guide](RELEASE_AZ.md) and [booking transaction notes](TRANSACTION_FIX_NOTES.md) for deployment and backend configuration.

## Contributing and licensing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Tirmo's code and documentation are released under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) and [asset provenance](public/ASSET_PROVENANCE.md) for dependencies, fonts, and other assets.
