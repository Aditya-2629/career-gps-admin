import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  MessageSquare,
  ListChecks,
  Linkedin,
  FileText,
  Clock,
} from 'lucide-react';
import { Badge } from '../ui/Primitives';
import {
  normalizeShipGate,
  scoreBreakdownRows,
  keywordAlignmentDisplay,
  linkedinDisplay,
  prepDisplay,
  diagnosisDisplay,
  triageDisplay,
  priorityActionRows,
  commentText,
  countDisplay,
  attemptRows,
  latestAttemptDisplay,
} from '../../lib/v2Display';

/* V2 review tab for the candidate dossier.
 * Renders only what the dossier `v2` object actually returns — missing
 * fields show as "not returned / not assessed", never as invented numbers. */
export default function V2DossierSection({ v2, attempts, fallbackSource }) {
  if (!v2 || typeof v2 !== 'object') {
    return (
      <div className="space-y-4">
        <AttemptsSection attempts={attempts} fallbackSource={fallbackSource} />
        <div className="rounded-lg border border-dashed border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
        <ShieldCheck className="mx-auto mb-2 h-5 w-5 text-slate-400" />
        V2 dossier fields were not returned by the backend for this candidate
        yet. Nothing is shown here rather than guessed — ship-gate, LinkedIn
        truth checks, keyword alignment and prep status will appear once the
        V2 dossier API returns them.
        </div>
      </div>
    );
  }

  const gate = normalizeShipGate(v2);
  const triage = triageDisplay(v2.adminTriage);
  const needsReview = v2.needsAdminReview === true;
  const candidateComment = commentText(v2.candidateComment);
  const commentResponse = commentText(v2.commentResponse);
  const diagnosis = diagnosisDisplay(v2.diagnosis);
  const breakdown = scoreBreakdownRows(v2.score_breakdown);
  const keywords = keywordAlignmentDisplay(v2.keyword_alignment);
  const linkedin = linkedinDisplay(v2.linkedin);
  const prep = prepDisplay(v2.prep);
  const actions = priorityActionRows(v2.priorityActions, 3);

  return (
    <div className="space-y-4">
      {/* Ship gate */}
      {gate.present &&
        (gate.blocked ? (
          <div
            role="alert"
            className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
              Needs review — delivery allowed
            </div>
            {gate.reasons.length > 0 ? (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-9 text-xs text-amber-800">
                {gate.reasons.map((reason, i) => (
                  <li key={i}>{reason}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 pl-6 text-xs text-amber-700">
                No reasons returned by the backend.
              </p>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            Ship-gate clear — safe to deliver
          </div>
        ))}

      <AttemptsSection attempts={attempts} fallbackSource={fallbackSource} />

      {/* Triage / review / diagnosis */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Admin Triage</div>
          <div className="mt-1 text-sm font-semibold text-[#0F172A]">
            {triage.present ? triage.label || 'Not recorded' : 'Not recorded'}
          </div>
          {triage.detail && (
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              {triage.detail}
            </p>
          )}
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Needs Admin Review</div>
          <div className="mt-1.5">
            {needsReview ? (
              <Badge tone="amber">
                <AlertTriangle className="h-3 w-3" /> Needs review
              </Badge>
            ) : (
              <Badge tone="emerald">No</Badge>
            )}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Diagnosis Bottleneck</div>
          <div className="mt-1 text-sm font-semibold text-rose-600">
            {diagnosis.bottleneck || 'Not recorded'}
          </div>
          {diagnosis.summary && (
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              {diagnosis.summary}
            </p>
          )}
        </div>
      </div>

      {/* Priority actions (max 3) */}
      {actions.length > 0 && (
        <div className="rounded-lg border border-[#E2E8F0] p-4">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <ListChecks className="h-3.5 w-3.5" />
            Priority Actions (top {actions.length})
          </h3>
          <ol className="mt-2 space-y-1.5 text-xs text-slate-700">
            {actions.map((action, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="font-mono-num flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#DCFCE7] text-[10px] font-semibold text-[#15803D]">
                  {i + 1}
                </span>
                <span>
                  <strong className="text-[#0F172A]">{action.title}</strong>
                  {action.detail && (
                    <span className="text-slate-500"> — {action.detail}</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Candidate comment + response */}
      {(candidateComment || commentResponse) && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-[#E2E8F0] p-4">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <MessageSquare className="h-3.5 w-3.5" />
              Candidate Comment
            </h3>
            <p className="mt-2 text-xs leading-relaxed whitespace-pre-wrap text-slate-700">
              {candidateComment || 'No comment from the candidate.'}
            </p>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-800">
              <MessageSquare className="h-3.5 w-3.5" />
              Comment Response (in report)
            </h3>
            <p className="mt-2 text-xs leading-relaxed whitespace-pre-wrap text-slate-700">
              {commentResponse ||
                'No comment response returned — check the candidate comment was addressed.'}
            </p>
          </div>
        </div>
      )}

      {/* Score breakdown — honest, null = not assessed */}
      <div className="rounded-lg border border-[#E2E8F0] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Score Breakdown
        </h3>
        {breakdown.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            No score breakdown returned for this candidate.
          </p>
        ) : (
          <div className="mt-2.5 space-y-2">
            {breakdown.map((row) => (
              <div key={row.label} className="flex items-center gap-3 text-xs">
                <span className="w-44 shrink-0 truncate font-medium text-slate-700" title={row.label}>
                  {row.label}
                </span>
                {row.assessed && row.max ? (
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <span
                      className="block h-full rounded-full bg-[#15803D]"
                      style={{
                        width: `${Math.max(0, Math.min(100, (row.score / row.max) * 100))}%`,
                      }}
                    />
                  </span>
                ) : (
                  <span className="flex-1" />
                )}
                <span
                  className={`font-mono-num shrink-0 font-semibold ${
                    row.assessed ? 'text-[#0F172A]' : 'font-normal text-slate-400 italic'
                  }`}
                >
                  {row.display}
                </span>
                {row.note && (
                  <span className="shrink-0 text-[11px] text-slate-400">{row.note}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Keyword alignment */}
      <div className="rounded-lg border border-[#E2E8F0] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Keyword Alignment (vs market JDs)
          </h3>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="neutral">
              <span className="font-mono-num">
                Skills wall: {countDisplay(keywords.skillsWallCount)}
              </span>
            </Badge>
            <Badge tone="neutral">
              <span className="font-mono-num">
                Market match:{' '}
                {keywords.marketMatchPct === null
                  ? 'Not recorded'
                  : `${keywords.marketMatchPct}%`}
              </span>
            </Badge>
          </div>
        </div>
        {!keywords.present ? (
          <p className="mt-2 text-xs text-slate-500">
            No keyword alignment returned for this candidate.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <KeywordGroup
              title={`Proven in experience (${keywords.proven.length})`}
              items={keywords.proven}
              tone="emerald"
              empty="None proven yet."
            />
            <KeywordGroup
              title={`Skills-only, unverified (${keywords.skillsOnly.length})`}
              items={keywords.skillsOnly}
              tone="amber"
              empty="None — every claimed skill is proven or missing."
            />
            <KeywordGroup
              title={`Missing from resume (${keywords.missing.length})`}
              items={keywords.missing}
              tone="rose"
              empty="None missing."
            />
          </div>
        )}
      </div>

      {/* LinkedIn — ONE score */}
      <div className="rounded-lg border border-[#E2E8F0] p-4">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Linkedin className="h-3.5 w-3.5" />
          LinkedIn (one score)
        </h3>
        <div className="mt-2.5 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500">Profile Score:</span>
            {linkedin.assessed ? (
              <span className="font-mono-num text-lg font-semibold text-[#0F172A]">
                {linkedin.scoreDisplay}
              </span>
            ) : (
              <Badge tone="amber">{linkedin.scoreDisplay}</Badge>
            )}
          </div>
          {linkedin.dataAvailable === false && (
            <span className="text-[11px] text-slate-500">
              Profile could not be accessed — no score was invented.
            </span>
          )}
        </div>

        <div className="mt-3 rounded-lg bg-[#F8FAFC] px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Recommended Headline
            </span>
            {linkedin.headlineHasOpenToWork === true && (
              <Badge tone="emerald">Open to Work ✓</Badge>
            )}
            {linkedin.headlineHasOpenToWork === false && (
              <Badge tone="rose">Missing “Open to Work”</Badge>
            )}
          </div>
          <p className="mt-1 text-xs font-medium whitespace-pre-wrap text-[#0F172A]">
            {linkedin.recommendedHeadline || 'No recommended headline returned.'}
          </p>
        </div>

        {linkedin.truthIssues.length > 0 ? (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Truth Issues — false / mismatched claims ({linkedin.truthIssues.length})
            </div>
            <ul className="mt-2 space-y-2 text-xs text-amber-900">
              {linkedin.truthIssues.map((issue, i) => (
                <li key={i}>
                  <strong>{issue.title}</strong>
                  {issue.detail && <span> — {issue.detail}</span>}
                  {issue.evidence && (
                    <div className="mt-0.5 text-[11px] text-amber-800">
                      Evidence: {issue.evidence}
                    </div>
                  )}
                  {issue.fix && (
                    <div className="mt-0.5 text-[11px] text-amber-800">
                      Fix: {issue.fix}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">
            {linkedin.present
              ? 'No truth issues flagged — no false claims detected.'
              : 'LinkedIn audit not returned for this candidate.'}
          </p>
        )}
      </div>

      {/* Prep */}
      <div className="rounded-lg border border-[#E2E8F0] p-4">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <FileText className="h-3.5 w-3.5" />
          Prep Doc (admin sends after booking)
        </h3>
        {!prep.present ? (
          <p className="mt-2 text-xs text-slate-500">
            No prep status returned for this candidate.
          </p>
        ) : (
          <>
            <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <PrepStat label="Status">
                <Badge
                  tone={
                    prep.status === 'blocked'
                      ? 'rose'
                      : prep.status === 'pending_admin_send' ||
                          prep.status === 'pending'
                        ? 'sky'
                        : 'emerald'
                  }
                >
                  {prep.statusLabel}
                </Badge>
              </PrepStat>
              <PrepStat label="Suggested Metrics">
                <span className="font-mono-num text-base font-semibold text-[#0F172A]">
                  {countDisplay(prep.suggestedMetricCount)}
                </span>
              </PrepStat>
              <PrepStat label="Prep Cards">
                <span className="font-mono-num text-base font-semibold text-[#0F172A]">
                  {countDisplay(prep.prepCardCount)}
                </span>
              </PrepStat>
              <PrepStat label="Candidate Download">
                <span className="text-xs font-semibold text-[#0F172A]">
                  {prep.candidateDownloadAllowed === false
                    ? 'Not allowed — admin sends'
                    : prep.candidateDownloadAllowed === true
                      ? 'Allowed'
                      : '—'}
                </span>
              </PrepStat>
            </div>
            {prep.hasDesign ? (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded-lg bg-[#F8FAFC] px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-slate-600">
                    Design metrics ({countDisplay(prep.designMetricsCount)})
                  </div>
                  {prep.designMetricLabels.length > 0 && (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-slate-600">
                      {prep.designMetricLabels.map((label, i) => (
                        <li key={i}>{label}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="rounded-lg bg-[#F8FAFC] px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-slate-600">
                    Design claims ({countDisplay(prep.designClaimsCount)})
                  </div>
                  {prep.designClaimLabels.length > 0 && (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-slate-600">
                      {prep.designClaimLabels.map((label, i) => (
                        <li key={i}>{label}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-slate-500">
                No prep design returned (fallback prep may be used).
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function KeywordGroup({ title, items, tone, empty }) {
  return (
    <div>
      <div className="text-[11px] font-semibold text-slate-600">{title}</div>
      {items.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {items.map((item, i) => (
            <Badge key={`${item}-${i}`} tone={tone}>
              {item}
            </Badge>
          ))}
        </div>
      ) : (
        <p className="mt-1.5 text-[11px] text-slate-400 italic">{empty}</p>
      )}
    </div>
  );
}

function PrepStat({ label, children }) {
  return (
    <div className="rounded-lg border border-[#E2E8F0] p-3">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="mt-1">{children}</div>
    </div>
  );
}


/* Every attempt + report generation, exact IST date + time.
 * Falls back to createdAt/updatedAt, clearly labelled, when the backend
 * does not return attempts[] yet. */
export function AttemptsSection({ attempts, fallbackSource }) {
  const rows = attemptRows(attempts);
  const fallback = rows.length === 0 ? latestAttemptDisplay(fallbackSource) : null;
  if (rows.length === 0 && !fallback) return null;
  return (
    <div className="rounded-lg border border-[#E2E8F0] p-4">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
        <Clock className="h-3.5 w-3.5" />
        Attempts &amp; Reports (IST)
        {rows.length > 0 && (
          <Badge tone="neutral">
            <span className="font-mono-num">{rows.length} attempt{rows.length === 1 ? '' : 's'}</span>
          </Badge>
        )}
      </h3>
      {rows.length > 0 ? (
        <div className="mt-2.5 max-w-full overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr className="border-b border-[#E2E8F0]">
                <th className="py-1.5 pr-3">#</th>
                <th className="py-1.5 pr-3">Attempted</th>
                <th className="py-1.5 pr-3">Report Generated</th>
                <th className="py-1.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.n}>
                  <td className="font-mono-num py-1.5 pr-3 text-slate-500">{row.n}</td>
                  <td className="font-mono-num py-1.5 pr-3 font-medium text-[#0F172A]">
                    {row.attemptedAt || '—'}
                  </td>
                  <td className="font-mono-num py-1.5 pr-3 text-slate-700">
                    {row.reportGeneratedAt || 'Not generated'}
                  </td>
                  <td className="py-1.5 text-slate-600">{row.status || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="font-mono-num mt-2 text-xs text-slate-600">
          Attempts data not returned yet — showing record times instead:
          {fallback.attemptedAt && <> created {fallback.attemptedAt}</>}
          {fallback.reportGeneratedAt && <> · last updated {fallback.reportGeneratedAt}</>}
        </p>
      )}
    </div>
  );
}
