const db = require('../config/db');

/**
 * Builds the 6-step reported journey for a donation (or campaign):
 * 1. Donation Recorded
 * 2. Campaign Fund Allocation Reported
 * 3. Expense Details Submitted
 * 4. Supporting Evidence Uploaded
 * 5. Activity Report Published
 * 6. Impact Report Published
 *
 * Explicitly distinguishes Self-Reported, Documents Submitted, Admin Reviewed,
 * and Independently Audited states, and never claims guaranteed offline spending.
 */
function buildDonationJourney(donationId) {
  const donation = db.get(`
    SELECT d.*, c.title AS campaign_title, c.category AS campaign_category, c.target_amount,
           c.amount_collected, c.planned_beneficiaries, c.reported_beneficiaries, c.beneficiary_info,
           n.name AS ngo_name, n.city AS ngo_city, n.state AS ngo_state, n.address AS ngo_address,
           n.verification_status AS ngo_verification_status, n.registration_number AS ngo_registration_number,
           n.darpan_id AS ngo_darpan_id, n.mca_cin AS ngo_mca_cin, n.pan_80g_status AS ngo_80g_status,
           n.upi_id AS ngo_upi_id, n.contact_email AS ngo_contact_email, n.contact_phone AS ngo_contact_phone,
           n.mission AS ngo_mission, n.last_reviewed_at AS ngo_last_reviewed_at
    FROM donations d
    JOIN campaigns c ON c.id = d.campaign_id
    JOIN ngos n ON n.id = d.ngo_id
    WHERE d.id = ?
  `, [donationId]);

  if (!donation) return null;

  const utilisation = db.all(`
    SELECT * FROM fund_utilisation_reports
    WHERE campaign_id = ?
    ORDER BY expense_date DESC, id DESC
  `, [donation.campaign_id]);

  const activities = db.all(`
    SELECT * FROM activities
    WHERE campaign_id = ?
    ORDER BY activity_date DESC, id DESC
  `, [donation.campaign_id]);

  const evidence = db.all(`
    SELECT e.*, a.title AS activity_title
    FROM evidence_records e
    JOIN activities a ON a.id = e.activity_id
    WHERE a.campaign_id = ?
    ORDER BY e.created_at DESC
  `, [donation.campaign_id]);

  const impactReports = db.all(`
    SELECT * FROM impact_reports
    WHERE campaign_id = ? OR (ngo_id = ? AND campaign_id IS NULL)
    ORDER BY published_at DESC
  `, [donation.campaign_id, donation.ngo_id]);

  const totalAllocated = utilisation.reduce((s, u) => s + Number(u.allocated_amount || 0), 0);
  const totalSpent = utilisation.reduce((s, u) => s + Number(u.spent_amount || 0), 0);
  const hasReviewedExpense = utilisation.some((u) => u.admin_review_status === 'Approved');
  const hasAuditedReport = utilisation.some((u) => u.disclosure_level === 'Independently Audited')
    || impactReports.some((r) => r.disclosure_level === 'Independently Audited');
  const hasReviewedActivity = activities.some((a) => a.review_status === 'Approved');
  const hasReviewedEvidence = evidence.some((e) => e.verification_status === 'Approved');

  const steps = [
    {
      step: 1,
      title: 'Donation Recorded',
      completed: donation.payment_status === 'Successful',
      disclosure_level: donation.is_simulated ? 'Simulated Test Record' : 'Payment Gateway Confirmed',
      timestamp: donation.created_at,
      summary: `Reference ${donation.reference_id} for ₹${Number(donation.amount).toLocaleString('en-IN')} via ${donation.payment_method} (${donation.payment_status}).`
    },
    {
      step: 2,
      title: 'Campaign Fund Allocation Reported',
      completed: totalAllocated > 0,
      disclosure_level: totalAllocated > 0 ? (hasReviewedExpense ? 'Admin Reviewed' : 'Self-Reported') : 'Pending NGO Entry',
      timestamp: utilisation[0]?.created_at || null,
      summary: totalAllocated > 0
        ? `NGO reported ₹${totalAllocated.toLocaleString('en-IN')} allocated across ${utilisation.length} budget head(s) for "${donation.campaign_title}".`
        : 'NGO has not yet published budget allocation lines for this campaign.'
    },
    {
      step: 3,
      title: 'Expense Details Submitted',
      completed: totalSpent > 0,
      disclosure_level: hasAuditedReport
        ? 'Independently Audited'
        : hasReviewedExpense
          ? 'Admin Reviewed'
          : utilisation.some((u) => u.bill_file_path)
            ? 'Documents Submitted'
            : totalSpent > 0 ? 'Self-Reported' : 'Awaiting Submission',
      timestamp: utilisation[0]?.expense_date || null,
      summary: totalSpent > 0
        ? `₹${totalSpent.toLocaleString('en-IN')} reported spent out of ₹${Number(donation.amount_collected).toLocaleString('en-IN')} collected.`
        : 'No expenditure entries submitted yet.'
    },
    {
      step: 4,
      title: 'Supporting Evidence Uploaded',
      completed: evidence.length > 0,
      disclosure_level: hasReviewedEvidence ? 'Admin Reviewed' : (evidence.length > 0 ? 'Documents Submitted' : 'Not Uploaded Yet'),
      timestamp: evidence[0]?.created_at || null,
      summary: evidence.length > 0
        ? `${evidence.length} supporting artifact(s) uploaded (photos, bills, attendance sheets).`
        : 'Waiting for supporting photographs or vendor invoices.'
    },
    {
      step: 5,
      title: 'Activity Report Published',
      completed: activities.length > 0,
      disclosure_level: hasReviewedActivity ? 'Admin Reviewed' : (activities.length > 0 ? 'Self-Reported' : 'Pending Activity'),
      timestamp: activities[0]?.activity_date || null,
      summary: activities.length > 0
        ? `${activities.length} field activity report(s) published covering ${activities.reduce((s, a) => s + Number(a.reported_beneficiaries || 0), 0)} reported beneficiaries.`
        : 'No field activity reports published for this campaign yet.'
    },
    {
      step: 6,
      title: 'Impact Report Published',
      completed: impactReports.length > 0,
      disclosure_level: impactReports[0]?.disclosure_level || 'Pending Report',
      timestamp: impactReports[0]?.published_at || null,
      summary: impactReports.length > 0
        ? `${impactReports.length} outcome report(s) published: "${impactReports[0].title}".`
        : 'Final outcome evaluation report not published yet.'
    }
  ];

  return {
    donation,
    financial_overview: {
      campaign_target_inr: Number(donation.target_amount),
      campaign_collected_inr: Number(donation.amount_collected),
      reported_allocated_inr: totalAllocated,
      reported_spent_inr: totalSpent,
      remaining_recorded_balance_inr: Math.max(0, Number(donation.amount_collected) - totalSpent)
    },
    steps,
    utilisation_reports: utilisation,
    activities,
    evidence_records: evidence,
    impact_reports: impactReports,
    transparency_notice: 'SevaSetu separates payment confirmation records from NGO-reported expenditure. Uploaded bills and photos are labelled by review stage (Self-Reported, Documents Submitted, Admin Reviewed, or Independently Audited) and do not constitute a platform guarantee of offline fund usage.'
  };
}

module.exports = { buildDonationJourney };
