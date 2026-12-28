import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Layers } from 'lucide-react';
import { Surface, EmptyState, Skeleton } from '../ui/Primitives';
import { formatNumber } from '../../lib/format';
import { chartNumber } from '../../lib/chartNumbers';

function SkillTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  return (
    <div className="rounded-lg border border-[#152E22] bg-[#0B1A13] px-3 py-2 text-xs text-white shadow-xl">
      <div className="font-medium text-slate-200">{item?.skill}</div>
      <div className="font-mono-num mt-0.5 text-slate-300">
        Missing in <strong className="text-white">{formatNumber(item?.count)}</strong>{' '}
        candidates
      </div>
    </div>
  );
}

export default function SkillGapHeatmap({
  data = [],
  roles = [],
  selectedRole = '',
  onRoleChange,
  loading = false,
}) {
  const [localRole, setLocalRole] = useState('');
  // Round62: skill/role ['SQL']/['Data Analyst'] array asal skill/role-match fake
  const s62=(v)=>typeof v==='string'&&v.trim()?v.trim():''
  const activeRole = s62(onRoleChange ? selectedRole : localRole);

  const topSkills = useMemo(() => {
    const raw = Array.isArray(data) ? data : [];
    const filtered = activeRole
      ? raw.filter(
          (item) =>
            item && typeof item==='object' && !Array.isArray(item) &&
            (!item.role || s62(item.role).toLowerCase() === activeRole.toLowerCase())
        )
      : raw;

    return filtered
      .map((raw) => { const d=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}; return {
        skill: s62(d.skill) || s62(d.name) || s62(d._id),
        count: chartNumber(d.count ?? d.missingCount ?? d.value ?? 0),
      }; })
      .filter((d) => d.skill && d.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
  }, [data, activeRole]);

  const roleOptions = useMemo(() => {
    if (Array.isArray(roles) && roles.length > 0) return roles.map(s62).filter(Boolean);
    const set = new Set();
    (Array.isArray(data) ? data : []).forEach((d) => {
      const r=s62(d?.role); if (r) set.add(r);
    });
    return Array.from(set).sort();
  }, [data, roles]);

  if (loading) {
    return (
      <Surface className="p-5">
        <Skeleton className="mb-4 h-5 w-48" />
        <Skeleton className="h-[300px] w-full" />
      </Surface>
    );
  }

  return (
    <Surface className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Top Missing Skills Heatmap
          </h2>
          <p className="text-xs text-slate-500">
            Top 12 market-required skills most frequently absent in candidate
            resumes
          </p>
        </div>

        <select
          value={activeRole}
          onChange={(e) => {
            if (onRoleChange) onRoleChange(e.target.value);
            else setLocalRole(e.target.value);
          }}
          className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs text-slate-700 focus:border-[#15803D] focus:outline-none"
        >
          <option value="">All Target Roles</option>
          {roleOptions.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {topSkills.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No skill gap data available"
          description="Top missing market skills will rank here once candidate keyword audits are recorded."
        />
      ) : (
        <div className="h-[310px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={topSkills}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={false}
                stroke="#E2E8F0"
              />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="skill"
                width={120}
                tick={{ fontSize: 11, fill: '#0F172A' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<SkillTooltip />} />
              <Bar
                dataKey="count"
                fill="#15803D"
                radius={[0, 4, 4, 0]}
                barSize={14}
                isAnimationActive={true}
                animationDuration={650}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Surface>
  );
}
