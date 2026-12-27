import React from 'react';
import { Ticket, PhoneCall, ShieldCheck, Unlock, Lock } from 'lucide-react';
import { Badge } from '../ui/Primitives';

export function getAccessSourceInfo(lead) {
  const grant = lead?.accessGrant || null;
  const source = String(grant?.source || '').toLowerCase().trim();
  const isUnlocked = Boolean(
    lead?.reportUnlocked ||
      lead?.isUnlocked ||
      lead?.unlocked ||
      lead?.accessStatus === 'unlocked' ||
      lead?.accessLevel === 'full'
  );

  if (source === 'coupon') {
    const code = grant?.code && typeof grant.code === 'object' ? (grant.code.code || grant.code.name || '') : (grant?.code || '');
    const batchLabel = grant?.batchLabel && typeof grant.batchLabel === 'object' ? (grant.batchLabel.label || grant.batchLabel.name || '') : (grant?.batchLabel || '');
    return {
      key: 'coupon',
      label: code ? `Coupon · ${code}` : 'Coupon',
      tone: 'forest',
      icon: Ticket,
      tooltip: batchLabel ? `Batch: ${batchLabel}` : code ? `Redeemed coupon ${code}` : 'Unlocked via coupon',
      batchLabel,
      isUnlocked: true,
    };
  }

  if (source === 'call_booked') {
    return {
      key: 'call_booked',
      label: 'Call Booked',
      tone: 'sky',
      icon: PhoneCall,
      tooltip: 'Unlocked via booked strategy call',
      batchLabel: '',
      isUnlocked: true,
    };
  }

  if (source === 'admin') {
    return {
      key: 'admin',
      label: 'Admin Unlock',
      tone: 'emerald',
      icon: ShieldCheck,
      tooltip: 'Manually unlocked by admin',
      batchLabel: '',
      isUnlocked: true,
    };
  }

  if (isUnlocked) {
    return {
      key: 'unlocked',
      label: 'Unlocked',
      tone: 'emerald',
      icon: Unlock,
      tooltip: 'Unlocked (legacy)',
      batchLabel: '',
      isUnlocked: true,
    };
  }

  return {
    key: 'locked',
    label: 'Locked',
    tone: 'amber',
    icon: Lock,
    tooltip: 'Report locked (50% teaser)',
    batchLabel: '',
    isUnlocked: false,
  };
}

export default function AccessSourceBadge({
  lead,
  showBatchSubtext = false,
  className = '',
}) {
  const info = getAccessSourceInfo(lead);
  const Icon = info.icon;

  return (
    <span className={`inline-flex flex-col items-start gap-0.5 ${className}`}>
      <span title={info.tooltip} className="inline-flex">
        <Badge
          tone={info.tone}
          className={`gap-1 py-0.5 ${
            info.key === 'coupon' ? 'font-mono-num font-semibold' : ''
          }`}
        >
          <Icon className="h-3 w-3 shrink-0" />
          <span>{info.label}</span>
        </Badge>
      </span>
      {showBatchSubtext && info.batchLabel && (
        <span className="pl-0.5 text-[10px] font-medium text-slate-500">
          {info.batchLabel}
        </span>
      )}
    </span>
  );
}
