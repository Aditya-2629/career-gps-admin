import React from 'react';
import { Surface, Badge, EmptyState, Skeleton } from '../ui/Primitives';
import { formatRelativeTime, normalizeWhatsAppUrl } from '../../lib/format';
import { UserX, ExternalLink, Smartphone, Monitor } from 'lucide-react';

export default function GhostLeadsTable({ leads = [], loading = false }) {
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

  return (
    <Surface className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Drop-off &amp; Ghost Leads Monitor
          </h2>
          <p className="text-xs text-slate-500">
            Visitors who started entering details or uploaded a resume before
            abandoning
          </p>
        </div>
        <Badge tone={rows.length > 0 ? 'amber' : 'neutral'}>
          <span className="font-mono-num">{rows.length}</span> ghost sessions
        </Badge>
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
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {rows.map((row, idx) => {
                const name = row.name || row.fullName || 'Anonymous Visitor';
                const email = row.email || '—';
                const phone = row.phone || row.whatsapp || '';
                const waUrl = normalizeWhatsAppUrl(phone);
                const step = row.lastStep || row.currentStep || row.step || 'Unknown';
                const device = row.device || row.viewport || 'Desktop';
                const isMobile = /mobile|android|iphone/i.test(String(device));

                return (
                  <tr
                    key={row._id || row.sessionId || idx}
                    className="hover:bg-slate-50/70"
                  >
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
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {row.targetRole || row.role || '—'}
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
