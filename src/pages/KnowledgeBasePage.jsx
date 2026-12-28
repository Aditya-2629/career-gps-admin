import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  BookOpen,
  Lightbulb,
  Plus,
  Trash2,
  Check,
  X,
  Edit3,
  Search,
  FileText,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatNumber } from '../lib/format';
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  EmptyState,
  ErrorBanner,
} from '../components/ui/Primitives';

// Round77: array approved Boolean() se Approved fake tha — ===true hi.
const s64=(v)=>typeof v==='string'?v:''; // Round64 array role/pattern asal fake nahi
const CATEGORIES = [
  { value: 'all', label: 'All categories' },
  { value: 'bullet_rewrite', label: 'Bullet Rewrite' },
  { value: 'linkedin_hook', label: 'LinkedIn Hook' },
  { value: 'ats_keyword', label: 'ATS Keyword Rule' },
  { value: 'career_strategy', label: 'Career Strategy' },
];

export default function KnowledgeBasePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [insights, setInsights] = useState([]);
  const [entries, setEntries] = useState([]);

  const [tab, setTab] = useState('docs');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);

  // Add / Edit entry form ("upload" — no file-upload endpoint exists; entries are created via the KB API)
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [newRole, setNewRole] = useState('');
  const [newCategory, setNewCategory] = useState('bullet_rewrite');
  const [newPrompt, setNewPrompt] = useState('');
  const [newExample, setNewExample] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [insRes, kbRes] = await Promise.allSettled([
        api.getLearningInsights(),
        api.getKnowledgeBase(),
      ]);

      if (insRes.status === 'fulfilled') {
        const i = insRes.value?.insights || insRes.value?.data || insRes.value;
        setInsights(Array.isArray(i) ? i : []);
      }
      if (kbRes.status === 'fulfilled') {
        const k = kbRes.value?.entries || kbRes.value?.items || kbRes.value?.data || kbRes.value;
        setEntries(Array.isArray(k) ? k : []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load Knowledge Base.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const onRefresh = () => loadData();
    window.addEventListener('cgps:refresh', onRefresh);
    return () => window.removeEventListener('cgps:refresh', onRefresh);
  }, [loadData]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (catFilter !== 'all' && (e.category || '') !== catFilter) return false;
      if (!q) return true;
      return [e.role, e.category, e.pattern, e.input, e.example, e.output, e.text]
        .filter(Boolean)
        .some((v) => s64(v).toLowerCase().includes(q));
    });
  }, [entries, search, catFilter]);

  const selected = entries.find((e) => (e._id || e.id) === selectedId) || null;

  function startEdit(entry) {
    const id = entry._id || entry.id;
    setEditingId(id);
    setNewRole(s64(entry.role));
    setNewCategory(s64(entry.category) || 'bullet_rewrite');
    setNewPrompt(s64(entry.pattern) || s64(entry.input));
    setNewExample(s64(entry.example) || s64(entry.output) || s64(entry.text));
    setShowAdd(true);
  }

  function resetForm() {
    setEditingId(null);
    setNewRole('');
    setNewCategory('bullet_rewrite');
    setNewPrompt('');
    setNewExample('');
    setShowAdd(false);
  }

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        role: newRole.trim(),
        category: newCategory,
        pattern: newPrompt.trim(),
        example: newExample.trim(),
        approved: true,
      };
      if (editingId) {
        await api.updateKnowledgeEntry(editingId, payload);
      } else {
        await api.createKnowledgeEntry(payload);
      }
      resetForm();
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to save knowledge entry.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleApproved(entry) {
    const id = entry._id || entry.id;
    const current = (entry.approved ?? entry.isActive ?? true) === true;
    try {
      await api.updateKnowledgeEntry(id, {
        approved: !current,
        isActive: !current,
      });
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to update entry.');
    }
  }

  async function handleDelete(id) {
    try {
      await api.deleteKnowledgeEntry(id);
      if (selectedId === id) setSelectedId(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to delete entry.');
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Self-Learning & Knowledge Base"
        subtitle="Curated few-shot examples for Career GPS scoring & rewrites"
        actions={
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              resetForm();
              setShowAdd(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Entry
          </Button>
        }
      />

      <ErrorBanner error={error} onRetry={loadData} />

      {/* Tabs */}
      <div className="flex gap-1.5" role="tablist" aria-label="Knowledge Base sections">
        {[
          { id: 'docs', label: 'Documents', icon: BookOpen, count: entries.length },
          { id: 'insights', label: 'Insights', icon: Lightbulb, count: insights.length },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                active ? 'bg-[#15803D] text-white' : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
              <span className="font-mono-num">{formatNumber(t.count)}</span>
            </button>
          );
        })}
      </div>

      {/* Add / Edit form */}
      {showAdd && (
        <Surface className="p-5">
          <h2 className="mb-3 text-sm font-semibold text-[#0F172A]">
            {editingId ? 'Edit Entry' : 'Add Entry'}
          </h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Target Role / Bucket</label>
                <input
                  type="text"
                  required
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  placeholder="e.g. Senior Product Manager"
                  className="h-8 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs focus:border-[#15803D] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="h-8 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs focus:border-[#15803D] focus:outline-none"
                >
                  <option value="bullet_rewrite">Bullet Rewrite</option>
                  <option value="linkedin_hook">LinkedIn Hook</option>
                  <option value="ats_keyword">ATS Keyword Rule</option>
                  <option value="career_strategy">Career Strategy</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Input / Weak Pattern</label>
              <input
                type="text"
                required
                value={newPrompt}
                onChange={(e) => setNewPrompt(e.target.value)}
                placeholder="Original weak bullet or pattern…"
                className="h-8 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs focus:border-[#15803D] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Gold-Standard Output</label>
              <textarea
                rows={3}
                required
                value={newExample}
                onChange={(e) => setNewExample(e.target.value)}
                placeholder="Approved high-impact rewrite…"
                className="w-full rounded-lg border border-[#E2E8F0] p-3 text-xs focus:border-[#15803D] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={resetForm}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving…' : 'Save Example'}
              </Button>
            </div>
          </form>
        </Surface>
      )}

      {tab === 'docs' && (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_360px]">
          {/* Document list */}
          <Surface className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] px-4 py-3">
              <div className="relative min-w-[160px] flex-1">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search role, pattern, output…"
                  className="h-8 w-full rounded-lg border border-[#E2E8F0] pl-8 pr-3 text-xs focus:border-[#15803D] focus:outline-none"
                />
              </div>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs focus:border-[#15803D] focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
              <Badge tone="neutral">
                <span className="font-mono-num">{filteredEntries.length}</span> / {entries.length}
              </Badge>
            </div>

            {loading ? (
              <div className="space-y-2 p-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : filteredEntries.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title={entries.length === 0 ? 'Knowledge Base is empty' : 'No entries match'}
                description="Add few-shot examples or approve self-learning overrides to improve output quality."
              />
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {filteredEntries.map((e) => {
                  const id = e._id || e.id;
                  const active = (e.approved ?? e.isActive ?? true) === true;
                  const isSelected = selectedId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedId(id)}
                      className={`block w-full cursor-pointer px-4 py-3 text-left hover:bg-slate-50/70 ${
                        isSelected ? 'bg-emerald-50/60' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F172A]">{s64(e.role) || 'General'}</span>
                        <Badge tone={active ? 'emerald' : 'neutral'}>
                          {active ? 'Approved' : 'Disabled'}
                        </Badge>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-600">
                        {s64(e.pattern) || s64(e.input) || '—'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#64748B]">
                        {s64(e.category) || 'rule'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Surface>

          {/* Preview */}
          <Surface className="overflow-hidden lg:sticky lg:top-4">
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-4 py-3">
              <FileText className="h-4 w-4 text-[#15803D]" />
              <h2 className="text-sm font-semibold text-[#0F172A]">Preview</h2>
            </div>
            {!selected ? (
              <EmptyState
                icon={FileText}
                title="No document selected"
                description="Select an entry from the list to preview it."
              />
            ) : (
              <div className="space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[#0F172A]">{s64(selected.role) || 'General'}</div>
                    <div className="text-[11px] text-[#64748B]">
                      {s64(selected.category) || 'rule'}
                      {selected.createdAt ? ` · ${formatDate(selected.createdAt)}` : ''}
                    </div>
                  </div>
                  <Badge tone={(selected.approved ?? selected.isActive ?? true) === true ? 'emerald' : 'neutral'}>
                    {(selected.approved ?? selected.isActive ?? true) === true ? 'Approved' : 'Disabled'}
                  </Badge>
                </div>
                <div>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Pattern</div>
                  <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-slate-700">
                    {s64(selected.pattern) || s64(selected.input) || '—'}
                  </p>
                </div>
                <div>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Approved Output</div>
                  <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#0F172A]">
                    {s64(selected.example) || s64(selected.output) || s64(selected.text) || '—'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Button size="sm" variant="secondary" onClick={() => startEdit(selected)}>
                    <Edit3 className="h-3.5 w-3.5 text-[#15803D]" />
                    Edit
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => handleToggleApproved(selected)}>
                    {(selected.approved ?? selected.isActive ?? true) === true ? (
                      <><X className="h-3.5 w-3.5 text-amber-600" /> Disable</>
                    ) : (
                      <><Check className="h-3.5 w-3.5 text-emerald-600" /> Approve</>
                    )}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => handleDelete(selected._id || selected.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    Delete
                  </Button>
                </div>
              </div>
            )}
          </Surface>
        </div>
      )}

      {tab === 'insights' && (
        <Surface className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-[#F59E0B]" />
            <h2 className="text-sm font-semibold text-[#0F172A]">Self-Learning Insights</h2>
            <Badge tone="neutral">
              <span className="font-mono-num">{insights.length}</span>
            </Badge>
          </div>
          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : insights.length === 0 ? (
            <EmptyState
              icon={Lightbulb}
              title="No learning insights generated yet"
              description="Insights from admin bullet overrides and candidate feedback will appear here."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {insights.map((ins, i) => (
                <div key={ins._id || i} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="emerald">{s64(ins.role) || s64(ins.category) || 'Insight'}</Badge>{/* Round75: array insight render fake tha */}
                    <span className="font-mono-num text-[11px] text-slate-400">{formatDate(ins.createdAt)}</span>
                  </div>
                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-700">
                    {s64(ins.summary) || s64(ins.insight) || s64(ins.text) || '—'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Surface>
      )}
    </div>
  );
}
