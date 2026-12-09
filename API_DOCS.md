# SevaSetu (ImpactBridge) REST API Documentation

Base URL: `http://localhost:5050/api`
Interactive JSON index: `GET /api/docs`

## Authentication
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register as `donor`, `volunteer`, `beneficiary`, or `ngo_admin` (`super_admin` blocked) |
| POST | `/api/auth/login` | Public | Authenticate and receive JWT token |
| GET | `/api/auth/me` | Bearer | Current user profile & role metadata |
| PUT | `/api/auth/me` | Bearer | Update user profile & preferred language |

## NGOs & Verification
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/ngos` | Public | Search/filter NGOs (`q`, `category`, `city`, `status`) |
| GET | `/api/ngos/:id` | Public | NGO profile, campaigns, docs, verification history, scorecard |
| GET | `/api/ngos/:id/scorecard` | Public | Transparent formula-driven Impact Scorecard |
| POST | `/api/ngos` | `ngo_admin` | Create NGO (`Not Submitted` status, never auto-verified) |
| PUT | `/api/ngos/:id` | `ngo_admin` / `super_admin` | Update NGO profile |
| POST | `/api/verification/submit` | `ngo_admin` | Upload registration document (`multipart/form-data`, `document` field) |
| GET | `/api/admin/verifications` | `super_admin` | Admin verification queue |
| PUT | `/api/admin/verifications/:id` | `super_admin` | Approve/Reject/Request Info/Suspend NGO (audit-logged) |

## Campaigns, Donations & Utilisation
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/campaigns` | Public | List active/filtered campaigns |
| GET | `/api/campaigns/:id` | Public | Campaign details, utilisation & recent donations |
| GET | `/api/campaigns/:id/donations` | Public | Public anonymised campaign donation list |
| POST | `/api/campaigns` | `ngo_admin` | Create campaign |
| PUT | `/api/campaigns/:id` | `ngo_admin` / `super_admin` | Update campaign |
| DELETE | `/api/campaigns/:id` | `ngo_admin` / `super_admin` | Soft-remove campaign |
| POST | `/api/donations` | Optional | Record simulated UPI/QR donation (blocks raw PIN/card fields) |
| GET | `/api/donations/my` | Bearer | Logged-in donor's history |
| GET | `/api/donations/lookup/:ref` | Public | 6-step Donation Transparency Tracker by reference ID |
| GET | `/api/donations/:id/tracker` | Public | 6-step Donation Transparency Tracker by ID |
| GET | `/api/donations/:id/receipt` | Public | Printable/JSON simulated donation receipt |
| GET / POST | `/api/utilisation` | Public / `ngo_admin` | View or submit fund utilisation reports + bills |

## Activities, Impact, Volunteers, Beneficiaries, SOS & Complaints
- `GET / POST / PUT /api/activities` & `POST /api/activities/:id/evidence`
- `GET / POST /api/impact-reports` & `GET /api/impact-reports/analytics`
- `GET / POST /api/volunteers/opportunities`, `POST /api/volunteers/apply`, `GET /api/volunteers/my-applications`, `PUT /api/volunteers/applications/:id`
- `POST /api/assistance-requests`, `GET /api/assistance-requests/my`, `GET /api/assistance-requests/inbox`, `PUT /api/assistance-requests/:id`
- `POST /api/sos`, `GET /api/sos/helplines`, `GET /api/sos/track/:code`, `GET /api/sos/manage`, `PUT /api/sos/:id`
- `POST /api/complaints`, `GET /api/complaints/my`, `GET /api/complaints/admin`, `PUT /api/complaints/:id`
- `GET /api/events`, `GET / POST /api/collaborations`, `GET /api/schemes`, `POST /api/assistant/query`
