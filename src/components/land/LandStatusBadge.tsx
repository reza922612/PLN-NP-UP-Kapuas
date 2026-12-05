import React from 'react';
import { LAND_STATUS_META } from '../../data/landConstants';
import { LandExpiredStatus } from '../../types';
import { cn } from '../../lib/utils';

interface LandStatusBadgeProps {
  status: LandExpiredStatus;
  daysRemaining?: number | null;
  compact?: boolean;
  className?: string;
}

const LandStatusBadge: React.FC<LandStatusBadgeProps> = ({
  status,
  daysRemaining,
  compact = false,
  className,
}) => {
  const meta = LAND_STATUS_META[status];
  const daySuffix =
    !compact && typeof daysRemaining === 'number'
      ? daysRemaining < 0
        ? ` (${Math.abs(daysRemaining)}h lalu)`
        : ` (${daysRemaining}h)`
      : '';

  return (
    <span
      title={meta.description}
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold tracking-tight whitespace-nowrap',
        meta.badgeClass,
        className
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', meta.dotClass)} />
      <span>
        {meta.shortLabel}
        {daySuffix}
      </span>
    </span>
  );
};

export default LandStatusBadge;
