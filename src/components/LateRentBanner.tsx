import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface LateRentBannerProps {
  title?: string;
  message: string;
  detailLine: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}

export function LateRentBanner({
  title,
  message,
  detailLine,
  actionLabel,
  onAction,
  compact = false,
}: LateRentBannerProps) {
  const { isEn } = useLanguage();
  const displayTitle = title ?? (isEn ? 'Late Rent!' : 'দেরিতে ভাড়া!');
  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'} role="alert">
      <div
        className={`late-rent-card border border-[#E2B212] bg-[#F5C61E] text-center shadow-sm ${
          compact ? 'rounded-2xl px-4 py-4' : 'rounded-3xl px-6 py-7 sm:px-8 sm:py-8'
        }`}
      >
        <div
          className={`late-badge-white mx-auto flex items-center justify-center rounded-full bg-white shadow-sm ${
            compact ? 'h-11 w-11' : 'h-16 w-16'
          }`}
        >
          <AlertTriangle
            className={`late-icon ${compact ? 'h-6 w-6 text-[#7D1D23]' : 'h-8 w-8 text-[#7D1D23]'}`}
            strokeWidth={2.2}
          />
        </div>

        <h2
          className={`font-display font-bold text-[#61161A] ${
            compact ? 'mt-2.5 text-xl' : 'mt-4 text-2xl sm:text-3xl'
          }`}
        >
          {displayTitle}
        </h2>

        <p
          className={`mx-auto max-w-xl font-medium leading-relaxed text-[#4B1A1D] ${
            compact ? 'mt-1.5 text-xs sm:text-sm' : 'mt-3 text-sm sm:text-base'
          }`}
        >
          {message}
        </p>

        <p
          className={`mx-auto max-w-xl font-semibold text-[#5C1A1E] tabular-nums ${
            compact ? 'mt-2 text-xs' : 'mt-4 text-sm sm:text-[15px]'
          }`}
        >
          {detailLine}
        </p>
      </div>

      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-[#7D1D23] px-5 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-[#64151B]"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
