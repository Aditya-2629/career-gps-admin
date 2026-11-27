import React, { useEffect, useState, useCallback } from 'react';
import {
  BookOpen,
  Lightbulb,
  Plus,
  Trash2,
  Check,
  X,
  Edit3,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  EmptyState,
  ErrorBanner,
} from '../components/ui/Primitives';

export default function KnowledgeBasePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [insights, setInsights] = useState([]);
  const [entries, setEntries] = useState([]);

  // New / Edit KB entry form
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
      setEditingId(null);
      setNewRole('');
      setNewPrompt('');
      setNewExample('');
      setShowAdd(false);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to save knowledge entry.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleApproved(entry) {
    const id = entry._id || entry.id;
    const current = Boolean(entry.approved ?? entry.isActive ?? true);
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
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to delete entry.');
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Self-Learning & Knowledge Base"
        subtitle="Automated feedback insights and curated few-shot examples for Career GPS scoring & rewrites"
        actions={
          <Button
            size="sm"
            variant="primary"
            onClick={() => setShowAdd((v) => !v)}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Few-Shot Example
          </Button>
        }
      />

      <ErrorBanner error={error} onRetry={loadData} />

      {/* Add Entry Form */}
      {showAdd && (
        <Surface className="p-5">
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Target Role / Bucket
                </label>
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
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Category
                </label>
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Input / Weak Pattern
              </label>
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Gold-Standard Output
              </label>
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
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowAdd(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving…' : 'Save Example'}
              </Button>
            </div>
          </form>
        </Surface>
      )}

      {/* Self-Learning Insights Feed */}
      <Surface className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <Lightbulb className="h-4 w-4 text-[#F59E0B]" />
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Self-Learning Insights Feed
          </h2>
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
              <div
                key={ins._id || i}
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="emerald">{ins.role || ins.category || 'Insight'}</Badge>
                  <span className="font-mono-num text-[11px] text-slate-400">
                    {formatDate(ins.createdAt)}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-700">
                  {ins.summary || ins.insight || ins.text}
                </p>
              </div>
            ))}
          </div>
        )}
      </Surface>

      {/* Knowledge Base CRUD Table */}
      <Surface className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Few-Shot Knowledge Base
          </h2>
          <Badge tone="neutral">
            <span className="font-mono-num">{entries.length}</span> entries
          </Badge>
        </div>

        {loading ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Knowledge Base is empty"
            description="Add few-shot examples or approve self-learning overrides to improve output quality."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Role / Category</th>
                  <th className="px-4 py-2.5">Pattern</th>
                  <th className="px-4 py-2.5">Approved Output</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {entries.map((e) => {
                  const id = e._id || e.id;
                  const active = Boolean(e.approved ?? e.isActive ?? true);
                  return (
                    <tr key={id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[#0F172A]">
                          {e.role || 'General'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {e.category || 'rule'}
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-2.5 text-slate-600">
                        <div className="line-clamp-2">{e.pattern || e.input || '—'}</div>
                      </td>
                      <td className="max-w-md px-4 py-2.5 text-slate-800">
                        <div className="line-clamp-2">{e.example || e.output || e.text || '—'}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone={active ? 'emerald' : 'neutral'}>
                          {active ? 'Approved' : 'Disabled'}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(id);
                              setNewRole(e.role || '');
                              setNewCategory(e.category || 'bullet_rewrite');
                              setNewPrompt(e.pattern || e.input || '');
                              setNewExample(e.example || e.output || e.text || '');
                              setShowAdd(true);
                            }}
                            className="cursor-pointer rounded border border-[#E2E8F0] bg-white p-1 text-slate-600 hover:bg-slate-50"
                            title="Edit"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-[#15803D]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleApproved(e)}
                            className="cursor-pointer rounded border border-[#E2E8F0] bg-white p-1 text-slate-600 hover:bg-slate-50"
                            title={active ? 'Disable' : 'Approve'}
                          >
                            {active ? (
                              <X className="h-3.5 w-3.5 text-amber-600" />
                            ) : (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(id)}
                            className="cursor-pointer rounded border border-[#E2E8F0] bg-white p-1 text-rose-600 hover:bg-rose-50"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Surface>
    </div>
  );
}
