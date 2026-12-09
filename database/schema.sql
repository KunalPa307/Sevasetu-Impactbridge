-- SevaSetu (ImpactBridge) Relational Schema
-- Compatible with SQLite (node:sqlite) and PostgreSQL (with minor type mapping)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('ngo_admin','donor','volunteer','beneficiary','super_admin')),
  phone TEXT,
  city TEXT,
  state TEXT,
  preferred_language TEXT DEFAULT 'en',
  is_active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ngos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  tagline TEXT,
  mission TEXT NOT NULL,
  cause_category TEXT NOT NULL,
  registration_number TEXT,
  darpan_id TEXT,
  mca_cin TEXT,
  pan_80g_status TEXT DEFAULT 'Not Provided',
  verification_status TEXT NOT NULL DEFAULT 'Not Submitted' CHECK(verification_status IN (
    'Not Submitted','Pending Review','Verified','Rejected','Additional Information Required','Verification Expired / Renewal Required','Suspended'
  )),
  last_reviewed_at TEXT,
  last_reviewed_by INTEGER REFERENCES users(id),
  review_notes TEXT,
  government_sync_status TEXT DEFAULT 'Unverified (External Link Only)',
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  address TEXT,
  latitude REAL,
  longitude REAL,
  founded_year INTEGER,
  website TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  upi_id TEXT,
  logo_url TEXT,
  annual_budget_inr REAL DEFAULT 0,
  program_allocation_pct REAL DEFAULT 85,
  admin_overhead_pct REAL DEFAULT 10,
  fundraising_pct REAL DEFAULT 5,
  leadership_json TEXT DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ngo_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  title TEXT NOT NULL,
  file_path TEXT NOT NULL,
  original_name TEXT,
  mime_type TEXT,
  file_size INTEGER,
  review_status TEXT NOT NULL DEFAULT 'Pending Review' CHECK(review_status IN ('Pending Review','Approved','Rejected','Needs Clarification')),
  reviewer_notes TEXT,
  uploaded_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS verification_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  notes TEXT,
  reviewed_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  target_amount REAL NOT NULL CHECK(target_amount > 0),
  amount_collected REAL NOT NULL DEFAULT 0,
  planned_beneficiaries INTEGER DEFAULT 0,
  reported_beneficiaries INTEGER DEFAULT 0,
  planned_activities INTEGER DEFAULT 1,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  beneficiary_info TEXT,
  photo_url TEXT,
  location_city TEXT,
  location_state TEXT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Draft','Active','Paused','Completed','Flagged','Removed')),
  is_featured INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS donations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_id TEXT NOT NULL UNIQUE,
  receipt_number TEXT NOT NULL UNIQUE,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  donor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  donor_name TEXT NOT NULL,
  donor_email TEXT,
  amount REAL NOT NULL CHECK(amount > 0),
  payment_method TEXT NOT NULL DEFAULT 'UPI' CHECK(payment_method IN ('UPI','UPI_QR','Simulated_Card','Simulated_NetBanking')),
  upi_vpa_masked TEXT,
  payment_status TEXT NOT NULL DEFAULT 'Successful' CHECK(payment_status IN ('Successful','Pending','Failed','Refunded')),
  is_simulated INTEGER NOT NULL DEFAULT 1,
  gateway_note TEXT DEFAULT 'Simulated Test Gateway - Not a real financial settlement',
  anonymous INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS fund_utilisation_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  allocated_amount REAL NOT NULL DEFAULT 0,
  spent_amount REAL NOT NULL DEFAULT 0,
  expense_date TEXT NOT NULL,
  vendor_or_payee TEXT,
  description TEXT,
  bill_file_path TEXT,
  disclosure_level TEXT NOT NULL DEFAULT 'Self-Reported' CHECK(disclosure_level IN (
    'Self-Reported','Documents Submitted','Admin Reviewed','Independently Audited'
  )),
  admin_review_status TEXT NOT NULL DEFAULT 'Pending Review' CHECK(admin_review_status IN ('Pending Review','Approved','Corrections Requested','Rejected')),
  admin_notes TEXT,
  submitted_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  campaign_id INTEGER REFERENCES campaigns(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  activity_date TEXT NOT NULL,
  location TEXT NOT NULL,
  reported_beneficiaries INTEGER DEFAULT 0,
  reported_expenses REAL DEFAULT 0,
  review_status TEXT NOT NULL DEFAULT 'Pending Review' CHECK(review_status IN ('Pending Review','Approved','Corrections Requested','Rejected')),
  review_notes TEXT,
  reviewed_by INTEGER REFERENCES users(id),
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS evidence_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  evidence_type TEXT NOT NULL CHECK(evidence_type IN ('Photograph','Bill/Invoice','Attendance Sheet','Field Report','Certificate')),
  title TEXT NOT NULL,
  file_path TEXT NOT NULL,
  disclosure_level TEXT NOT NULL DEFAULT 'Documents Submitted' CHECK(disclosure_level IN (
    'Self-Reported','Documents Submitted','Admin Reviewed','Independently Audited'
  )),
  verification_status TEXT NOT NULL DEFAULT 'Pending Review' CHECK(verification_status IN ('Pending Review','Approved','Corrections Requested','Rejected')),
  reviewer_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS volunteers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  skills TEXT NOT NULL DEFAULT '[]',
  interests TEXT NOT NULL DEFAULT '[]',
  preferred_cities TEXT NOT NULL DEFAULT '[]',
  availability TEXT DEFAULT 'Weekends',
  bio TEXT,
  emergency_ready INTEGER DEFAULT 0,
  hours_contributed REAL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS volunteer_opportunities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  required_skills TEXT NOT NULL DEFAULT '[]',
  cause_category TEXT NOT NULL,
  city TEXT NOT NULL,
  is_remote INTEGER DEFAULT 0,
  is_emergency INTEGER DEFAULT 0,
  commitment TEXT DEFAULT 'Flexible',
  spots_total INTEGER DEFAULT 10,
  start_date TEXT,
  status TEXT DEFAULT 'Open' CHECK(status IN ('Open','Closed','Completed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS volunteer_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opportunity_id INTEGER NOT NULL REFERENCES volunteer_opportunities(id) ON DELETE CASCADE,
  volunteer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  motivation TEXT,
  status TEXT NOT NULL DEFAULT 'Applied' CHECK(status IN ('Applied','Approved','Rejected','Completed')),
  attendance_status TEXT DEFAULT 'Not Recorded' CHECK(attendance_status IN ('Not Recorded','Present','Absent','Partial')),
  hours_logged REAL DEFAULT 0,
  certificate_issued INTEGER DEFAULT 0,
  certificate_code TEXT,
  ngo_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS beneficiary_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_code TEXT NOT NULL UNIQUE,
  beneficiary_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  matched_ngo_id INTEGER REFERENCES ngos(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK(category IN ('Education','Medical assistance','Food','Shelter','Financial support','Disaster relief','Other support')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  urgency TEXT DEFAULT 'Normal' CHECK(urgency IN ('Normal','High','Urgent')),
  consent_given INTEGER NOT NULL DEFAULT 1,
  supporting_doc_path TEXT,
  status TEXT NOT NULL DEFAULT 'Submitted' CHECK(status IN (
    'Submitted','Under Review','Matched with NGO','Assistance Approved','Assistance Provided','Rejected','Closed'
  )),
  ngo_response TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sos_emergencies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sos_code TEXT NOT NULL UNIQUE,
  reporter_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reporter_name TEXT NOT NULL,
  contact_phone_masked TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('Medical Emergency','Food Emergency','Shelter','Women Safety','Child Protection','Disaster Assistance')),
  description TEXT NOT NULL,
  city TEXT NOT NULL,
  area TEXT,
  location_consent INTEGER NOT NULL DEFAULT 0,
  latitude REAL,
  longitude REAL,
  photo_path TEXT,
  assigned_ngo_id INTEGER REFERENCES ngos(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Submitted' CHECK(status IN ('Submitted','Assigned','In Progress','Resolved','Unable to Assist')),
  response_notes TEXT,
  disclaimer_acknowledged INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS impact_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  campaign_id INTEGER REFERENCES campaigns(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  reporting_period TEXT NOT NULL,
  summary TEXT NOT NULL,
  report_type TEXT DEFAULT 'Impact Report' CHECK(report_type IN ('Impact Report','Annual Report','Financial Report')),
  planned_beneficiaries INTEGER DEFAULT 0,
  beneficiaries_reached INTEGER DEFAULT 0,
  planned_budget REAL DEFAULT 0,
  reported_spent REAL DEFAULT 0,
  key_outcomes TEXT NOT NULL DEFAULT '[]',
  disclosure_level TEXT DEFAULT 'Self-Reported' CHECK(disclosure_level IN ('Self-Reported','Documents Submitted','Admin Reviewed','Independently Audited')),
  document_path TEXT,
  published_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS complaints (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_code TEXT NOT NULL UNIQUE,
  reporter_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  target_ngo_id INTEGER REFERENCES ngos(id) ON DELETE SET NULL,
  target_campaign_id INTEGER REFERENCES campaigns(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK(category IN ('Suspicious Campaign','Inaccurate Information','Fund Misuse Concern','Beneficiary/Volunteer Issue','Platform Issue')),
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  escalation_level TEXT NOT NULL DEFAULT 'Tier 1 - Initial Triage' CHECK(escalation_level IN ('Tier 1 - Initial Triage','Tier 2 - Compliance Review','Tier 3 - Senior Admin Escalation','Resolved')),
  status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open','Under Investigation','Action Taken','Dismissed','Closed')),
  admin_response TEXT,
  handled_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT DEFAULT 'info',
  link TEXT,
  is_read INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  is_anonymous INTEGER DEFAULT 0,
  moderation_status TEXT NOT NULL DEFAULT 'Published' CHECK(moderation_status IN ('Published','Pending','Hidden')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK(event_type IN ('NGO Activity','Volunteer Drive','Fundraising Event','Community Programme')),
  event_date TEXT NOT NULL,
  city TEXT NOT NULL,
  venue TEXT,
  registration_link TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS collaborations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  cause_category TEXT NOT NULL,
  collaboration_type TEXT NOT NULL CHECK(collaboration_type IN ('Joint Activity','Shared Volunteers','Resource Sharing','Disaster Coordination')),
  description TEXT NOT NULL,
  city TEXT,
  status TEXT DEFAULT 'Open' CHECK(status IN ('Open','Partnered','Closed')),
  interested_ngo_ids TEXT DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS saved_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK(item_type IN ('ngo','campaign')),
  item_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, item_type, item_id)
);

CREATE TABLE IF NOT EXISTS government_schemes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  ministry TEXT NOT NULL,
  audience TEXT NOT NULL CHECK(audience IN ('Beneficiaries','NGOs','Both')),
  category TEXT NOT NULL,
  summary_simple TEXT NOT NULL,
  eligibility_summary TEXT NOT NULL,
  official_portal_url TEXT NOT NULL,
  source_label TEXT NOT NULL,
  state_scope TEXT DEFAULT 'All India',
  helpline TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  details TEXT,
  ip_address TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS assistant_configs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  language_code TEXT NOT NULL UNIQUE,
  language_name TEXT NOT NULL,
  welcome_message TEXT NOT NULL,
  emergency_notice TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_resets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS login_otps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  challenge_id TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pending_registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  challenge_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  phone TEXT,
  city TEXT,
  state TEXT,
  preferred_language TEXT DEFAULT 'en',
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS blogs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ngo_id INTEGER NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
  author_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK(category IN (
    'Success Stories','Education','Environment','Healthcare','Events','Fund Utilization'
  )),
  summary TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT DEFAULT '/assets/images/hero-impact.jpg',
  gallery_images TEXT DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'Published' CHECK(status IN ('Draft','Published')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes for query performance
CREATE INDEX IF NOT EXISTS idx_blogs_ngo_cat_status ON blogs(ngo_id, category, status, created_at);
CREATE INDEX IF NOT EXISTS idx_ngos_category_city ON ngos(cause_category, city, verification_status);
CREATE INDEX IF NOT EXISTS idx_campaigns_ngo_status ON campaigns(ngo_id, status, category);
CREATE INDEX IF NOT EXISTS idx_donations_campaign ON donations(campaign_id, donor_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_activities_ngo ON activities(ngo_id, campaign_id, review_status);
CREATE INDEX IF NOT EXISTS idx_beneficiary_user ON beneficiary_requests(beneficiary_user_id, matched_ngo_id, status);
CREATE INDEX IF NOT EXISTS idx_sos_status ON sos_emergencies(status, category, city);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
