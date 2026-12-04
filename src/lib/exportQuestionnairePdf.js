import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

function pick(obj, ...keys) {
  if (!obj || typeof obj !== 'object') return null;
  for (const k of keys) {
    const v = obj[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') return v;
  }
  return null;
}

function formatText(val) {
  if (val === undefined || val === null) return 'Not provided';
  if (Array.isArray(val)) {
    const joined = val.map((v) => String(v).trim()).filter(Boolean).join(', ');
    return joined || 'Not provided';
  }
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  const s = String(val).trim();
  return s || 'Not provided';
}

/**
 * Generates and downloads a Crafture-branded A4 PDF brief of all candidate
 * questionnaire inputs (`Candidate_Inputs_<SafeName>.pdf`).
 */
export function downloadQuestionnairePdf(dossier = {}) {
  const lead = dossier?.lead || dossier || {};
  const qa =
    dossier?.questionnaireAnswers ||
    dossier?.lead?.answers ||
    lead?.questionnaireAnswers ||
    lead?.answers ||
    {};

  const fullName = formatText(pick(qa, 'fullName', 'name') ?? lead.name ?? lead.fullName);
  const email = formatText(pick(qa, 'email') ?? lead.email);
  const phone = formatText(pick(qa, 'phone', 'whatsapp') ?? lead.phone ?? lead.whatsapp);
  const targetRole = formatText(pick(qa, 'targetRole', 'role', 'jobTitle') ?? lead.targetRole);

  const rawExp = pick(qa, 'experience', 'yoe', 'yearsOfExperience') ?? lead.yoe;
  const experience =
    rawExp !== null && rawExp !== undefined && String(rawExp).trim() !== ''
      ? typeof rawExp === 'number'
        ? `${rawExp} YOE`
        : String(rawExp)
      : 'Not provided';

  const location = formatText(pick(qa, 'location', 'city', 'country') ?? lead.location);
  const visaAuth = formatText(pick(qa, 'visaStatus', 'visa', 'workAuth', 'workAuthorization') ?? lead.visaStatus);
  const linkedinUrl = formatText(pick(qa, 'linkedinUrl', 'linkedin', 'linkedinProfile') ?? lead.linkedinUrl);

  const rawJdMatch = pick(qa, 'jdMatch', 'jdMatchPct', 'jdMatchPercentage', 'jdAlignment');
  const jdMatch =
    rawJdMatch !== null && rawJdMatch !== undefined && String(rawJdMatch).trim() !== ''
      ? String(rawJdMatch).includes('%')
        ? String(rawJdMatch)
        : `${rawJdMatch}%`
      : 'Not provided';

  const searchMethods = formatText(pick(qa, 'jobSearchMethods', 'searchMethods', 'jobChannels', 'channels'));
  const externalHelp = formatText(pick(qa, 'externalHelp', 'consultancy', 'usingConsultancy', 'agencyHelp'));
  const weeklyOutreach = formatText(pick(qa, 'weeklyOutreach', 'outreachPerWeek', 'weeklyColdOutreach'));
  const monthlyReferrals = formatText(pick(qa, 'monthlyReferrals', 'referralsPerMonth'));

  const apps90d = formatText(pick(qa, 'applications90d', 'applications', 'apps90d', 'totalApplications'));
  const recruiterScreens = formatText(pick(qa, 'recruiterScreens', 'hrScreens', 'screeningCalls'));
  const assessments = formatText(pick(qa, 'assessments', 'oas', 'onlineAssessments'));
  const aiVideoScreens = formatText(pick(qa, 'aiVideoScreens', 'videoScreens', 'aiScreens'));
  const liveTechnicals = formatText(pick(qa, 'liveTechnicals', 'technicalRounds', 'techRounds'));
  const finalRounds = formatText(pick(qa, 'finalRounds', 'finals', 'onsiteRounds'));
  const offers = formatText(pick(qa, 'offers', 'offersCount', 'offersReceived'));
  const offerStatus = formatText(pick(qa, 'offerStatus', 'joiningStatus'));

  const biggestChallenge = formatText(pick(qa, 'biggestChallenge', 'challenge', 'primaryChallenge'));
  const alreadyTried = formatText(pick(qa, 'alreadyTried', 'whatTried', 'pastAttempts', 'triedSolutions'));
  const mainFrustration = formatText(pick(qa, 'mainFrustration', 'frustration', 'notes', 'additionalNotes'));
  const dropOffStage = formatText(pick(qa, 'dropOffStage', 'selfReportedDropOff', 'bottleneckStage', 'stuckStage'));

  const score = lead.overallScore ?? lead.score ?? lead.atsScore ?? dossier?.overallScore ?? '—';
  const detectedPhase =
    lead.bottleneckPhase ||
    dossier?.funnelDiagnosis?.phaseName ||
    dossier?.funnelDiagnosis?.phase ||
    'Not detected';
  const rawDate = lead.createdAt || dossier?.createdAt;
  const assessmentDate = rawDate
    ? new Date(rawDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    : new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(11, 26, 19); // Deep Pine #0B1A13
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setFillColor(21, 128, 61); // Forest Green #15803D accent strip
  doc.rect(0, 34, pageWidth, 1.5, 'F');

  doc.setTextColor(52, 211, 153); // Emerald #34D399
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('CRAFTURE CAREER GPS  •  CANDIDATE INPUTS BRIEF', 14, 11);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text(fullName === 'Not provided' ? 'Candidate Inputs Summary' : fullName, 14, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Target: ${targetRole}   |   Email: ${email}   |   Phone: ${phone}`,
    14,
    25.5,
    { maxWidth: pageWidth - 28 }
  );
  doc.text(
    `Date: ${assessmentDate}   |   Career Health Score: ${score}/100   |   Detected Phase: ${detectedPhase}`,
    14,
    30.5,
    { maxWidth: pageWidth - 28 }
  );

  const tableDefaults = {
    theme: 'grid',
    margin: { left: 14, right: 14 },
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [21, 128, 61], // #15803D Forest Green
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    columnStyles: {
      0: { cellWidth: 54, fontStyle: 'bold', fillColor: [248, 250, 249], textColor: [51, 65, 85] },
      1: { cellWidth: 'auto' },
    },
  };

  let cursorY = 42;

  // Section 1 — Profile & Visa Status
  autoTable(doc, {
    ...tableDefaults,
    startY: cursorY,
    head: [['Section 1 — Profile & Visa Status', 'Candidate Response']],
    body: [
      ['Full Name', fullName],
      ['Email', email],
      ['Phone', phone],
      ['Target Role', targetRole],
      ['Experience', experience],
      ['Location', location],
      ['Visa / Work Auth', visaAuth],
      ['LinkedIn URL', linkedinUrl],
    ],
  });

  cursorY = (doc.lastAutoTable?.finalY || cursorY) + 6;

  // Section 2 — Job Search & Outreach
  autoTable(doc, {
    ...tableDefaults,
    startY: cursorY,
    head: [['Section 2 — Job Search & Outreach', 'Candidate Response']],
    body: [
      ['JD Match %', jdMatch],
      ['Search Methods Selected', searchMethods],
      ['External Help / Consultancy', externalHelp],
      ['Weekly Outreach', weeklyOutreach],
      ['Monthly Referrals', monthlyReferrals],
    ],
  });

  cursorY = (doc.lastAutoTable?.finalY || cursorY) + 6;

  // Section 3 — 90-Day Hiring Funnel Inputs
  autoTable(doc, {
    ...tableDefaults,
    startY: cursorY,
    head: [['Section 3 — 90-Day Hiring Funnel Inputs', 'Reported Count / Status']],
    body: [
      ['Applications (90d)', apps90d],
      ['Recruiter Screens', recruiterScreens],
      ['Assessments / OAs', assessments],
      ['AI / Video Screens', aiVideoScreens],
      ['Live Technicals', liveTechnicals],
      ['Final Rounds', finalRounds],
      ['Offers', offers],
      ['Offer / Joining Status', offerStatus],
    ],
  });

  cursorY = (doc.lastAutoTable?.finalY || cursorY) + 6;

  // Section 4 — Challenges & Past Attempts
  autoTable(doc, {
    ...tableDefaults,
    startY: cursorY,
    head: [['Section 4 — Challenges & Past Attempts', 'Candidate Notes']],
    body: [
      ['Biggest Challenge', biggestChallenge],
      ['What They Already Tried', alreadyTried],
      ['Main Frustration / Notes', mainFrustration],
      ['Self-Reported Drop-Off Stage', dropOffStage],
    ],
  });

  const safeName = (fullName === 'Not provided' ? 'Candidate' : fullName)
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Candidate';

  doc.save(`Candidate_Inputs_${safeName}.pdf`);
}
