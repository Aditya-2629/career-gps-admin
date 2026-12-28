import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// Round43: garbage score/date/yoe/pct admin PDF mein fake number ban
// jaata tha — score true -> "true/100", 150 -> "150/100", invalid date
// -> "Invalid Date", NaN yoe -> "NaN YOE", object jdMatch ->
// "[object Object]%". Sirf asal band-wala number; baaki honest dash.
export function safeScoreText(v) {
  const n = typeof v === 'number' ? v
    : typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v.trim()) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= 100 ? `${Math.round(n)}/100` : '—';
}
export function safeYoeText(v) {
  if (typeof v === 'number') {
    return Number.isFinite(v) && v >= 0 && v <= 60 ? `${v} YOE` : 'Not provided';
  }
  const s = typeof v === 'string' ? v.trim() : '';
  // Round51: yoe 'abc'/'72' as-is chhapta tha — sirf band-wala number
  // ya asal band text ('3-5 years' / '5+ YOE'), baaki honest.
  const num = s.match(/^(\d+(?:\.\d+)?)(?:\s*(?:years?|yrs?|yoe))?$/i);
  if (num) return Number(num[1]) <= 60 ? `${num[1]} YOE` : 'Not provided';
  return (/^\d+\s*(?:[-–]|to)\s*\d+\s*(?:years?|yrs?|yoe)$/i.test(s) || /^\d+\+\s*(?:years?|yrs?|yoe)$/i.test(s)) && s.length <= 20
    ? s : 'Not provided';
}
export function safePctText(v) {
  if (typeof v === 'number') {
    return Number.isFinite(v) && v >= 0 && v <= 100 ? `${Math.round(v)}%` : 'Not provided';
  }
  const s = typeof v === 'string' ? v.trim() : '';
  if (/^\d+(\.\d+)?%$/.test(s)) {
    const n = Number(s.slice(0, -1));
    return n <= 100 ? s : 'Not provided';
  }
  // Asal band text ("50%–79% (Moderately Targeted)") salamat.
  // Round51: 'abc%def' band ban ke chhapta tha — band sirf number se shuru.
  return /^\d+(?:\.\d+)?\s*%\s*[-–]\s*\d+(?:\.\d+)?\s*%/.test(s)
    && !/nan|infinity|\[object/i.test(s) ? s.slice(0, 80) : 'Not provided';
}
export function safeDateText(v) {
  // Round48: true -> "Jan 1, 1970", [date] -> asal date ban jaata tha.
  // Round51: number 72 -> 1970, string '72' -> 1972 fake date — number
  // sirf asal epoch-ms band (2000-2100), string sirf date-shaped.
  const ok48 = (typeof v === 'string' && /\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/.test(v.trim()))
    || (typeof v === 'number' && Number.isFinite(v) && v >= 946684800000 && v <= 4102444800000)
    || v instanceof Date;
  const d = ok48 ? new Date(v) : null;
  const use = d && !Number.isNaN(d.getTime()) ? d : new Date();
  return use.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function isNonEmpty(v) {
  if (v === undefined || v === null) return false;
  if (Array.isArray(v)) return v.some((item) => isNonEmpty(item));
  if (typeof v === 'object') return Object.keys(v).length > 0;
  return String(v).trim() !== '';
}

/**
 * Searches a list of source objects (including common nested sub-objects)
 * for the first non-empty matching key.
 */
function deepPick(sources, ...keys) {
  const expanded = [];
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    expanded.push(src);
    for (const sub of ['profile', 'visa', 'jobSearch', 'outreach', 'funnel', 'funnel90d', 'challenges', 'candidate', 'header', 'contact']) {
      if (src[sub] && typeof src[sub] === 'object') {
        expanded.push(src[sub]);
      }
    }
  }
  for (const k of keys) {
    for (const obj of expanded) {
      if (isNonEmpty(obj[k])) return obj[k];
    }
  }
  return null;
}

// Round48: object value JSON.stringify/"[object Object]" ban ke admin PDF
// mein chhapta tha — sirf asal string label, baaki honest 'Not provided'.
const str48 = (v) => (typeof v === 'string' ? v.trim() : '');
export function formatText(val) {
  if (!isNonEmpty(val)) return 'Not provided';
  if (Array.isArray(val)) {
    const joined = val
      .map((v) => (typeof v === 'object' && v !== null
        ? str48(v.name) || str48(v.skill) || str48(v.label) || str48(v.title)
        : typeof v === 'string' || typeof v === 'number' ? String(v) : ''))
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ');
    return joined || 'Not provided';
  }
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'object') {
    const str = str48(val.label) || str48(val.title) || str48(val.name)
      || str48(val.text) || str48(val.summary) || str48(val.verdict);
    return str || 'Not provided';
  }
  const s = String(val).trim();
  return s || 'Not provided';
}

function formatRoles(ep, resumeJson) {
  const raw =
    ep?.roles ||
    ep?.currentAndPastRoles ||
    ep?.experience ||
    ep?.workExperience ||
    ep?.experiences ||
    resumeJson?.experience ||
    resumeJson?.workExperience ||
    resumeJson?.experiences;

  if (!raw) return 'Not provided';
  if (typeof raw === 'string') return raw.trim() || 'Not provided';
  if (!Array.isArray(raw) || raw.length === 0) return 'Not provided';

  const lines = raw
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (!item || typeof item !== 'object') return '';
      const title = str48(item.title) || str48(item.role) || str48(item.position);
      const company = str48(item.company) || str48(item.employer) || str48(item.companyName);
      const dates =
        str48(item.dates) ||
        str48(item.duration) ||
        [str48(item.startDate), str48(item.endDate) || (item.current ? 'Present' : '')].filter(Boolean).join(' – ');
      const base = [title, company].filter(Boolean).join(' @ ');
      return dates ? `${base} (${dates})` : base;
    })
    .filter(Boolean);

  return lines.length > 0 ? lines.join('\n') : 'Not provided';
}

function formatEducation(ep, resumeJson) {
  const raw = ep?.education || resumeJson?.education;
  if (!raw) return 'Not provided';
  if (typeof raw === 'string') return raw.trim() || 'Not provided';
  const arr = Array.isArray(raw) ? raw : [raw];
  const lines = arr
    .map((edu) => {
      if (typeof edu === 'string') return edu.trim();
      if (!edu || typeof edu !== 'object') return '';
      const deg = str48(edu.degree) || str48(edu.program) || str48(edu.title);
      const inst = str48(edu.institution) || str48(edu.school) || str48(edu.university);
      const yr = str48(edu.graduationYear)
        || (typeof edu.year === 'number' ? String(edu.year) : str48(edu.year))
        || str48(edu.dates);
      return [deg, inst, yr].filter(Boolean).join(' — ');
    })
    .filter(Boolean);

  return lines.length > 0 ? lines.join('\n') : 'Not provided';
}

function formatSkills(ep, dossier, resumeJson) {
  const raw =
    ep?.topSkills ||
    ep?.skills ||
    ep?.verifiedSkills ||
    dossier?.verifiedSkills ||
    resumeJson?.skills ||
    resumeJson?.technicalSkills;

  if (!raw) return 'Not provided';
  if (typeof raw === 'string') return raw.trim() || 'Not provided';
  if (Array.isArray(raw)) {
    const items = raw
      .flatMap((s) => {
        if (typeof s === 'string') return [s.trim()];
        if (s && typeof s === 'object') {
          if (Array.isArray(s.items || s.skills)) return (s.items || s.skills).map((x) => str48(x));
          return [str48(s.name) || str48(s.skill)];
        }
        return [];
      })
      .filter(Boolean);
    return items.length > 0 ? items.slice(0, 20).join(', ') : 'Not provided';
  }
  if (typeof raw === 'object') {
    const items = Object.values(raw)
      .flatMap((v) => (Array.isArray(v) ? v : str48(v).split(',')))
      .map((s) => str48(s))
      .filter(Boolean);
    return items.length > 0 ? items.slice(0, 20).join(', ') : 'Not provided';
  }
  return 'Not provided';
}

/**
 * Generates and downloads a Crafture-branded A4 PDF brief (`Candidate_Inputs_<SafeName>.pdf`)
 * with 2 clean sections:
 *   1. Questionnaire Inputs
 *   2. Extracted Resume & Profile Summary
 */
export function downloadQuestionnairePdf(dossier = {}) {
  const lead = dossier?.lead || dossier || {};
  const qi = dossier?.questionnaireInputs || lead?.questionnaireInputs || {};
  const qa = dossier?.questionnaireAnswers || dossier?.lead?.answers || lead?.answers || {};
  const aiReport = dossier?.aiReport || lead?.aiReport || {};
  const ua = aiReport?.user_answers || dossier?.user_answers || {};
  const fs = aiReport?.funnel_stages || dossier?.funnel_stages || dossier?.funnelStages || {};
  const ep = dossier?.extractedProfile || lead?.extractedProfile || {};
  const resumeJson =
    dossier?.originalResumeJson ||
    dossier?.originalResume ||
    dossier?.resumeProfile ||
    dossier?.updatedResumeJson ||
    {};

  // Priority order for candidate questionnaire inputs
  const qSources = [qi, qa, ua, fs, lead];

  const fullName = formatText(deepPick(qSources, 'fullName', 'name', 'candidateName'));
  const email = formatText(deepPick(qSources, 'email'));
  const phone = formatText(deepPick(qSources, 'phone', 'whatsapp', 'phoneNumber'));
  const targetRole = formatText(deepPick(qSources, 'targetRole', 'role', 'jobTitle'));

  const rawSelfExp = deepPick(qSources, 'experience', 'experienceYears', 'yoe', 'yearsOfExperience');
  const selfExp = safeYoeText(rawSelfExp);

  const qLocation = formatText(deepPick(qSources, 'location', 'city', 'country', 'currentLocation'));
  const visaAuth = formatText(deepPick(qSources, 'visaStatus', 'visa', 'workAuth', 'workAuthorization'));
  const linkedinUrl = formatText(deepPick(qSources, 'linkedinUrl', 'linkedin', 'linkedinProfile'));

  const rawJdMatch = deepPick(qSources, 'jdMatch', 'jdMatchPct', 'jdMatchPercentage', 'targetedMatchPct', 'jdAlignment');
  const jdMatch = safePctText(rawJdMatch);

  const searchMethods = formatText(deepPick(qSources, 'jobSearchMethods', 'searchMethods', 'jobChannels', 'channels'));
  const externalHelp = formatText(deepPick(qSources, 'externalHelp', 'consultancy', 'usingConsultancy', 'agencyHelp'));
  const weeklyOutreach = formatText(deepPick(qSources, 'weeklyOutreach', 'outreach', 'outreachPerWeek', 'weeklyColdOutreach', 'outreachWeekly'));
  const monthlyReferrals = formatText(deepPick(qSources, 'monthlyReferrals', 'referralsMonth', 'referralsPerMonth'));

  const apps90d = formatText(deepPick(qSources, 'applications90d', 'totalApps90d', 'applicationsLast90Days', 'apps90d', 'applications', 'totalApplications'));
  const recruiterScreens = formatText(deepPick(qSources, 'recruiterScreens', 'calls90d', 'screens', 'hrScreens', 'screeningCalls'));
  const assessments = formatText(deepPick(qSources, 'assessments', 'assessments90d', 'oas', 'onlineAssessments'));
  const aiVideoScreens = formatText(deepPick(qSources, 'aiVideoScreens', 'aiInterviews90d', 'videoScreens', 'aiScreens'));
  const liveTechnicals = formatText(deepPick(qSources, 'liveTechnicals', 'techRounds90d', 'technicalRounds', 'techRounds'));
  const finalRounds = formatText(deepPick(qSources, 'finalRounds', 'finalRounds90d', 'finals', 'onsiteRounds'));
  const offers = formatText(deepPick(qSources, 'offers', 'offers90d', 'offersCount', 'offersReceived'));
  const offerStatus = formatText(deepPick(qSources, 'offerStatus', 'joiningStatus'));

  const biggestChallenge = formatText(deepPick(qSources, 'biggestChallenge', 'challenge', 'primaryChallenge'));
  const alreadyTried = formatText(deepPick(qSources, 'alreadyTried', 'whatTried', 'pastAttempts', 'triedSolutions'));
  const mainFrustration = formatText(deepPick(qSources, 'mainFrustration', 'frustration', 'notes', 'additionalNotes'));
  const dropOffStage = formatText(deepPick(qSources, 'dropOffStage', 'selfReportedDropOff', 'bottleneckStage', 'stuckStage'));

  // Extracted Resume & Profile Summary signals
  const extSources = [ep, resumeJson, dossier, lead];
  const extLocation = formatText(deepPick(extSources, 'location', 'city', 'country', 'currentLocation'));
  const rawExtYoe = deepPick(extSources, 'totalYoe', 'totalExperienceYears', 'yoe', 'experienceYears');
  const extYoe = safeYoeText(rawExtYoe);
  const inferredSpec = formatText(
    deepPick(extSources, 'inferredSpecialization', 'specialization', 'domain', 'archetype', 'primaryRole', 'targetRole')
  );
  const rolesAndCompanies = formatRoles(ep, resumeJson);
  const education = formatEducation(ep, resumeJson);
  const topSkills = formatSkills(ep, dossier, resumeJson);

  const score = safeScoreText(lead.overallScore ?? lead.score ?? lead.atsScore ?? dossier?.overallScore);
  const detectedPhase = formatText(
    ep?.detectedPhase ||
      dossier?.funnelDiagnosis?.phaseName ||
      dossier?.funnelDiagnosis?.phase ||
      lead.bottleneckPhase
  );
  const primaryBottleneck = formatText(
    ep?.primaryBottleneck ||
      dossier?.primaryBottleneck?.title ||
      dossier?.primaryBottleneck?.label ||
      dossier?.primaryBottleneck ||
      dossier?.funnelDiagnosis?.triggerReason ||
      lead.bottleneckPhase
  );
  const targetFitVerdict = formatText(
    ep?.targetFitVerdict ||
      ep?.verdict ||
      dossier?.recruiterVerdict ||
      dossier?.sixSecondRecruiterVerdict ||
      dossier?.executiveSummary
  );

  const rawDate = lead.createdAt || dossier?.createdAt;
  const assessmentDate = safeDateText(rawDate);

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
  doc.text(fullName === 'Not provided' ? 'Candidate Inputs Summary' : fullName.slice(0, 80), 14, 19);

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
    `Date: ${assessmentDate}   |   Career Health Score: ${score}   |   Detected Phase: ${detectedPhase}`,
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
      0: { cellWidth: 56, fontStyle: 'bold', fillColor: [248, 250, 249], textColor: [51, 65, 85] },
      1: { cellWidth: 'auto' },
    },
  };

  // Section 1 — Questionnaire Inputs
  autoTable(doc, {
    ...tableDefaults,
    startY: 42,
    head: [['Section 1 — Questionnaire Inputs', 'Candidate Response']],
    body: [
      ['Full Name', fullName],
      ['Email', email],
      ['Phone', phone],
      ['Target Role', targetRole],
      ['Experience (Self-Reported)', selfExp],
      ['Location', qLocation],
      ['Visa / Work Auth', visaAuth],
      ['LinkedIn URL', linkedinUrl],
      ['JD Match %', jdMatch],
      ['Job Search Methods', searchMethods],
      ['External Help / Consultancy', externalHelp],
      ['Weekly Outreach', weeklyOutreach],
      ['Monthly Referrals', monthlyReferrals],
      ['Applications (90d)', apps90d],
      ['Recruiter Screens (90d)', recruiterScreens],
      ['Assessments / OAs (90d)', assessments],
      ['AI / Video Screens (90d)', aiVideoScreens],
      ['Live Technicals (90d)', liveTechnicals],
      ['Final Rounds (90d)', finalRounds],
      ['Offers (90d)', offers],
      ['Offer / Joining Status', offerStatus],
      ['Biggest Challenge', biggestChallenge],
      ['What They Already Tried', alreadyTried],
      ['Main Frustration / Notes', mainFrustration],
      ['Self-Reported Drop-Off Stage', dropOffStage],
    ],
  });

  const nextY = (doc.lastAutoTable?.finalY || 42) + 8;

  // Section 2 — Extracted Resume & Profile Summary
  autoTable(doc, {
    ...tableDefaults,
    startY: nextY,
    head: [['Section 2 — Extracted Resume & Profile Summary', 'Auto-Extracted Signal']],
    body: [
      ['Location', extLocation],
      ['Total YOE', extYoe],
      ['Inferred Specialization', inferredSpec],
      ['Current & Past Roles / Companies', rolesAndCompanies],
      ['Education', education],
      ['Top Skills', topSkills],
      ['Detected Phase', detectedPhase],
      ['Primary Bottleneck', primaryBottleneck],
      ['Target-Fit Verdict', targetFitVerdict],
    ],
  });

  const safeName =
    (fullName === 'Not provided' ? 'Candidate' : fullName)
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '').slice(0, 60) || 'Candidate';

  doc.save(`Candidate_Inputs_${safeName}.pdf`);
}
