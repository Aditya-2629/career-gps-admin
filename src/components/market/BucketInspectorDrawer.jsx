import React, { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { X, Plus, Trash2, Save, Layers, FileText } from 'lucide-react';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { Badge, Button, Skeleton, ErrorBanner } from '../ui/Primitives';
import { useToast } from '../ui/ToastProvider';
import { SpecializationTag, GateChip, RelevantJdCount } from './SpecializationTag';
import { chartNumber } from '../../lib/chartNumbers'; // Round61: ['80'] JD count/weight fake nahi
const s66 = (v) => (typeof v === 'string' ? v : ''); // Round66: array bucket/JD title/company/category asal fake nahi

export default function BucketInspectorDrawer({ bucket, onClose, onUpdated }) {
  const toast = useToast();
  const bucketKey = s66(bucket?.bucketKey) || s66(bucket?.key) || s66(bucket?._id);
  const [tab, setTab] = useState('skills');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [skills, setSkills] = useState([]);
  const [jds, setJds] = useState([]);
  const [savingWeights, setSavingWeights] = useState(false);

  // Add skill
  const [newSkill, setNewSkill] = useState('');
  const [newCategory, setNewCategory] = useState('Core');
  const [newWeight, setNewWeight] = useState(75);
  const [addingSkill, setAddingSkill] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!bucketKey) return;
    setLoading(true);
    setError('');
    try {
      const [detailRes, skillsRes] = await Promise.allSettled([
        api.getMarketLibrary(`/${encodeURIComponent(bucketKey)}`),
        api.getBucketSkills(bucketKey),
      ]);

      if (detailRes.status === 'fulfilled') {
        const d = detailRes.value?.bucket || detailRes.value?.data || detailRes.value || {};
        const jdList =
          d.jds || d.jobs || d.scrapedJobs || detailRes.value?.jds || [];
        setJds(Array.isArray(jdList) ? jdList : []);
        if (skillsRes.status !== 'fulfilled' && Array.isArray(d.skills)) {
          setSkills(d.skills);
        }
      }
      if (skillsRes.status === 'fulfilled') {
        const totalJds = chartNumber(skillsRes.value?.totalJds ?? bucket?.jobCount ?? bucket?.jdCount ?? 0);
        const s =
          skillsRes.value?.skills ||
          skillsRes.value?.taxonomy ||
          skillsRes.value?.data ||
          (Array.isArray(skillsRes.value) ? skillsRes.value : []);
        const mapped = s.map((item) => {
          const jdCount = chartNumber(item.jdCount ?? item.count ?? item.occurrences ?? item.frequency ?? 0);
          const rawWeight =
            item.weight ??
            item.weightage ??
            item.pct ??
            item.percentage ??
            item.score;
          const computedWeight =
            rawWeight !== undefined && rawWeight !== null
              ? chartNumber(rawWeight)
              : totalJds > 0 && jdCount > 0
                ? Math.round((jdCount / totalJds) * 100)
                : 0;
          const rawCat = (s66(item.category) || (item.isCore ? 'Core' : 'Bonus')).toLowerCase();
          const normalizedCat = rawCat === 'supporting' ? 'Supporting' : (rawCat === 'bonus' ? 'Bonus' : 'Core');
          return {
            name: typeof item.name === 'string' ? item.name : typeof item.skill === 'string' ? item.skill : typeof item.skillName === 'string' ? item.skillName : '',
            category: normalizedCat,
            weight: computedWeight,
            jdCount,
            totalJds: chartNumber(item.totalJds ?? totalJds),
          };
        });
        mapped.sort((a, b) => b.weight - a.weight);
        setSkills(mapped);
      }
    } catch (err) {
      setError(err.message || 'Failed to inspect bucket.');
    } finally {
      setLoading(false);
    }
  }, [bucketKey]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  async function handleAddSkill(e) {
    e.preventDefault();
    if (!newSkill.trim()) return;
    setAddingSkill(true);
    setError('');
    try {
      const addedName = newSkill.trim();
      await api.upsertBucketSkill(bucketKey, {
        skillName: addedName,
        name: addedName,
        category: newCategory,
        weight: chartNumber(newWeight),
      });
      setNewSkill('');
      toast.success(`Added ${addedName} (${newWeight}%) to ${bucketKey}`, 'Skill Added');
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Failed to add skill.');
      toast.error(err.message || 'Failed to add skill.');
    } finally {
      setAddingSkill(false);
    }
  }

  async function handleSaveWeights() {
    setSavingWeights(true);
    setError('');
    setNotice('');
    try {
      await Promise.all(
        skills.map((s) =>
          api.upsertBucketSkill(bucketKey, {
            skillName: s.name,
            name: s.name,
            category: s.category,
            weight: chartNumber(s.weight),
          })
        )
      );
      setNotice('Skill weightages saved.');
      toast.success(`Saved weights for ${skills.length} skills in ${bucketKey}`, 'Weights Saved');
      setTimeout(() => setNotice(''), 2000);
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Failed to save weights.');
      toast.error(err.message || 'Failed to save weights.');
    } finally {
      setSavingWeights(false);
    }
  }

  async function handleDeleteSkill(skillName) {
    setError('');
    try {
      await api.deleteBucketSkill(bucketKey, skillName);
      setSkills((prev) => prev.filter((s) => s.name !== skillName));
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Failed to delete skill.');
    }
  }

  async function handleDeleteJd(jdId) {
    setError('');
    try {
      await api.deleteBucketJd(bucketKey, jdId);
      setJds((prev) => prev.filter((j) => { const jid = typeof j._id === 'string' ? j._id : (typeof j.id === 'string' ? j.id : ''); return !(jid !== '' && typeof jdId === 'string' && jid === jdId); })); // Round79 array jd id fake delete nahi
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Failed to delete JD.');
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 350 }}
        className="flex h-full w-full max-w-3xl flex-col border-l border-[#E2E8F0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold text-[#0F172A]">
                {s66(bucket?.roleName) || s66(bucket?.label) || bucketKey}
                {bucket && <SpecializationTag bucket={bucket} />}
                {bucket && <GateChip bucket={bucket} />}
              </h2>
              <p className="font-mono-num mt-0.5 text-xs text-slate-500">
                {bucketKey} · {bucket && <RelevantJdCount bucket={bucket} />} · {skills.length} skills · {jds.length} JDs
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-slate-500 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3.5 flex gap-1.5">
            <button
              type="button"
              onClick={() => setTab('skills')}
              className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === 'skills'
                  ? 'text-white'
                  : 'text-slate-600 hover:bg-slate-200/60'
              }`}
            >
              {tab === 'skills' && (
                <motion.div
                  layoutId="bucketTabActive"
                  className="absolute inset-0 rounded-lg bg-[#0F172A] shadow-xs"
                  transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                />
              )}
              <Layers className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">Skill Weightages</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('jds')}
              className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === 'jds'
                  ? 'text-white'
                  : 'text-slate-600 hover:bg-slate-200/60'
              }`}
            >
              {tab === 'jds' && (
                <motion.div
                  layoutId="bucketTabActive"
                  className="absolute inset-0 rounded-lg bg-[#0F172A] shadow-xs"
                  transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                />
              )}
              <FileText className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">Scraped JDs</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <ErrorBanner error={error} onRetry={loadDetail} />
          {notice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {notice}
            </div>
          )}

          {loading ? (
            <Skeleton className="h-56 w-full" />
          ) : tab === 'skills' ? (
            <div className="space-y-4">
              {/* Tier Summary Counts */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
                  Core: <span className="font-mono-num">{skills.filter((s) => s.category === 'Core').length}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-medium text-amber-700">
                  Supporting: <span className="font-mono-num">{skills.filter((s) => s.category === 'Supporting').length}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                  Bonus: <span className="font-mono-num">{skills.filter((s) => s.category === 'Bonus').length}</span>
                </span>
              </div>

              {/* Add Skill Form */}
              <form
                onSubmit={handleAddSkill}
                className="grid gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-12"
              >
                <input
                  type="text"
                  required
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  placeholder="Add skill (e.g. Kubernetes)"
                  className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs sm:col-span-5 focus:border-[#15803D] focus:outline-none"
                />
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs sm:col-span-3"
                >
                  <option value="Core">Core</option>
                  <option value="Supporting">Supporting</option>
                  <option value="Bonus">Bonus</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={newWeight}
                  onChange={(e) => setNewWeight(e.target.value)}
                  className="font-mono-num h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs sm:col-span-2"
                />
                <Button
                  type="submit"
                  size="sm"
                  className="h-8 sm:col-span-2"
                  disabled={addingSkill}
                >
                  <Plus className="h-3 w-3" />
                  Add
                </Button>
              </form>

              {/* Skills Table */}
              <div className="max-w-full overflow-x-auto rounded-lg border border-[#E2E8F0]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3.5 py-2">Skill</th>
                      <th className="px-3.5 py-2">Category</th>
                      <th className="px-3.5 py-2">Weightage (0–100%)</th>
                      <th className="px-3.5 py-2 text-right">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {skills.map((s, idx) => (
                      <tr key={s.name || idx}>
                        <td className="px-3.5 py-2 font-medium text-[#0F172A]">
                          <div className="flex items-center gap-2">
                            <span>{s.name}</span>
                            {s.jdCount > 0 && (
                              <Badge tone="neutral">
                                <span className="font-mono-num">
                                  {s.jdCount}
                                  {s.totalJds > 0 ? ` / ${s.totalJds}` : ''} JDs
                                </span>
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="px-3.5 py-2">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-block h-2 w-2 rounded-full ${
                                s.category === 'Core'
                                  ? 'bg-emerald-500'
                                  : s.category === 'Supporting'
                                    ? 'bg-amber-500'
                                    : 'bg-slate-400'
                              }`}
                            />
                            <select
                              value={s.category}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSkills((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, category: val } : item
                                  )
                                );
                              }}
                              className={`h-7 rounded border px-2 text-[11px] font-medium ${
                                s.category === 'Core'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : s.category === 'Supporting'
                                    ? 'border-amber-200 bg-amber-50 text-amber-700'
                                    : 'border-slate-200 bg-slate-100 text-slate-700'
                              }`}
                            >
                              <option value="Core">Core</option>
                              <option value="Supporting">Supporting</option>
                              <option value="Bonus">Bonus</option>
                            </select>
                          </div>
                        </td>
                        <td className="px-3.5 py-2">
                          <div className="flex items-center gap-2.5">
                            <div className="relative flex flex-col gap-1">
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={s.weight}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setSkills((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, weight: val } : item
                                    )
                                  );
                                }}
                                className="w-28 accent-[#15803D] cursor-pointer"
                              />
                              <div className="h-1 w-28 overflow-hidden rounded-full bg-slate-100">
                                <motion.div
                                  className="h-full bg-[#15803D]"
                                  initial={false}
                                  animate={{ width: `${s.weight}%` }}
                                  transition={{ type: 'spring', damping: 20, stiffness: 300 }}
                                />
                              </div>
                            </div>
                            <motion.span
                              key={s.weight}
                              initial={{ scale: 1.15, color: '#15803D' }}
                              animate={{ scale: 1, color: '#0F172A' }}
                              transition={{ duration: 0.18 }}
                              className="font-mono-num inline-block w-11 rounded bg-slate-100 px-1.5 py-0.5 text-right text-[11px] font-semibold"
                            >
                              {s.weight}%
                            </motion.span>
                          </div>
                        </td>
                        <td className="px-3.5 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteSkill(s.name)}
                            className="cursor-pointer rounded p-1 text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveWeights}
                  disabled={savingWeights}
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingWeights ? 'Saving…' : 'Save Weights'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {jds.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
                  No scraped JDs stored in this bucket yet.
                </div>
              ) : (
                jds.map((jd, i) => {
                  const jdId = jd._id || jd.id || i;
                  return (
                    <div
                      key={jdId}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#0F172A]">
                          {s66(jd.title) || s66(jd.jobTitle) || 'Untitled JD'}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                          <span>{s66(jd.company) || s66(jd.companyName) || '—'}</span>
                          <span>·</span>
                          <span className="font-mono-num">
                            {formatDate(jd.postedAt || jd.createdAt)}
                          </span>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => handleDeleteJd(jdId)}
                        title="Delete noisy JD"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
