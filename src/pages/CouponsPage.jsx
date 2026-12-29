import React, { useCallback, useEffect, useState } from 'react';
import { Ticket, Copy, Check, Ban, RefreshCw, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../components/ui/ToastProvider';
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  ErrorBanner,
  EmptyState,
} from '../components/ui/Primitives';

// Coupons = backend access codes (/api/admin/access-codes).
// Single-use, candidate's own report only; manual copy is intentional.
const STATUS_TONE = { active: 'emerald', redeemed: 'neutral', revoked: 'rose', expired: 'amber' };
const FILTERS = ['', 'active', 'redeemed', 'revoked', 'expired'];

const fmtDate = (v) => {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
};

export default function CouponsPage() {
  const toast = useToast();
  const [codes, setCodes] = useState([]);
  const [summary, setSummary] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState('');
  const [count, setCount] = useState(10);
  const [batchLabel, setBatchLabel] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [revoking, setRevoking] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAccessCodes({ page, limit: 50, status: status || undefined, q: q.trim() || undefined });
      setCodes(Array.isArray(data?.codes) ? data.codes : []);
      setSummary(data?.summary || null);
      setTotal(Number(data?.total) || 0);
      setPages(Number(data?.pages) || 1);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, status, q]);

  useEffect(() => { load(); }, [load]);

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      toast?.error?.('Copy failed. Select the code and copy manually.');
    }
  };

  const generate = async () => {
    const n = Number(count);
    if (!Number.isInteger(n) || n < 1 || n > 200) {
      toast?.error?.('Count must be between 1 and 200.');
      return;
    }
    setGenerating(true);
    try {
      const data = await api.bulkGenerateAccessCodes({
        count: n,
        batchLabel: batchLabel.trim() || undefined,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      });
      toast?.success?.(`${data?.count ?? n} coupon(s) generated.`);
      setPage(1);
      setStatus('');
      await load();
    } catch (err) {
      toast?.error?.(err?.message || 'Failed to generate coupons.');
    } finally {
      setGenerating(false);
    }
  };

  const revoke = async (row) => {
    if (!window.confirm(`Revoke coupon ${row.code}? It will stop working immediately.`)) return;
    setRevoking(row.id);
    try {
      await api.revokeAccessCode(row.id);
      toast?.success?.(`Coupon ${row.code} revoked.`);
      await load();
    } catch (err) {
      toast?.error?.(err?.message || 'Failed to revoke coupon.');
    } finally {
      setRevoking('');
    }
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Coupons"
        subtitle="Single-use access codes that unlock a candidate's own full report. Copy a code and share it manually."
        actions={
          <Button variant="secondary" onClick={load} disabled={loading}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        }
      />

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {['active', 'redeemed', 'revoked', 'expired'].map((k) => (
            <Surface key={k} className="p-4">
              <div className="text-xs uppercase tracking-wide opacity-70">{k}</div>
              <div className="text-2xl font-semibold">{Number(summary[k]) || 0}</div>
            </Surface>
          ))}
        </div>
      )}

      <Surface className="p-4">
        <div className="mb-3 flex items-center gap-2 font-medium">
          <Plus className="h-4 w-4" /> Generate coupons
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block opacity-70">Count (1–200)</span>
            <input type="number" min="1" max="200" value={count}
              onChange={(e) => setCount(e.target.value)}
              className="w-28 rounded-md border bg-transparent px-3 py-2" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block opacity-70">Batch label</span>
            <input type="text" value={batchLabel} placeholder="General Trial"
              onChange={(e) => setBatchLabel(e.target.value)}
              className="w-52 rounded-md border bg-transparent px-3 py-2" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block opacity-70">Expires (optional)</span>
            <input type="datetime-local" value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="rounded-md border bg-transparent px-3 py-2" />
          </label>
          <Button onClick={generate} disabled={generating}>
            <Ticket className="h-4 w-4" /> {generating ? 'Generating…' : 'Generate'}
          </Button>
        </div>
      </Surface>

      <Surface className="p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <Button variant="secondary" key={f || 'all'} onClick={() => { setStatus(f); setPage(1); }}
              className={status === f ? 'ring-2 ring-emerald-500' : ''}>
              {f || 'All'}
            </Button>
          ))}
          <input type="search" value={q} placeholder="Search code, batch or email"
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            className="ml-auto w-64 rounded-md border bg-transparent px-3 py-2 text-sm" />
        </div>

        {error ? (
          <ErrorBanner error={error} onRetry={load} />
        ) : loading ? (
          <div className="space-y-2">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} />)}</div>
        ) : codes.length === 0 ? (
          <EmptyState icon={Ticket} title="No coupons found"
            description="Generate a batch above, or clear the filter/search." />
        ) : (
          <div className="max-w-full overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b opacity-70">
                  <th className="py-2 pr-3">Code</th><th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Batch</th><th className="py-2 pr-3">Redeemed by</th>
                  <th className="py-2 pr-3">Expires</th><th className="py-2 pr-3">Created</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {codes.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="py-2 pr-3 font-mono font-semibold">{row.code}</td>
                    <td className="py-2 pr-3"><Badge tone={STATUS_TONE[row.status] || 'neutral'}>{row.status}</Badge></td>
                    <td className="py-2 pr-3">{row.batchLabel || '—'}</td>
                    <td className="py-2 pr-3">{row.redeemedByEmail || '—'}</td>
                    <td className="py-2 pr-3">{fmtDate(row.expiresAt)}</td>
                    <td className="py-2 pr-3">{fmtDate(row.createdAt)}</td>
                    <td className="py-2">
                      <div className="flex gap-2">
                        <Button variant="secondary" size="sm" onClick={() => copyCode(row.code)}>
                          {copied === row.code ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                          {copied === row.code ? 'Copied' : 'Copy'}
                        </Button>
                        {row.status === 'active' && (
                          <Button variant="danger" size="sm" onClick={() => revoke(row)} disabled={revoking === row.id}>
                            <Ban className="h-4 w-4" /> Revoke
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-3 flex items-center justify-between text-sm">
          <span className="opacity-70">{total} coupon(s) · page {page} of {pages}</span>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <Button variant="secondary" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </Surface>
    </div>
  );
}
