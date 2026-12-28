// Round81 admin proof: dossier flatten + stage select/verify.
// Run: node src/lib/round81.test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import { flattenQuestionnaire } from './questionnaireFlatten.js';

let n = 0;
const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m); };

// Backend asal shape: nested questionnaireAnswers + flat questionnaireInputs
const nested = {
  setupAndProfile: { fullName: 'A Candidate', visaStatus: 'F1 OPT / STEM OPT / CPT', location: 'Austin, Texas', experience: '4 yrs' },
  searchAndOutreach: { targetedMatchPct: '50%–79%', searchMethods: ['LinkedIn Easy Apply'], externalHelp: 'No — Solo', outreachPerWeek: 10, referralsPerMonth: 2 },
  funnel90d: { applications90d: 120, recruiterScreens: 8, assessments: 5, aiInterviews: 3, technicalRounds: 4, finalRounds: 2, offers: 0, joiningStatus: 'No Offer Yet' },
  challengesAndHistory: { biggestChallenge: 'No calls', alreadyTried: ['Rewrote resume for ATS'], frustration: 'Ghosted', dropOffStage: 'Screen' },
  rawAnswers: { visa: 'F1 OPT / STEM OPT / CPT', funnel90d: { applications90d: 120 } },
};
const inputs = { visaStatus: 'F1 OPT / STEM OPT / CPT', screens90d: 8, assessments90d: 5, aiScreens90d: 3, liveTechnicals90d: 4, finalRounds90d: 2, offers90d: 0, weeklyOutreach: 10, monthlyReferrals: 2 };

const flat = flattenQuestionnaire(nested, inputs);
ok(flat.visaStatus === 'F1 OPT / STEM OPT / CPT', '(1) visa nested se flat');
ok(flat.applications90d === 120 && flat.recruiterScreens === 8 && flat.aiInterviews === 3, '(1) funnel nested se flat');
ok(flat.technicalRounds === 4 && flat.finalRounds === 2 && flat.offers === 0, '(1) funnel 0 offers bhi value hai, khali nahi');
ok(flat.jdMatchPct === '50%–79%' && flat.weeklyOutreach === 10 && flat.monthlyReferrals === 2, '(1) search/outreach aliases');
ok(flat.mainFrustration === 'Ghosted' && flat.offerStatus === 'No Offer Yet', '(1) challenge/offer aliases');
ok(Array.isArray(flat.searchMethods) && flat.searchMethods.length === 1, '(1) pills array preserved');

const inputsOnly = flattenQuestionnaire(null, inputs);
ok(inputsOnly.recruiterScreens === 8 && inputsOnly.aiInterviews === 3 && inputsOnly.technicalRounds === 4,
  '(1) sirf questionnaireInputs (screens90d…) se bhi funnel bharta hai');

const composite = flattenQuestionnaire({ visa: { visa: 'H-1B (Transfer / Cap)', location: 'Remote Only', sponsor: 'Yes, now' } });
ok(composite.visaStatus === 'H-1B (Transfer / Cap)' && composite.location === 'Remote Only' && composite.sponsor === 'Yes, now',
  '(1) composite visa object scalar banta hai');

ok(Object.keys(flattenQuestionnaire(null, undefined, {})).length === 0, '(1) khali input = khali, invent nahi');

const drawer = fs.readFileSync(new URL('../components/crm/CandidateDossierDrawer.jsx', import.meta.url), 'utf8');
ok(drawer.includes('flattenQuestionnaire(') && drawer.includes('dossier?.questionnaireInputs'),
  '(1) drawer flatten wired (nested + inputs)');

const crm = fs.readFileSync(new URL('../pages/CandidatesCRMPage.jsx', import.meta.url), 'utf8');
ok(crm.includes('aria-label="Pipeline stage"') && crm.includes('handleMoveStage(row.original'),
  '(2) table mein stage select (badge-only nahi)');
ok(crm.includes('savedStage !== targetStage'), '(2) server response se stage verify, jhootha toast nahi');

const kanban = fs.readFileSync(new URL('../components/crm/KanbanBoard.jsx', import.meta.url), 'utf8');
ok(kanban.includes('aria-label="Move to stage"'), '(2) kanban card stage select (touch drag fallback)');

console.log(`ROUND81-ADMIN ${n}/${n} PASS`);
