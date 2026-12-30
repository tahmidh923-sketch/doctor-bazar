import React, { useEffect, useRef, useState } from 'react';
import { Bell, CreditCard, Gift, KeyRound, Receipt, Sparkles, Tag, Wallet } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { toBanglaDigits } from '../utils/rentLogic';

interface TenantPromoQuickFeaturesProps {
  hasDueInvoice: boolean;
  urgentNoticeCount: number;
  onPayRent: () => void;
  onOpenPayments: () => void;
  onOpenNotices: () => void;
  onOpenProfile: () => void;
}

interface PromoSlide {
  id: string;
  surfaceClass: string;
  badgeBn: string;
  badgeEn: string;
  highlightBn: string;
  highlightEn: string;
  highlightUnitBn: string;
  highlightUnitEn: string;
  headlineBn: string;
  headlineEn: string;
  sublineBn: string;
  sublineEn: string;
  ctaBn: string;
  ctaEn: string;
  noteBn: string;
  noteEn: string;
  icon: 'gift' | 'tag' | 'sparkles';
  action: 'pay' | 'payments' | 'notices';
}

const PROMO_SLIDES: PromoSlide[] = [
  {
    id: 'discount-100',
    surfaceClass: 'promo-slide-crimson',
    badgeBn: 'বিশেষ ছাড়',
    badgeEn: 'Special Offer',
    highlightBn: '১০০',
    highlightEn: '100',
    highlightUnitBn: '৳ পর্যন্ত ডিসকাউন্ট*',
    highlightUnitEn: 'Tk Max Discount*',
    headlineBn: 'দোকান ভাড়া ৫ থেকে ১০ তারিখের মধ্যে দিলে ১০০ টাকা পর্যন্ত ডিসকাউন্ট',
    headlineEn: 'Pay shop rent between the 5th and 10th to get up to 100 Tk discount',
    sublineBn: 'সময়মতো ভাড়া পরিশোধ করে সাশ্রয় করুন প্রতি মাসে।',
    sublineEn: 'Save every month by paying your rent on time.',
    ctaBn: 'ট্যাপ করুন',
    ctaEn: 'Tap Now',
    noteBn: '*শর্ত সাপেক্ষে প্রযোজ্য',
    noteEn: '*Terms apply',
    icon: 'gift',
    action: 'pay',
  },
  {
    id: 'date-window',
    surfaceClass: 'promo-slide-emerald',
    badgeBn: 'সময়মতো পরিশোধ',
    badgeEn: 'On-Time Reward',
    highlightBn: '৫–১০',
    highlightEn: '5–10',
    highlightUnitBn: 'তারিখের বিশেষ সুযোগ',
    highlightUnitEn: 'Date Window Offer',
    headlineBn: 'প্রতি মাসের ৫ থেকে ১০ তারিখের মধ্যে ভাড়া দিন, ছাড় পান!',
    headlineEn: 'Pay between the 5th and 10th each month for the discount!',
    sublineBn: 'দোকান ভাড়া ৫–১০ তারিখের মধ্যে দিলে ১০০ টাকা পর্যন্ত ডিসকাউন্ট।',
    sublineEn: 'Get up to 100 Tk discount when paying within the 5th–10th.',
    ctaBn: 'ভাড়া দিন',
    ctaEn: 'Pay Rent',
    noteBn: '*বাজার মালিকের অনুমোদন সাপেক্ষে',
    noteEn: '*Subject to owner confirmation',
    icon: 'tag',
    action: 'pay',
  },
  {
    id: 'easy-receipt',
    surfaceClass: 'promo-slide-royal',
    badgeBn: 'ডিজিটাল হিসাব',
    badgeEn: 'Digital Receipt',
    highlightBn: '২৪/৭',
    highlightEn: '24/7',
    highlightUnitBn: 'সহজ পেমেন্ট ও রসিদ',
    highlightUnitEn: 'Easy Pay & Receipt',
    headlineBn: 'বিকাশ বা নগদে ভাড়া পাঠিয়ে সাথে সাথেই রসিদ বুঝে নিন',
    headlineEn: 'Send rent via bKash or Nagad and get your digital receipt',
    sublineBn: 'সব পেমেন্টের ইতিহাস ও বকেয়া হিসাব এক নজরে দেখুন।',
    sublineEn: 'Check all payment history and due balance in one place.',
    ctaBn: 'হিসাব দেখুন',
    ctaEn: 'View History',
    noteBn: '*অনলাইন ও অফলাইন — সবসময় দেখা যায়',
    noteEn: '*Viewable anytime online & offline',
    icon: 'sparkles',
    action: 'payments',
  },
];

function SlideIcon({ kind }: { kind: PromoSlide['icon'] }) {
  if (kind === 'tag') return <Tag className="h-7 w-7" />;
  if (kind === 'sparkles') return <Sparkles className="h-7 w-7" />;
  return <Gift className="h-7 w-7" />;
}

export function TenantPromoQuickFeatures({
  hasDueInvoice,
  urgentNoticeCount,
  onPayRent,
  onOpenPayments,
  onOpenNotices,
  onOpenProfile,
}: TenantPromoQuickFeaturesProps) {
  const { isEn } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % PROMO_SLIDES.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [paused]);

  function handleSlideAction(action: PromoSlide['action']) {
    if (action === 'pay') {
      if (hasDueInvoice) {
        onPayRent();
      } else {
        onOpenPayments();
      }
      return;
    }
    if (action === 'notices') {
      onOpenNotices();
      return;
    }
    onOpenPayments();
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    setPaused(true);
  }

  function handleTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
    const startX = touchStartX.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartX.current = null;
    setPaused(false);
    if (startX === null || endX === null) return;
    const delta = endX - startX;
    if (Math.abs(delta) < 40) return;
    if (delta < 0) {
      setActiveIndex((prev) => (prev + 1) % PROMO_SLIDES.length);
    } else {
      setActiveIndex((prev) => (prev - 1 + PROMO_SLIDES.length) % PROMO_SLIDES.length);
    }
  }

  const activeSlide = PROMO_SLIDES[activeIndex];

  const quickItems = [
    {
      id: 'pay',
      label: isEn ? 'Pay Rent' : 'ভাড়া দিন',
      icon: Wallet,
      iconClass: 'promo-quick-icon-rose',
      onClick: () => (hasDueInvoice ? onPayRent() : onOpenPayments()),
      badge: 0,
    },
    {
      id: 'payments',
      label: isEn ? 'Receipts' : 'রসিদ ও বিল',
      icon: Receipt,
      iconClass: 'promo-quick-icon-emerald',
      onClick: onOpenPayments,
      badge: 0,
    },
    {
      id: 'notices',
      label: isEn ? 'Notices' : 'নোটিশ বোর্ড',
      icon: Bell,
      iconClass: 'promo-quick-icon-amber',
      onClick: onOpenNotices,
      badge: urgentNoticeCount,
    },
    {
      id: 'profile',
      label: isEn ? 'Profile' : 'প্রোফাইল',
      icon: KeyRound,
      iconClass: 'promo-quick-icon-sky',
      onClick: onOpenProfile,
      badge: 0,
    },
  ];

  return (
    <section className="space-y-4">
      {/* Sliding Promotional Coupon Banner */}
      <div
        className={`promo-offer-banner relative overflow-hidden rounded-2xl shadow-md transition-all duration-500 ${activeSlide.surfaceClass}`}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        role="region"
        aria-roledescription="carousel"
        aria-label={isEn ? 'Rent discount offers' : 'ভাড়া ডিসকাউন্ট অফার'}
      >
        {/* Subtle decorative ticket cutouts on left/right edges */}
        <span
          aria-hidden="true"
          className="promo-ticket-notch pointer-events-none absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full"
        />
        <span
          aria-hidden="true"
          className="promo-ticket-notch pointer-events-none absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full"
        />
        {/* Soft background sheen orbs */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/15 blur-2xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-10 left-12 h-28 w-28 rounded-full bg-[#FFE135]/20 blur-2xl"
        />

        <div className="relative z-10 px-5 pt-4 pb-8 sm:px-6 sm:pt-5 sm:pb-9">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
            {/* Left highlight number + icon badge */}
            <div className="flex items-center gap-3.5">
              <div className="promo-icon-badge flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl">
                <SlideIcon kind={activeSlide.icon} />
              </div>
              <div className="min-w-0">
                <span className="promo-badge-tag inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide">
                  <CreditCard className="h-3 w-3" />
                  {isEn ? activeSlide.badgeEn : activeSlide.badgeBn}
                </span>
                <div className="mt-1 flex items-baseline gap-1.5 leading-none">
                  <span className="promo-highlight-num font-display text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl">
                    {isEn ? activeSlide.highlightEn : activeSlide.highlightBn}
                  </span>
                  <span className="promo-highlight-unit text-sm font-bold sm:text-base">
                    {isEn ? activeSlide.highlightUnitEn : activeSlide.highlightUnitBn}
                  </span>
                </div>
              </div>
            </div>

            {/* Right offer text + CTA */}
            <div className="flex min-w-0 flex-1 flex-col items-start gap-2.5 sm:items-end sm:text-right">
              <p className="promo-headline text-sm font-bold leading-snug sm:max-w-md sm:text-base">
                {isEn ? activeSlide.headlineEn : activeSlide.headlineBn}
              </p>
              <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
                <span className="promo-note text-[11px] font-medium opacity-90 sm:order-2 sm:text-right">
                  {isEn ? activeSlide.noteEn : activeSlide.noteBn}
                </span>
                <button
                  type="button"
                  onClick={() => handleSlideAction(activeSlide.action)}
                  className="promo-cta-btn inline-flex min-h-[36px] items-center justify-center rounded-full px-5 py-1.5 text-sm font-extrabold shadow-sm transition-transform active:scale-95 sm:order-1"
                >
                  {isEn ? activeSlide.ctaEn : activeSlide.ctaBn}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom carousel pill & dots (matching reference card) */}
        <div
          className="absolute bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 backdrop-blur-xs"
          role="tablist"
          aria-label={isEn ? 'Offer slides' : 'অফার স্লাইড'}
        >
          {PROMO_SLIDES.map((slide, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={
                  isEn
                    ? `Show offer ${idx + 1}`
                    : `অফার ${toBanglaDigits(idx + 1)} দেখুন`
                }
                onClick={() => setActiveIndex(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  active ? 'w-6 bg-white' : 'w-2 bg-white/55 hover:bg-white/80'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Quick Features Section */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-display text-base font-bold text-[#2B1B1C] sm:text-lg">
            {isEn ? 'Quick Features' : 'কুইক ফিচারসমূহ'}
          </h2>
          <span className="text-xs font-medium text-[#78645B]">
            {isEn ? '5th–10th Discount' : '৫–১০ তারিখ ছাড়'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {quickItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="group relative flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl border border-[#E8DEC9] bg-white px-3 py-3 text-center transition-all hover:-translate-y-0.5 hover:border-[#D7C4A8] hover:shadow-sm active:scale-[0.98]"
              >
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition-transform group-hover:scale-105 ${item.iconClass}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-xs font-semibold text-[#2B1B1C] sm:text-sm">
                  {item.label}
                </span>
                {item.badge > 0 ? (
                  <span className="absolute right-2.5 top-2.5 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#D91B5C] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                    {isEn ? item.badge : toBanglaDigits(item.badge)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
