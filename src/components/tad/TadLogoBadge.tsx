import React from 'react';
import { Building2, User } from 'lucide-react';
import { StoredImage } from '../common/StoredFileUI';
import { getVendorAcronym } from '../../lib/tadUtils';
import { cn } from '../../lib/utils';

interface TadLogoBadgeProps {
  logoUrl?: string | null;
  companyName?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const TadLogoBadge: React.FC<TadLogoBadgeProps> = ({
  logoUrl,
  companyName,
  size = 'md',
  className,
}) => {
  const boxClasses =
    size === 'sm'
      ? 'w-12 h-8 p-1 rounded-lg'
      : size === 'lg'
        ? 'w-32 h-16 p-2 rounded-xl'
        : 'w-16 h-10 p-1.5 rounded-xl';

  const acronym = getVendorAcronym(companyName);

  if (logoUrl && logoUrl.trim()) {
    return (
      <div
        className={cn(
          'bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0',
          boxClasses,
          className
        )}
        title={companyName || 'Logo Perusahaan Penyedia'}
      >
        <StoredImage
          src={logoUrl}
          alt={companyName || 'Logo Perusahaan'}
          className="max-w-full max-h-full w-auto h-auto object-contain"
          fallback={
            <span className="text-[10px] font-extrabold text-[#0072BC] dark:text-[#72C8F1] tracking-tight">
              {acronym}
            </span>
          }
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'bg-[#EAF6FC]/80 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 dark:border-[#72C8F1]/25 flex items-center justify-center gap-1 shrink-0',
        boxClasses,
        className
      )}
      title={companyName || 'Belum ada logo perusahaan'}
    >
      <Building2
        size={size === 'sm' ? 12 : size === 'lg' ? 18 : 14}
        className="text-[#0072BC] dark:text-[#72C8F1] shrink-0"
      />
      <span
        className={cn(
          'font-extrabold text-[#173B65] dark:text-[#72C8F1] tracking-tight',
          size === 'lg' ? 'text-xs' : 'text-[10px]'
        )}
      >
        {acronym}
      </span>
    </div>
  );
};

interface TadAvatarProps {
  fotoUrl?: string | null;
  nama?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const TadAvatar: React.FC<TadAvatarProps> = ({
  fotoUrl,
  nama,
  size = 'md',
  className,
}) => {
  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl text-xs'
      : size === 'lg'
        ? 'w-24 h-28 rounded-2xl text-2xl'
        : 'w-11 h-11 rounded-xl text-sm';

  const initials = (nama || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  if (fotoUrl && fotoUrl.trim()) {
    return (
      <div
        className={cn(
          'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 flex items-center justify-center',
          sizeClass,
          className
        )}
      >
        <StoredImage
          src={fotoUrl}
          alt={nama || 'Foto Tenaga Alih Daya'}
          className="w-full h-full object-cover"
          fallback={
            initials ? (
              <span className="font-extrabold text-[#0072BC] dark:text-[#72C8F1]">
                {initials}
              </span>
            ) : (
              <User size={size === 'lg' ? 32 : 16} className="text-slate-400" />
            )
          }
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'bg-gradient-to-br from-[#EAF6FC] to-[#D8EFFA] dark:from-[#0072BC]/25 dark:to-[#173B65]/60 border border-[#72C8F1]/40 dark:border-[#72C8F1]/25 text-[#0072BC] dark:text-[#72C8F1] font-extrabold flex items-center justify-center shrink-0',
        sizeClass,
        className
      )}
    >
      {initials || <User size={size === 'lg' ? 32 : 16} />}
    </div>
  );
};
