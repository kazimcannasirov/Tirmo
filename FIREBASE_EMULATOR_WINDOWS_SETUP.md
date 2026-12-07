# Tirmo — Windows Firebase Local Emulator Suite Setup (Java 21 + Node.js)

This guide runs the real Firestore Security Rules test suite (`tests/firestore.rules.test.ts`) locally against the Firebase Firestore Emulator using an **isolated `demo-salonbook-security` project ID**. It never reads, modifies, or deploys to the live Firebase project.

---

## 1. Prerequisites on Windows 10 / 11

### A. Install Node.js (20 LTS or 22 LTS)
Verify in PowerShell:
```powershell
node -v
npm -v
```
If not installed:
```powershell
winget install OpenJS.NodeJS.LTS
```

### B. Install Java 21 LTS (Required by Firestore Emulator)
Firebase CLI (`firebase-tools`) runs the Firestore Local Emulator on the JVM and requires **Java 21** (Java 17/21 LTS; Java 21 is recommended).

Install Eclipse Temurin JDK 21 in PowerShell:
```powershell
winget install EclipseAdoptium.Temurin.21.JDK
```

Close and reopen PowerShell, then verify Java 21 is active:
```powershell
java -version
```
Expected output starts with `openjdk version "21..."`.

If `java` is not recognized yet, point `JAVA_HOME` and `PATH` in your current PowerShell session (adjust the exact folder name if a newer patch version is installed):
```powershell
$env:JAVA_HOME = (Get-ChildItem "C:\Program Files\Eclipse Adoptium\jdk-21*" | Select-Object -First 1).FullName
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
java -version
```

---

## 2. Install Project Dependencies & Verify Firebase CLI

From the Tirmo repository root in PowerShell:
```powershell
npm install
npx firebase --version
```
(No `firebase login` is required to run local Firestore emulator tests with a `demo-*` project ID.)

---

## 3. Exact Commands to Run Tests Locally

### Run Pure Utility & Dual-Write Unit Tests (No Java Required)
```powershell
npm run test:unit
```

### Lint `firestore.rules` with `@firebase/eslint-plugin-security-rules`
```powershell
npm run lint:rules
```

### Run Full Real Firestore Emulator Security Rules Suite (`demo-salonbook-security`)
This starts the Firestore Emulator on `127.0.0.1:8080` using the local `firestore.rules` and `firebase.json`, executes `tests/firestore.rules.test.ts`, and shuts down cleanly:
```powershell
npm run test:rules
```
Or explicitly without npm wrapper:
```powershell
npx firebase emulators:exec --only firestore --project demo-salonbook-security "npx tsx --test tests/firestore.rules.test.ts"
```

### Run Only Section A (Rules Currently Enforced by `firestore.rules`)
```powershell
npm run test:rules:enforced
```

### Alternative: Keep Emulator Running in One Terminal and Re-run Tests in Another
Terminal 1:
```powershell
npx firebase emulators:start --only firestore --project demo-salonbook-security
```
Terminal 2 (PowerShell):
```powershell
$env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080"
npm run test:rules:run
```

---

## 4. Expected Test Results Against Current `firestore.rules`

- **Section A (`Rules Enforced by Current firestore.rules`) — Expected to PASS**:
  - Public directory isolation (`approved` vs `pending`/`rejected`)
  - Unauthorized `/admins` write/list denial, inactive & unverified admin blocking
  - `/users/{uid}` role immutability & PII privacy
  - Cross-salon owner edit blocking & owner self-approval denial
  - Private booking isolation, lockless/overlapping booking rejection, atomic cancellation & `slotLocks` protection
  - Malformed booking time & string-to-minute mismatch rejection (`hhmmToMinutes`)

- **Section B (`UNRESOLVED Vulnerabilities — PHASE 3B REQUIRED`) — Expected to FAIL until canonical map rules are implemented**:
  - `[UNRESOLVED VULNERABILITY #1]` Forged service price (`totalPriceAzn: 1` for a 50 AZN service)
  - `[UNRESOLVED VULNERABILITY #2]` Forged service duration (`30` min booked for a `60` min service)
  - `[UNRESOLVED VULNERABILITY #3]` Booking assigned to an inactive staff member
  - `[UNRESOLVED VULNERABILITY #3b]` Booking assigned to a nonexistent staff member
  - `[UNRESOLVED VULNERABILITY #4]` Booking referencing nonexistent or inactive service IDs
  - `[UNRESOLVED VULNERABILITY #5]` Booking outside staff working hours (e.g., `03:00–04:00`)

These Section B tests intentionally call `assertFails(...)` so unresolved vulnerabilities are reported honestly as failing security checks rather than falsely marked green.
