# Security policy

Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/kazimcannasirov/Tirmo/security/advisories/new). If private reporting is unavailable, use the repository owner's contact details on GitHub to request a private channel. Include the affected revision, expected and observed behavior, and a minimal reproduction using synthetic data. Redact credentials and personal information.

## Firebase deployment

Use a dedicated Firebase project or the local emulators for development. Keep booking backend credentials and Gemini keys in server-side environment configuration. Keep the booking backend identity separate from owner and admin accounts and limit its permissions. Apply the repository's current Firestore rules before enabling the booking backend. Review authorization for salon ownership, tenant isolation, and access to booking data, and run `npm run test:secure` against the emulators before releasing changes in those areas.

See [local setup](FREE_SETUP_AZ.md) and [owner authorization](FIRESTORE_OWNER_SECURITY_AZ.md).
