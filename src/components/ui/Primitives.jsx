import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
const s72=(v)=>typeof v==='string'?v:''; // Round72 array className/tone/size asal fake nahi
const s69=(v)=>typeof v==='string'?v:(typeof v==='number'&&Number.isFinite(v)?String(v):''); // Round69 array naam/label asal fake nahi

const TONE_MAP = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  forest: 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]',
  primary: 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]',
  indigo: 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]',
  violet: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  teal: 'bg-teal-50 text-teal-800 border-teal-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  sky: 'bg-sky-50 text-sky-700 border-sky-200',
};

export function Badge({ children, tone = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap ${
        TONE_MAP[s72(tone)] || TONE_MAP.neutral
      } ${s72(className)}`}
    >
      {children}
    </span>
  );
}

export function Surface({ children, className = '' }) {
  return (
    <div
      className={`rounded-xl border border-[#E2E8F0] bg-white ${s72(className)}`}
    >
      {children}
    </div>
  );
}

export function SectionHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[#0F172A]">
          {s69(title)}
        </h1>
        {subtitle && (
          <p className="mt-0.5 text-[13px] text-slate-500">{s69(subtitle)}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-slate-200/70 ${s72(className)}`}
      aria-hidden="true"
    />
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] bg-slate-50 text-slate-500">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <p className="text-sm font-medium text-[#0F172A]">{s69(title)}</p>
      {description && (
        <p className="mt-1 max-w-md text-xs text-slate-500">{s69(description)}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ error, onRetry }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800"
    >
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
        <span>{typeof error === 'string' ? error : s69(error?.message)}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
        >
          <RefreshCw className="h-3 w-3" />
          Retry
        </button>
      )}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}) {
  const variants = {
    primary:
      'bg-[#15803D] text-white hover:bg-[#166534] border border-transparent shadow-xs disabled:bg-emerald-300',
    forest:
      'bg-[#15803D] text-white hover:bg-[#166534] border border-transparent shadow-xs disabled:bg-emerald-300',
    secondary:
      'bg-white text-[#0F172A] border border-[#E2E8F0] hover:bg-slate-50 disabled:opacity-50',
    emerald:
      'bg-[#10B981] text-white hover:bg-[#059669] border border-transparent disabled:opacity-50',
    danger:
      'bg-rose-600 text-white hover:bg-rose-700 border border-transparent disabled:opacity-50',
    ghost:
      'bg-transparent text-slate-600 hover:bg-slate-100 hover:text-[#0F172A] border border-transparent',
  };
  const sizes = {
    sm: 'h-7 px-2.5 text-xs gap-1.5',
    md: 'h-8 px-3 text-xs gap-1.5',
    lg: 'h-9 px-4 text-sm gap-2',
  };

  return (
    <button
      className={`inline-flex cursor-pointer items-center justify-center rounded-lg font-medium transition-colors duration-150 disabled:cursor-not-allowed ${
        variants[s72(variant)] || variants.primary
      } ${sizes[s72(size)] || sizes.md} ${s72(className)}`}
      {...props}
    >
      {children}
    </button>
  );
}
