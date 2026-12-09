/**
 * Mongoose Schemas for MongoDB Deployment (Module 03 Reference & Adapter)
 * Mirrors the relational schema in database/schema.sql for all 17+ core collections.
 */
const mongoose = require('mongoose');
const { Schema } = mongoose;

const UserSchema = new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, index: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['ngo_admin', 'donor', 'volunteer', 'beneficiary', 'super_admin'], required: true },
  phone: String,
  city: String,
  state: String,
  preferredLanguage: { type: String, default: 'en' },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

const NgoSchema = new Schema({
  ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, index: true },
  slug: { type: String, required: true, unique: true },
  tagline: String,
  mission: { type: String, required: true },
  causeCategory: { type: String, required: true, index: true },
  registrationNumber: String,
  darpanId: String,
  mcaCin: String,
  pan80gStatus: String,
  verificationStatus: {
    type: String,
    enum: ['Not Submitted', 'Pending Review', 'Verified', 'Rejected', 'Additional Information Required', 'Verification Expired / Renewal Required', 'Suspended'],
    default: 'Not Submitted'
  },
  lastReviewedAt: Date,
  lastReviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  reviewNotes: String,
  city: { type: String, required: true, index: true },
  state: { type: String, required: true },
  address: String,
  latitude: Number,
  longitude: Number,
  upiId: String
}, { timestamps: true });

const NgoDocumentSchema = new Schema({
  ngoId: { type: Schema.Types.ObjectId, ref: 'Ngo', required: true },
  docType: { type: String, required: true },
  title: { type: String, required: true },
  filePath: { type: String, required: true },
  reviewStatus: { type: String, enum: ['Pending Review', 'Approved', 'Rejected', 'Needs Clarification'], default: 'Pending Review' },
  reviewerNotes: String
}, { timestamps: true });

const CampaignSchema = new Schema({
  ngoId: { type: Schema.Types.ObjectId, ref: 'Ngo', required: true, index: true },
  title: { type: String, required: true },
  description: { type: String, required: true },
  category: { type: String, required: true, index: true },
  targetAmount: { type: Number, required: true },
  amountCollected: { type: Number, default: 0 },
  plannedBeneficiaries: { type: Number, default: 0 },
  reportedBeneficiaries: { type: Number, default: 0 },
  startDate: Date,
  endDate: Date,
  beneficiaryInfo: String,
  photoUrl: String,
  status: { type: String, enum: ['Draft', 'Active', 'Paused', 'Completed', 'Flagged', 'Removed'], default: 'Active' }
}, { timestamps: true });

const DonationSchema = new Schema({
  referenceId: { type: String, required: true, unique: true },
  receiptNumber: { type: String, required: true, unique: true },
  campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
  ngoId: { type: Schema.Types.ObjectId, ref: 'Ngo', required: true },
  donorUserId: { type: Schema.Types.ObjectId, ref: 'User' },
  donorName: { type: String, required: true },
  amount: { type: Number, required: true },
  paymentMethod: { type: String, enum: ['UPI', 'UPI_QR', 'Simulated_Card', 'Simulated_NetBanking'], default: 'UPI' },
  upiVpaMasked: String,
  paymentStatus: { type: String, enum: ['Successful', 'Pending', 'Failed', 'Refunded'], default: 'Successful' },
  isSimulated: { type: Boolean, default: true }
}, { timestamps: true });

const FundUtilisationSchema = new Schema({
  ngoId: { type: Schema.Types.ObjectId, ref: 'Ngo', required: true },
  campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
  title: { type: String, required: true },
  category: String,
  allocatedAmount: Number,
  spentAmount: Number,
  expenseDate: Date,
  billFilePath: String,
  disclosureLevel: { type: String, enum: ['Self-Reported', 'Documents Submitted', 'Admin Reviewed', 'Independently Audited'], default: 'Self-Reported' },
  adminReviewStatus: { type: String, enum: ['Pending Review', 'Approved', 'Corrections Requested', 'Rejected'], default: 'Pending Review' }
}, { timestamps: true });

const ActivitySchema = new Schema({
  ngoId: { type: Schema.Types.ObjectId, ref: 'Ngo', required: true },
  campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign' },
  title: { type: String, required: true },
  description: { type: String, required: true },
  activityDate: Date,
  location: String,
  reportedBeneficiaries: Number,
  reportedExpenses: Number,
  reviewStatus: { type: String, enum: ['Pending Review', 'Approved', 'Corrections Requested', 'Rejected'], default: 'Pending Review' },
  reviewNotes: String
}, { timestamps: true });

const EvidenceSchema = new Schema({
  activityId: { type: Schema.Types.ObjectId, ref: 'Activity', required: true },
  ngoId: { type: Schema.Types.ObjectId, ref: 'Ngo', required: true },
  evidenceType: String,
  title: String,
  filePath: String,
  disclosureLevel: String,
  verificationStatus: { type: String, default: 'Pending Review' }
}, { timestamps: true });

const VolunteerSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', unique: true, required: true },
  skills: [String],
  interests: [String],
  preferredCities: [String],
  availability: String,
  emergencyReady: Boolean
}, { timestamps: true });

const VolunteerApplicationSchema = new Schema({
  opportunityId: { type: Schema.Types.ObjectId, required: true },
  volunteerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  ngoId: { type: Schema.Types.ObjectId, ref: 'Ngo', required: true },
  status: { type: String, enum: ['Applied', 'Approved', 'Rejected', 'Completed'], default: 'Applied' },
  attendanceStatus: String,
  hoursLogged: Number,
  certificateIssued: Boolean
}, { timestamps: true });

const BeneficiaryRequestSchema = new Schema({
  requestCode: { type: String, unique: true, required: true },
  beneficiaryUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  matchedNgoId: { type: Schema.Types.ObjectId, ref: 'Ngo' },
  category: String,
  title: String,
  description: String,
  city: String,
  state: String,
  status: { type: String, enum: ['Submitted', 'Under Review', 'Matched with NGO', 'Assistance Approved', 'Assistance Provided', 'Rejected', 'Closed'], default: 'Submitted' },
  ngoResponse: String
}, { timestamps: true });

const ImpactReportSchema = new Schema({
  ngoId: { type: Schema.Types.ObjectId, ref: 'Ngo', required: true },
  campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign' },
  title: String,
  reportingPeriod: String,
  summary: String,
  beneficiariesReached: Number,
  disclosureLevel: String
}, { timestamps: true });

const ComplaintSchema = new Schema({
  ticketCode: { type: String, unique: true, required: true },
  reporterUserId: { type: Schema.Types.ObjectId, ref: 'User' },
  targetNgoId: { type: Schema.Types.ObjectId, ref: 'Ngo' },
  category: String,
  subject: String,
  description: String,
  escalationLevel: String,
  status: String,
  adminResponse: String
}, { timestamps: true });

const NotificationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  title: String,
  message: String,
  type: String,
  isRead: { type: Boolean, default: false }
}, { timestamps: true });

const FeedbackSchema = new Schema({
  ngoId: { type: Schema.Types.ObjectId, ref: 'Ngo', required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User' },
  authorName: String,
  authorRole: String,
  rating: Number,
  comment: String,
  moderationStatus: { type: String, default: 'Published' }
}, { timestamps: true });

const VerificationHistorySchema = new Schema({
  ngoId: { type: Schema.Types.ObjectId, ref: 'Ngo', required: true },
  previousStatus: String,
  newStatus: String,
  notes: String,
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const EventSchema = new Schema({
  ngoId: { type: Schema.Types.ObjectId, ref: 'Ngo', required: true },
  title: String,
  description: String,
  eventType: String,
  eventDate: Date,
  city: String,
  venue: String
}, { timestamps: true });

module.exports = {
  UserSchema,
  NgoSchema,
  NgoDocumentSchema,
  CampaignSchema,
  DonationSchema,
  FundUtilisationSchema,
  ActivitySchema,
  EvidenceSchema,
  VolunteerSchema,
  VolunteerApplicationSchema,
  BeneficiaryRequestSchema,
  ImpactReportSchema,
  ComplaintSchema,
  NotificationSchema,
  FeedbackSchema,
  VerificationHistorySchema,
  EventSchema
};
