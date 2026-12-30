import React, { useState } from 'react';
import { Check, Moon, Palette, Sun, Type } from 'lucide-react';
import { FONT_OPTIONS, THEME_OPTIONS, useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { Modal } from './Modal';

interface ThemeToggleButtonProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggleButton({ compact = false, className = '' }: ThemeToggleButtonProps) {
  const { isDark, toggleTheme } = useTheme();
  const { isEn } = useLanguage();
  const label = isEn ? (isDark ? 'Light' : 'Dark') : isDark ? 'সাদা' : 'কালো';
  const ariaLabel = isEn
    ? isDark
      ? 'Switch to light theme'
      : 'Switch to dark theme'
    : isDark
      ? 'সাদা থিম চালু করুন'
      : 'কালো থিম চালু করুন';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`theme-toggle inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#DFD3C1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3D2A29] transition-colors hover:bg-[#F3EADD] whitespace-nowrap ${className}`}
    >
      {isDark ? <Sun className="h-4 w-4 text-[#F5C61E]" /> : <Moon className="h-4 w-4 text-[#2B1B1C]" />}
      {!compact ? <span>{label}</span> : null}
    </button>
  );
}

export function ThemeSelectorGrid() {
  const { theme, setTheme } = useTheme();
  const { isEn } = useLanguage();

  return (
    <div
      role="radiogroup"
      aria-label={isEn ? 'Choose theme' : 'থিম বাছাই করুন'}
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
    >
      {THEME_OPTIONS.map((opt) => {
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(opt.id)}
            className={`flex min-h-[58px] items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left transition-all ${
              active
                ? 'border-[#7D1D23] bg-[#FAF4EA] shadow-sm'
                : 'border-[#E8DEC9] bg-white hover:bg-[#FAF4EA]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="relative flex h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-black/15 shadow-inner"
                style={{ backgroundColor: opt.surface }}
              >
                <span
                  className="absolute inset-x-0 top-0 h-4"
                  style={{ backgroundColor: opt.header }}
                />
                <span
                  className="absolute bottom-1.5 right-1.5 h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: opt.primary }}
                />
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-[#2B1B1C]">
                  {isEn ? opt.labelEn : opt.labelBn}
                </div>
                <div className="truncate text-[11px] text-[#6D5B54]">
                  {isEn ? opt.descEn : opt.descBn}
                </div>
              </div>
            </div>

            {active ? (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#7D1D23] text-white">
                <Check className="h-3.5 w-3.5" />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function FontSelectorGrid() {
  const { font, setFont } = useTheme();
  const { isEn } = useLanguage();

  return (
    <div
      role="radiogroup"
      aria-label={isEn ? 'Choose Bangla font' : 'বাংলা ফন্ট বাছাই করুন'}
      className="space-y-2.5"
    >
      {FONT_OPTIONS.map((opt) => {
        const active = font === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setFont(opt.id)}
            className={`flex w-full items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-3 text-left transition-all ${
              active
                ? 'border-[#7D1D23] bg-[#FAF4EA] shadow-sm'
                : 'border-[#E8DEC9] bg-white hover:bg-[#FAF4EA]'
            }`}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[#2B1B1C]">
                  {isEn ? opt.labelEn : opt.labelBn}
                </span>
                <span className="text-[11px] font-medium text-[#6D5B54]">
                  · {isEn ? opt.noteEn : opt.noteBn}
                </span>
              </div>
              <div
                className="mt-1 truncate text-[15px] text-[#3D2A29]"
                style={{ fontFamily: opt.familyCss }}
              >
                {opt.sampleBn}
              </div>
            </div>

            {active ? (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#7D1D23] text-white">
                <Check className="h-3.5 w-3.5" />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function ThemeSelectorCard() {
  const { isEn } = useLanguage();

  return (
    <section className="rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-5">
      <div className="mb-3.5 flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F9ECEC] text-[#7D1D23]">
          <Palette className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-[#2B1B1C]">
            {isEn ? 'App Theme (5 Choices)' : 'অ্যাপের থিম (৫টি রঙ)'}
          </h2>
          <p className="text-xs text-[#6D5B54]">
            {isEn
              ? 'Pick your favorite color theme — saved automatically.'
              : 'আপনার পছন্দের থিম বেছে নিন — এই ফোনে সেভ থাকবে।'}
          </p>
        </div>
      </div>
      <ThemeSelectorGrid />
    </section>
  );
}

export function FontSelectorCard() {
  const { isEn } = useLanguage();

  return (
    <section className="rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-5">
      <div className="mb-3.5 flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F9ECEC] text-[#7D1D23]">
          <Type className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-[#2B1B1C]">
            {isEn ? 'Bangla Font (5 Choices)' : 'বাংলা ফন্ট (৫টি স্টাইল)'}
          </h2>
          <p className="text-xs text-[#6D5B54]">
            {isEn
              ? 'Choose the Bengali font style you enjoy reading most.'
              : 'পড়তে সবচেয়ে সুন্দর ও আরামদায়ক বাংলা ফন্টটি বেছে নিন।'}
          </p>
        </div>
      </div>
      <FontSelectorGrid />
    </section>
  );
}

export function AppearancePickerButton({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const { isEn } = useLanguage();
  const label = isEn ? 'Theme & Font' : 'থিম ও ফন্ট';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={isEn ? 'Choose theme and Bangla font' : 'থিম ও বাংলা ফন্ট বাছাই করুন'}
        title={isEn ? 'Choose theme and Bangla font' : 'থিম ও বাংলা ফন্ট বাছাই করুন'}
        className="theme-toggle inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#DFD3C1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3D2A29] transition-colors hover:bg-[#F3EADD] whitespace-nowrap"
      >
        <Palette className="h-4 w-4 text-[#7D1D23]" />
        {!compact ? <span>{label}</span> : null}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={isEn ? 'Theme & Bangla Font' : 'থিম ও বাংলা ফন্ট বাছাই করুন'}
        subtitle={
          isEn
            ? 'Choose from 5 color themes and 5 Bengali fonts — changes save automatically.'
            : '৫টি থিম ও ৫টি বাংলা ফন্ট থেকে আপনার পছন্দমতো নির্বাচন করুন।'
        }
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-6">
          <div>
            <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-[#2B1B1C]">
              <Palette className="h-4 w-4 text-[#7D1D23]" />
              <span>{isEn ? '5 Color Themes' : '৫টি থিম'}</span>
            </div>
            <ThemeSelectorGrid />
          </div>

          <div className="border-t border-[#EFE6D8] pt-5">
            <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-[#2B1B1C]">
              <Type className="h-4 w-4 text-[#7D1D23]" />
              <span>{isEn ? '5 Bangla Fonts' : '৫টি বাংলা ফন্ট'}</span>
            </div>
            <FontSelectorGrid />
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="min-h-[44px] w-full rounded-xl bg-[#7D1D23] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#64151B]"
          >
            {isEn ? 'Done' : 'হয়ে গেছে'}
          </button>
        </div>
      </Modal>
    </>
  );
}
