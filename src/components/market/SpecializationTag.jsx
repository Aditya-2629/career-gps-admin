import React from 'react';
import { Tag } from 'lucide-react';
import { Badge } from '../ui/Primitives';
import { formatNumber } from '../../lib/format';
const s69=(v)=>typeof v==='string'?v:(typeof v==='number'&&Number.isFinite(v)?String(v):''); // Round69 array naam/label asal fake nahi
import {
  specializationOf,
  relevantJdCount,
  totalJdCount,
  gateState,
  poolViewMeta,
  RELEVANT_JD_GATE,
} from '../../lib/bucketMeta';

/**
 * Connected-view note: specialization rows are subsets of the one
 * general pool; the general row is the pool itself (all JDs).
 */
export function PoolViewNote({ bucket }) {
  const meta = poolViewMeta(bucket);
  return <span className="text-[11px] text-slate-500">{s69(meta.note)}</span>;
}

/**
 * Clear specialization tag chip. Renders nothing for a general bucket —
 * no fake tag.
 */
export function SpecializationTag({ bucket }) {
  const spec = specializationOf(bucket);
  if (!spec) return null;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md border border-[#15803D]/40 bg-[#15803D]/10 px-2 py-0.5 text-[11px] font-semibold leading-4 text-[#15803D] whitespace-nowrap"
      title={`Specialization: ${s69(spec.label)}`}
    >
      <Tag className="h-3 w-3" />
      {s69(spec.label)}
    </span>
  );
}

/**
 * Gate-health chip for a specialization subset. Renders nothing for a
 * general bucket (the domain-percentage gate does not apply there).
 */
export function GateChip({ bucket }) {
  const state = gateState(bucket);
  if (!state) return null;
  if (state === 'ready') {
    return <Badge tone="emerald">Percentage-ready ({RELEVANT_JD_GATE}+)</Badge>;
  }
  if (state === 'thin') {
    return <Badge tone="amber">Thin — no domain % yet</Badge>;
  }
  return <Badge tone="neutral">Relevant count unknown</Badge>;
}

/**
 * Prominent relevant-JD count: "27 relevant JDs · of 35 total".
 * Unknown counts show "—", never an invented number. A general-pool
 * row with no relevant count but a known total shows that total as
 * "JDs in pool" (the pool itself), not a misleading "— relevant".
 */
export function RelevantJdCount({ bucket, prominent = false }) {
  const relevant = relevantJdCount(bucket);
  const total = totalJdCount(bucket);
  const isGeneralPool = !specializationOf(bucket);
  if (isGeneralPool && relevant === null && total !== null) {
    if (prominent) {
      return (
        <div className="min-w-[110px] text-right">
          <div className="font-mono-num text-base font-bold leading-5 text-[#0F172A]">
            {formatNumber(total)}
            <span className="ml-1 text-[11px] font-medium text-[#64748B]">
              JDs in pool
            </span>
          </div>
          <div className="font-mono-num text-[11px] text-slate-500">
            general pool total
          </div>
        </div>
      );
    }
    return (
      <span className="font-mono-num">{formatNumber(total)} JDs in pool</span>
    );
  }
  if (prominent) {
    return (
      <div className="min-w-[110px] text-right">
        <div className="font-mono-num text-base font-bold leading-5 text-[#0F172A]">
          {relevant === null ? '—' : formatNumber(relevant)}
          <span className="ml-1 text-[11px] font-medium text-[#64748B]">
            relevant JDs
          </span>
        </div>
        <div className="font-mono-num text-[11px] text-slate-500">
          {relevant === null
            ? total !== null
              ? `count not reported by API · ${formatNumber(total)} total`
              : 'count not reported by API'
            : total !== null
              ? `of ${formatNumber(total)} total`
              : 'total unknown'}
        </div>
      </div>
    );
  }
  return (
    <span className="font-mono-num">
      {relevant === null ? '—' : formatNumber(relevant)} relevant JDs
      {relevant !== null && total !== null ? ` of ${formatNumber(total)}` : ''}
    </span>
  );
}
