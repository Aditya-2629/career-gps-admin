import React from 'react';
import {
  Ticket,
  PhoneCall,
  ShieldCheck,
  Unlock,
  Lock,
  PauseCircle,
} from 'lucide-react';
import { Badge } from '../ui/Primitives';

export function isLeadHeld(lead) {
  const shipStatus = String(
    lead?.shipGateAudit?.status || lead?.shipGateAudit?.verdict || ''
  )
    .toLowerCase()
    .trim();
  const accessStatus = String(lead?.accessStatus || '').toLowerCase().trim();
  const reportStatus = String(lead?.reportStatus || '').toLowerCase().trim();
  const grantStatus = String(lead?.accessGrant?.status || '').toLowerCase().trim();

  return Boolean(
    lead?.isHeld ||
      lead?.held ||
      accessStatus === 'held' ||
      reportStatus === 'held' ||
      grantStatus === 'held' ||
      shipStatus === 'held' ||
      shipStatus === 'hold'
  );
}

export function getAccessSourceInfo(lead) {
  const grant = lead?.accessGrant || null;
  const source = String(grant?.source || '').toLowerCase().trim();
  const held = isLeadHeld(lead);
  const isUnlocked = Boolean(
    lead?.reportUnlocked ||
      lead?.isUnlocked ||
      lead?.unlocked ||
      lead?.accessStatus === 'unlocked' ||
      lead?.accessLevel === 'full'
  );

  if (held) {
    const reason =
      lead?.holdReason ||
      lead?.shipGateAudit?.holdReason ||
      lead?.shipGateAudit?.reason ||
      lead?.adminTriage?.reason ||
      'Report held pending admin review';
    return {
      key: 'held',
      label: 'Held',
      tone: 'rose',
      icon: PauseCircle,
      tooltip: String(reason),
      batchLabel: '',
      isUnlocked: false,
      isHeld: true,
    };
  }

  if (source === 'coupon') {
    const code = grant?.code && typeof grant.code === 'object' ? (grant.code.code || grant.code.name || '') : (grant?.code || '');
    const batchLabel = grant?.batchLabel && typeof grant.batchLabel === 'object' ? (grant.batchLabel.label || grant.batchLabel.name || '') : (grant?.batchLabel || '');
    return {
      key: 'coupon',
      label: code ? `Coupon · ${code}` : 'Coupon',
      tone: 'forest',
      icon: Ticket,
      tooltip: batchLabel
        ? `Batch: ${batchLabel}`
        : code
          ? `Redeemed coupon ${code}`
          : 'Unlocked via coupon',
      batchLabel,
      isUnlocked: true,
      isHeld: false,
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
      isHeld: false,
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
      isHeld: false,
    };
  }

  if (isUnlocked) {
    return {
      key: 'unlocked',
      label: 'Full Unlocked',
      tone: 'emerald',
      icon: Unlock,
      tooltip: 'Full report unlocked',
      batchLabel: '',
      isUnlocked: true,
      isHeld: false,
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
    isHeld: false,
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
