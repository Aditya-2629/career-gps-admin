import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';

// Round70: array text/label React render se asal tooltip fake — s70 string-only.
const s70 = (v) => (typeof v === 'string' ? v : '');
export default function InfoTooltip({ text, label = 'Metric info' }) {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={s70(label) || 'Metric info'}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="inline-flex cursor-pointer items-center justify-center rounded-full p-0.5 text-slate-400 transition-colors hover:text-[#15803D] focus:outline-none"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 w-56 -translate-x-1/2 rounded-lg border border-slate-700 bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-normal leading-snug text-slate-100 shadow-lg whitespace-normal"
        >
          {s70(text)}
        </span>
      )}
    </span>
  );
}
