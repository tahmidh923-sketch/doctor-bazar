import React from 'react';
import { Languages } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface LanguageToggleButtonProps {
  compact?: boolean;
  className?: string;
}

export function LanguageToggleButton({ compact = false, className = '' }: LanguageToggleButtonProps) {
  const { lang, toggleLang } = useLanguage();
  const nextLabel = lang === 'bn' ? 'EN' : 'বাংলা';
  const ariaLabel = lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন';

  return (
    <button
      type="button"
      onClick={toggleLang}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`theme-toggle inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg border border-[#DFD3C1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3D2A29] transition-colors hover:bg-[#F3EADD] whitespace-nowrap ${className}`}
    >
      <Languages className="h-3.5 w-3.5 shrink-0" />
      <span>{compact ? (lang === 'bn' ? 'EN' : 'বাং') : nextLabel}</span>
    </button>
  );
}

export function LanguageSelectorCard() {
  const { lang, setLang } = useLanguage();

  return (
    <section className="rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#2B1B1C]">
            {lang === 'en' ? 'Language (বাংলা / English)' : 'অ্যাপের ভাষা (বাংলা / English)'}
          </h2>
          <p className="mt-0.5 text-xs text-[#6D5B54]">
            {lang === 'en'
              ? 'Choose your preferred language — saved on this device.'
              : 'বাংলা অথবা ইংরেজি বেছে নিন—এটি এই ফোনে সেভ থাকবে।'}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#DFD3C1] bg-[#FAF4EA] p-1">
          <button
            type="button"
            onClick={() => setLang('bn')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              lang === 'bn'
                ? 'bg-white text-[#2B1B1C] shadow-sm'
                : 'text-[#5F4B43] hover:text-[#2B1B1C]'
            }`}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              lang === 'en'
                ? 'bg-[#2B1B1C] text-white shadow-sm'
                : 'text-[#5F4B43] hover:text-[#2B1B1C]'
            }`}
          >
            English
          </button>
        </div>
      </div>
    </section>
  );
}
