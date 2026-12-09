const db = require('../config/db');

/**
 * Computes transparent, formula-driven Impact Scorecard indicators for an NGO.
 * Every indicator exposes its exact numerator, denominator, and methodology—never an arbitrary trust score.
 */
function computeNgoScorecard(ngoId) {
  const ngo = db.get('SELECT * FROM ngos WHERE id = ?', [ngoId]);
  if (!ngo) return null;

  const campaigns = db.all('SELECT * FROM campaigns WHERE ngo_id = ?', [ngoId]);
  const utilisation = db.all('SELECT * FROM fund_utilisation_reports WHERE ngo_id = ?', [ngoId]);
  const activities = db.all('SELECT * FROM activities WHERE ngo_id = ?', [ngoId]);
  const evidence = db.all('SELECT * FROM evidence_records WHERE ngo_id = ?', [ngoId]);
  const impactReports = db.all('SELECT * FROM impact_reports WHERE ngo_id = ?', [ngoId]);
  const feedback = db.all("SELECT * FROM feedback WHERE ngo_id = ? AND moderation_status = 'Published'", [ngoId]);
  const volunteerApps = db.all("SELECT COUNT(DISTINCT volunteer_user_id) AS cnt FROM volunteer_applications WHERE ngo_id = ? AND status IN ('Approved','Completed')", [ngoId]);

  const totalCollected = campaigns.reduce((sum, c) => sum + Number(c.amount_collected || 0), 0);
  const totalReportedSpent = utilisation.reduce((sum, u) => sum + Number(u.spent_amount || 0), 0);
  const totalAllocated = utilisation.reduce((sum, u) => sum + Number(u.allocated_amount || 0), 0);
  const completedActivities = activities.filter((a) => a.review_status === 'Approved').length;
  const reportedBeneficiaries = activities.reduce((sum, a) => sum + Number(a.reported_beneficiaries || 0), 0);

  // 1. Registration verification indicator
  const verificationScoreMap = {
    'Verified': 100,
    'Pending Review': 45,
    'Additional Information Required': 40,
    'Verification Expired / Renewal Required': 20,
    'Not Submitted': 0,
    'Rejected': 0,
    'Suspended': 0
  };
  const verificationScore = verificationScoreMap[ngo.verification_status] ?? 0;

  // 2. Financial reporting completeness (50% reported spend vs collected + 50% bills/admin review backing)
  let financialScore = 0;
  let financialMethodology = 'No campaign collections recorded yet.';
  if (totalCollected > 0) {
    const spendRatio = Math.min(1, totalReportedSpent / totalCollected);
    const backedReports = utilisation.filter((u) => u.bill_file_path || u.admin_review_status === 'Approved').length;
    const backingRatio = utilisation.length > 0 ? backedReports / utilisation.length : 0;
    financialScore = Math.round((spendRatio * 50) + (backingRatio * 50));
    financialMethodology = `50% × min(1, ₹${totalReportedSpent.toLocaleString('en-IN')} reported spent / ₹${totalCollected.toLocaleString('en-IN')} collected) + 50% × (${backedReports}/${utilisation.length} reports with bill/admin review).`;
  } else if (utilisation.length > 0) {
    financialScore = 50;
    financialMethodology = `${utilisation.length} utilisation report(s) filed with zero campaign collections recorded.`;
  }

  // 3. Activity reporting frequency (25 pts per activity report, capped at 100; approved gets full weight, pending gets half)
  const weightedActivities = activities.reduce((acc, a) => {
    if (a.review_status === 'Approved') return acc + 1;
    if (a.review_status === 'Pending Review') return acc + 0.5;
    return acc;
  }, 0);
  const activityScore = Math.min(100, Math.round(weightedActivities * 25));

  // 4. Evidence availability (% of activities with >=1 supporting evidence record)
  const activityIdsWithEvidence = new Set(evidence.map((e) => e.activity_id));
  const activitiesWithEvidence = activities.filter((a) => activityIdsWithEvidence.has(a.id)).length;
  const evidenceScore = activities.length > 0
    ? Math.round((activitiesWithEvidence / activities.length) * 100)
    : 0;

  // 5. Beneficiary & community feedback (transparent average, null if no ratings)
  const avgRating = feedback.length > 0
    ? Number((feedback.reduce((s, f) => s + Number(f.rating), 0) / feedback.length).toFixed(2))
    : null;
  const feedbackScore = avgRating !== null ? Math.round((avgRating / 5) * 100) : null;

  return {
    ngo_id: ngo.id,
    ngo_name: ngo.name,
    verification_status: ngo.verification_status,
    summary: {
      total_campaigns: campaigns.length,
      funds_collected_inr: totalCollected,
      reported_funds_allocated_inr: totalAllocated,
      reported_funds_utilised_inr: totalReportedSpent,
      remaining_funds_inr: Math.max(0, totalCollected - totalReportedSpent),
      activities_total: activities.length,
      activities_approved: completedActivities,
      reported_beneficiaries_reached: reportedBeneficiaries,
      volunteers_participating: volunteerApps[0]?.cnt || 0,
      published_impact_reports: impactReports.length
    },
    indicators: [
      {
        key: 'registration_verification',
        label: 'Registration Verification',
        score: verificationScore,
        status_label: ngo.verification_status,
        methodology: 'Admin review outcome of submitted statutory documents: Verified = 100, Pending/Info Needed = 40–45, Expired = 20, Not Submitted/Rejected/Suspended = 0.'
      },
      {
        key: 'financial_reporting_completeness',
        label: 'Financial Reporting Completeness',
        score: financialScore,
        status_label: `${utilisation.length} report(s)`,
        methodology: financialMethodology
      },
      {
        key: 'activity_reporting_frequency',
        label: 'Activity Reporting Frequency',
        score: activityScore,
        status_label: `${completedActivities} approved / ${activities.length} total`,
        methodology: '25 points per admin-approved activity report (12.5 points while pending review), capped at 100.'
      },
      {
        key: 'evidence_availability',
        label: 'Evidence Availability',
        score: evidenceScore,
        status_label: `${activitiesWithEvidence}/${activities.length} activities documented`,
        methodology: 'Percentage of submitted activity reports backed by at least one uploaded photograph, bill, or field record.'
      },
      {
        key: 'beneficiary_feedback',
        label: 'Community & Beneficiary Feedback',
        score: feedbackScore,
        status_label: avgRating !== null ? `${avgRating}/5 (${feedback.length} reviews)` : 'No published reviews yet',
        methodology: 'Normalized published rating: (Mean Rating / 5) × 100. Shown as N/A when fewer than 1 published review exists.'
      }
    ],
    disclaimer: 'Indicators reflect documented disclosures and admin review states on SevaSetu. They are not a guarantee of offline fund usage.'
  };
}

module.exports = { computeNgoScorecard };
