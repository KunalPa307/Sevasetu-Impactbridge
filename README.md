# SevaSetu (ImpactBridge)

**Connecting Contributions with Verified Social Impact**

SevaSetu is a civic-tech NGO transparency, verification, UPI donation tracking, volunteer matching, and beneficiary assistance platform built strictly with **HTML5, CSS3, Vanilla JavaScript** (plus Chart.js), **Node.js, Express.js**, and relational SQL storage (**Node SQLite built-in** with PostgreSQL-compatible schema and Mongoose schemas for MongoDB deployments).

## Core Architecture & Modules

1. **Public NGO Discovery Portal (`/pages/explore-ngos.html`)**: No login required; search by name/city/cause/verification status, interactive India SVG geo-map, and 3-NGO comparison table.
2. **Admin-Reviewed NGO Verification**: Submitting registration documents moves an NGO to `Pending Review`—never auto-verified. Super Admin inspection records `verification_history` and `audit_logs`.
3. **Simulated UPI & QR Donations (`/pages/donate.html`)**: Generates UPI QR SVGs, enforces simulated gateway labelling in development, never stores UPI PINs or card details, and produces printable receipts.
4. **6-Step Donation Transparency Tracker (`/pages/impact-tracker.html`)**: Tracks *Donation Recorded → Allocation Reported → Expense Details → Supporting Evidence → Activity Report → Impact Report* while clearly separating `Self-Reported`, `Documents Submitted`, `Admin Reviewed`, and `Independently Audited` disclosures.
5. **Transparent Impact Scorecard**: Formula-driven indicators with exact methodologies exposed on every NGO profile.
6. **Emergency SOS & Beneficiary Assistance (`/pages/i-need-help.html`)**: Consent-gated beneficiary requests, masked SOS reporting with explicit 112/108/1091/1098 emergency helpline warnings, and curated official Government of India portals (NGO Darpan, PM-JAY, NSP, myScheme, CPGRAMS).
7. **Multilingual AI & Voice Assistant (`SevaSetu Sahayak`)**: 8 Indian languages (`en, hi, mr, gu, ta, te, bn, kn`) with Web Speech API voice input & speech synthesis.
8. **Offline-Resilient PWA**: Service Worker caching public shell/directories while excluding sensitive beneficiary/admin/SOS APIs.

## Quick Start

```bash
cd sevasetu-impactbridge
npm.cmd install
npm.cmd start
```

Open `http://localhost:5050` in your browser.

### Demo Accounts (Seeded Automatically on First Run)
All demo accounts use password `SevaSetu@2026`:
- **Super Admin**: `admin@sevasetu.org`
- **NGO Admin**: `ngo.vidya@sevasetu.org`
- **Donor / Citizen**: `donor@sevasetu.org`
- **Volunteer**: `volunteer@sevasetu.org`
- **Beneficiary**: `beneficiary@sevasetu.org`

### Running Tests

```bash
npm.cmd test
```

## Database Setup
- **Default (Zero Config)**: Automatically initializes `data/sevasetu.db` using `database/schema.sql` and seeds realistic sample data on startup.
- **PostgreSQL / MongoDB**: Schema definitions are provided in `database/schema.sql` and `backend/models/mongooseSchemas.js`; configure `DATABASE_URL` or `MONGODB_URI` in `.env` (copy from `.env.example`).
