import React, { useState } from 'react';
import { Surface, Badge, Button, EmptyState, Skeleton } from '../ui/Primitives';
import { formatRelativeTime, normalizeWhatsAppUrl } from '../../lib/format';
import { api, triggerBlobDownload } from '../../lib/api';
import { displayText } from '../../lib/v2Display';
import {
  UserX,
  ExternalLink,
  Smartphone,
  Monitor,
  Download,
  Trash2,
} from 'lucide-react';

export default function GhostLeadsTable({
  leads = [],
  loading = false,
  onRefresh,
}) {
  const [deletingId, setDeletingId] = useState('');
  const [exporting, setExporting] = useState(false);

  if (loading) {
    return (
      <Surface className="p-5">
        <Skeleton className="mb-4 h-5 w-48" />
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      </Surface>
    );
  }

  const rows = Array.isArray(leads) ? leads : [];

  async function handleExport() {
    setExporting(true);
    try {
      await api.exportGhostLeadsCsv();
    } catch {
      // Fallback client-side CSV export of currently loaded ghost leads
      const headers = [
        'Name',
        'Email',
        'Phone',
        'Last Step',
        'Target Role',
        'Device',
        'Last Active',
      ];
      const csvRows = rows.map((r) => [
        r.name || r.fullName || 'Anonymous Visitor',
        r.email || '',
        r.phone || r.whatsapp || '',
        r.lastStep || r.currentStep || '',
        r.targetRole || r.role || '',
        r.device || 'Desktop',
        r.lastActiveAt || '',
      ]);
      const csv = [headers, ...csvRows]
        .map((row) =>
          row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
        )
        .join('\r\n');
      triggerBlobDownload(
        new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' }),
        `ghost-leads-${new Date().toISOString().slice(0, 10)}.csv`
      );
    } finally {
      setExporting(false);
    }
  }

  async function handleDelete(row) {
    const id = row.sessionId || row._id;
    if (!id) return;
    setDeletingId(id);
    try {
      await api.deleteGhostLead(id);
      await onRefresh?.();
    } finally {
      setDeletingId('');
    }
  }

  return (
    <Surface className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Drop-off &amp; Ghost Leads Monitor
          </h2>
          <p className="text-xs text-slate-500">
            Visitors who started entering details or uploaded a resume before
            abandoning
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge tone={rows.length > 0 ? 'amber' : 'neutral'}>
            <span className="font-mono-num">{rows.length}</span> ghost sessions
          </Badge>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={exporting || rows.length === 0}
            onClick={handleExport}
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </Button>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={UserX}
          title="No abandoned ghost leads right now"
          description="When visitors leave mid-funnel after entering contact details or uploading a resume, they will surface here."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Visitor / Contact</th>
                <th className="px-4 py-2.5">Phone / WhatsApp</th>
                <th className="px-4 py-2.5">Last Active Step</th>
                <th className="px-4 py-2.5">Target Role</th>
                <th className="px-4 py-2.5">Device / Viewport</th>
                <th className="px-4 py-2.5 text-right">Last Seen</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {rows.map((row, idx) => {
                const id = row.sessionId || row._id || idx;
                const name = displayText(row.name || row.fullName) || 'Anonymous Visitor';
                const email = displayText(row.email) || '—';
                const phone = displayText(row.phone || row.whatsapp);
                const waUrl = normalizeWhatsAppUrl(phone);
                const step =
                  displayText(row.lastStep || row.currentStep || row.step) || 'Unknown';
                const device = displayText(row.device || row.viewport) || 'Desktop';
                const isMobile = /mobile|android|iphone/i.test(String(device));

                return (
                  <tr key={id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#0F172A]">{name}</div>
                      <div className="text-[11px] text-slate-500">{email}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      {phone ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-num text-slate-700">
                            {phone}
                          </span>
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#10B981] hover:text-emerald-700"
                              title="Open WhatsApp"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone="amber">{step}</Badge>
                      {row.currentPhase ? (
                        <div className="mt-1 text-[11px] text-slate-500">
                          Phase: {displayText(row.currentPhase)}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {displayText(row.targetRole || row.role) || '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-1.5 text-slate-600">
                        {isMobile ? (
                          <Smartphone className="h-3.5 w-3.5 text-slate-400" />
                        ) : (
                          <Monitor className="h-3.5 w-3.5 text-slate-400" />
                        )}
                        <span className="font-mono-num text-[11px]">
                          {device}
                        </span>
                      </span>
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-[11px] text-slate-500">
                      {formatRelativeTime(row.lastActiveAt || row.updatedAt)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={deletingId === id}
                        onClick={() => handleDelete(row)}
                        className="cursor-pointer rounded border border-[#E2E8F0] bg-white p-1 text-rose-500 hover:bg-rose-50 disabled:opacity-50"
                        title="Delete ghost lead"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Surface>
  );
}
