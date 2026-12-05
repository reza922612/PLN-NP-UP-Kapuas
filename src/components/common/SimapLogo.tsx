import React, { useState } from 'react';
import { cn } from '../../lib/utils';

export const SIMAP_LOGO_ASSET_PATH =
  '/assets/aistudio/simap_logo_trimmed.png';

interface SimapLogoProps {
  variant?: 'horizontal' | 'icon';
  surface?: 'auto' | 'white-badge' | 'plain';
  tone?: 'auto' | 'light' | 'dark';
  className?: string;
  imgClassName?: string;
}

export const SimapIconMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={cn('shrink-0 select-none', className)}
    role="img"
    aria-label="Ikon Logo SIMAP UP Kapuas"
  >
    {/* Cyan & Corporate Blue Orbital Swoosh */}
    <path
      d="M14 25C6 33 5 46 13 53C21 60 36 59 46 53C34 57 19 56 13 49C8 43 9 32 16 25Z"
      fill="#0072BC"
    />
    <path
      d="M12 29C7 36 8 47 16 52C24 57 38 56 49 51C36 55 23 54 16 48C11 43 11 35 15 29Z"
      fill="#00AEEF"
    />
    {/* PLN Yellow Dynamic Accent Arc */}
    <path
      d="M14 50C25 57 42 56 54 47C43 53 27 54 17 48C14 46 12 43 12 40C10 44 11 48 14 50Z"
      fill="#F9D423"
    />
    <path
      d="M46 16C52 17 56 22 54 29C53 31 51 34 49 36C51 31 52 25 49 21C47 19 45 18 42 17L46 16Z"
      fill="#F9D423"
    />

    {/* Power Plant Building & Red-White Chimney */}
    <rect x="20" y="13" width="11" height="9" rx="1" fill="#0072BC" />
    <polygon points="20,13 31,10 31,13" fill="#009CE0" />
    <rect x="33" y="16" width="11" height="6" rx="1" fill="#005DAA" />
    {/* Chimney */}
    <path d="M36 4H40L41 16H35L36 4Z" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.6" />
    <path d="M36 4H40L40.3 7H35.7L36 4Z" fill="#E62A2B" />
    <path d="M35.5 9.5H40.5L40.7 12.2H35.3L35.5 9.5Z" fill="#E62A2B" />

    {/* Corporate Monitor Frame */}
    <rect x="13" y="21" width="38" height="26" rx="4" fill="#0072BC" />
    <rect x="16" y="24" width="32" height="19" rx="2" fill="#FFFFFF" />

    {/* Stand */}
    <rect x="28" y="47" width="8" height="3.5" fill="#0072BC" />
    <rect x="22" y="50" width="20" height="2.6" rx="1.3" fill="#0072BC" />

    {/* Bar Chart Inside Screen */}
    <rect x="19" y="36" width="3.2" height="5" rx="0.8" fill="#0072BC" />
    <rect x="23.5" y="33" width="3.2" height="8" rx="0.8" fill="#009CE0" />
    <rect x="28" y="29" width="3.2" height="12" rx="0.8" fill="#005DAA" />

    {/* Document Checklist & Verified Badge */}
    <rect
      x="33.5"
      y="26.5"
      width="11.5"
      height="13.5"
      rx="1.8"
      fill="#F8FAFC"
      stroke="#0072BC"
      strokeWidth="1.4"
    />
    <line x1="36" y1="30" x2="42.5" y2="30" stroke="#0072BC" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="36" y1="33" x2="41.5" y2="33" stroke="#009CE0" strokeWidth="1.5" strokeLinecap="round" />

    {/* Verified Check Circle + Lightning Accent */}
    <circle cx="43.5" cy="39.5" r="4.6" fill="#0072BC" stroke="#FFFFFF" strokeWidth="1.2" />
    <path
      d="M41.5 39.6L42.9 41L45.6 38.2"
      stroke="#F9D423"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SimapLogo: React.FC<SimapLogoProps> = ({
  variant = 'horizontal',
  tone = 'auto',
  className,
  imgClassName,
}) => {
  const [imgError, setImgError] = useState(false);

  const darkContourFilter =
    tone === 'dark'
      ? '[filter:drop-shadow(0_0_1.5px_rgba(255,255,255,0.9))_drop-shadow(0_0_6px_rgba(255,255,255,0.35))]'
      : tone === 'auto'
        ? 'dark:[filter:drop-shadow(0_0_1.5px_rgba(255,255,255,0.9))_drop-shadow(0_0_6px_rgba(255,255,255,0.35))]'
        : '';

  if (variant === 'icon') {
    return (
      <SimapIconMark
        className={cn(darkContourFilter, className)}
      />
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center shrink-0 select-none',
        className
      )}
    >
      {!imgError ? (
        <img
          src={SIMAP_LOGO_ASSET_PATH}
          alt="Logo SIMAP — Sistem Informasi Manajemen Administrasi Pegawai PT PLN Nusantara Power UP Kapuas"
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setImgError(true)}
          className={cn(
            'h-full w-auto max-w-full object-contain block',
            darkContourFilter,
            imgClassName
          )}
        />
      ) : (
        <span className="inline-flex items-center gap-2 px-1 py-0.5">
          <SimapIconMark className="h-7 w-7 shrink-0" />
          <span className="flex flex-col leading-none">
            <span
              className={cn(
                'text-base font-black tracking-tight',
                tone === 'dark'
                  ? 'text-white'
                  : 'text-[#005DAA] dark:text-white'
              )}
            >
              SIMAP
            </span>
            <span
              className={cn(
                'text-[9px] font-bold uppercase tracking-wider',
                tone === 'dark'
                  ? 'text-[#72C8F1]'
                  : 'text-[#0072BC] dark:text-[#72C8F1]'
              )}
            >
              PLN Nusantara Power UP Kapuas
            </span>
          </span>
        </span>
      )}
    </span>
  );
};

export default SimapLogo;
