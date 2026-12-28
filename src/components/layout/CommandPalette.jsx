import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Activity,
  Users,
  Cpu,
  Database,
  BookOpen,
  Sliders,
  Ticket,
  Download,
  RefreshCw,
  ArrowRight,
  User,
} from 'lucide-react';
import { api } from '../../lib/api';

// Round65: array naam/email/role React-render/join se asal candidate fake — string-only.
const s65 = (v) => (typeof v === 'string' ? v : '');

const QUICK_ACTIONS = [
  { id: 'overview', label: 'Overview', to: '/', icon: Activity },
  { id: 'crm', label: 'Candidates', to: '/candidates', icon: Users },
  { id: 'market-engine', label: 'Market Engine', to: '/market-engine', icon: Database },
  { id: 'telemetry', label: 'Telemetry', to: '/telemetry', icon: Cpu },
  { id: 'knowledge-base', label: 'Knowledge Base', to: '/knowledge-base', icon: BookOpen },
  { id: 'coupons', label: 'Coupons', to: '/coupons', icon: Ticket },
  { id: 'settings', label: 'Settings', to: '/settings', icon: Sliders },
  { id: 'export', label: 'Export Leads CSV', action: 'export', icon: Download },
  { id: 'refresh', label: 'Refresh All Data', action: 'refresh', icon: RefreshCw },
];

export default function CommandPalette({ open, onClose, onRefresh }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [leads, setLeads] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    if (!loaded) {
      api
        .getLeads({ limit: 100 })
        .then((res) => {
          setLeads(Array.isArray(res?.leads) ? res.leads : (Array.isArray(res?.data) ? res.data : []));
          setLoaded(true);
        })
        .catch(() => {});
    }
  }, [open, loaded]);

  const matchingLeads = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return leads.slice(0, 4);
    return leads
      .filter((l) => {
        const hay = [
          s65(l?.candidateName),
          s65(l?.name),
          s65(l?.email),
          s65(l?.phone),
          s65(l?.targetRole),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 6);
  }, [leads, query]);

  const matchingActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QUICK_ACTIONS;
    return QUICK_ACTIONS.filter((a) => a.label.toLowerCase().includes(q));
  }, [query]);

  async function runAction(item) {
    onClose();
    if (item.to) {
      navigate(item.to);
    } else if (item.action === 'export') {
      await api.exportLeadsCsv().catch(() => {});
    } else if (item.action === 'refresh') {
      onRefresh?.();
    }
  }

  function openLead(lead) {
    const rawId = lead?._id || lead?.id;
    const id = typeof rawId === 'string' || typeof rawId === 'number' ? rawId : '';
    onClose();
    navigate(`/candidates?leadId=${encodeURIComponent(id)}`);
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (matchingLeads.length > 0 && query.trim()) {
      openLead(matchingLeads[0]);
      return;
    }
    if (matchingActions.length > 0) {
      runAction(matchingActions[0]);
      return;
    }
    if (query.trim()) {
      onClose();
      navigate(`/candidates?q=${encodeURIComponent(query.trim())}`);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-20 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -6 }}
            transition={{ type: 'spring', damping: 26, stiffness: 360 }}
            className="w-full max-w-lg overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <form
              onSubmit={handleSubmit}
              className="flex items-center border-b border-[#E2E8F0] px-3.5"
            >
              <Search className="h-4 w-4 text-slate-400" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search candidates, or jump to a page…"
                className="h-11 flex-1 bg-transparent px-3 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                className="font-mono-num cursor-pointer rounded border border-[#E2E8F0] px-1.5 py-0.5 text-[10px] text-slate-500"
              >
                ESC
              </button>
            </form>

            <div className="max-h-[380px] overflow-y-auto p-2 space-y-2">
              {matchingLeads.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Candidates
                  </div>
                  <div className="space-y-0.5">
                    {matchingLeads.map((l) => (
                      <button
                        key={typeof (l?._id || l?.id) === 'string' || typeof (l?._id || l?.id) === 'number' ? (l._id || l.id) : undefined}
                        type="button"
                        onClick={() => openLead(l)}
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-emerald-50/70"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <User className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[#0F172A]">
                              {s65(l.candidateName) || s65(l.name) || 'Unnamed'}
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {s65(l.targetRole) || s65(l.email) || ''}
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchingActions.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Pages &amp; Actions
                  </div>
                  <div className="space-y-0.5">
                    {matchingActions.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => runAction(item)}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-emerald-50/70"
                        >
                          <Icon className="h-3.5 w-3.5 text-[#15803D]" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchingLeads.length === 0 && matchingActions.length === 0 && (
                <div className="px-2 py-6 text-center text-xs text-slate-500">
                  No matches for “{query.trim()}”.
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
