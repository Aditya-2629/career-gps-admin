// Round81 (28 Dec live): admin dossier khali tha — backend
// questionnaireAnswers NESTED bhejta hai (setupAndProfile /
// searchAndOutreach / funnel90d / challengesAndHistory / rawAnswers)
// aur questionnaireInputs FLAT alag key-names ke saath (screens90d…),
// jabki ProfileTab sirf flat qa[key] padhta tha. Visa/funnel candidate
// ne bhara tha, admin ko "Not provided" dikhta tha.
// Yeh helper teeno shapes ko ek flat map mein laata hai; pehle mila
// non-empty value jeet-ta hai, kuch invent nahi hota.

const NESTED_GROUPS = [
  'setupAndProfile',
  'searchAndOutreach',
  'funnel90d',
  'challengesAndHistory',
  'rawAnswers',
  'profile',
  'visa',
  'jobSearch',
  'outreach',
  'funnel',
  'challenges',
];

// Backend questionnaireInputs / raw answer key -> ProfileTab key.
const ALIASES = {
  visa: 'visaStatus',
  workAuth: 'visaStatus',
  workAuthorization: 'visaStatus',
  targetedMatchPct: 'jdMatchPct',
  jdMatch: 'jdMatchPct',
  outreach: 'weeklyOutreach',
  outreachPerWeek: 'weeklyOutreach',
  referralsMonth: 'monthlyReferrals',
  referralsPerMonth: 'monthlyReferrals',
  screens90d: 'recruiterScreens',
  screens: 'recruiterScreens',
  assessments90d: 'assessments',
  aiScreens90d: 'aiInterviews',
  aiVideoScreens: 'aiInterviews',
  liveTechnicals90d: 'technicalRounds',
  liveTechnicals: 'technicalRounds',
  technicals: 'technicalRounds',
  finalRounds90d: 'finalRounds',
  finals: 'finalRounds',
  offers90d: 'offers',
  joiningStatus: 'offerStatus',
  frustration: 'mainFrustration',
  DropOffStage: 'dropOffStage',
  linkedin: 'linkedinUrl',
  name: 'fullName',
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const hasVal = (v) => v !== undefined && v !== null && v !== '';

/** Composite answer object ({visa, location, sponsor}) se scalar nikalo. */
function scalarOf(key, v) {
  if (!isObj(v)) return v;
  if (key === 'visaStatus' || key === 'visa') return v.visa ?? v.status ?? v.label ?? null;
  if (key === 'location') return v.location ?? v.label ?? null;
  if (key === 'experience') return v.experience ?? v.years ?? v.label ?? null;
  return v.label ?? v.value ?? v.text ?? null;
}

export function flattenQuestionnaire(...sources) {
  const out = {};
  const put = (key, v) => {
    if (!key || !hasVal(v)) return;
    const canonical = ALIASES[key] || key;
    const scalar = scalarOf(canonical, v);
    if (!hasVal(scalar)) return;
    if (!hasVal(out[canonical])) out[canonical] = scalar;
    // Original key bhi rakho taaki purane pick() aliases chalte rahein.
    if (!hasVal(out[key])) out[key] = scalar;
  };
  const walk = (obj, depth) => {
    if (!isObj(obj) || depth > 3) return;
    for (const [k, v] of Object.entries(obj)) {
      if (NESTED_GROUPS.includes(k) && isObj(v)) {
        walk(v, depth + 1);
        // funnel90d group ke andar ke keys upar bhi aayein (put ho chuke).
        continue;
      }
      if (isObj(v) && (k === 'visa' || k === 'location' || k === 'experience')) {
        // Composite: {visa, location, sponsor, jobType}
        for (const [ik, iv] of Object.entries(v)) put(ik, iv);
        put(k, v);
        continue;
      }
      put(k, v);
    }
  };
  for (const src of sources) walk(src, 0);
  return out;
}
