# Contributing to Tirmo

Use Node.js 22 and run `npm ci` from the repository root. See the [README](README.md) for local development. Use synthetic fixtures and a local Firebase emulator for work that writes data.

Open an issue for a bug or feature and include steps to reproduce when relevant. Follow the private reporting process in [SECURITY.md](SECURITY.md) for security issues.

Before opening a pull request, run `npm run check`, `npm test`, and `npm run i18n:check`. For changes to booking authorization or Firestore rules, also run `npm run test:secure` with Java 21. Describe the change and the checks you ran. Update the Azerbaijani, English, Russian, and Turkish locales when adding user-facing copy.
