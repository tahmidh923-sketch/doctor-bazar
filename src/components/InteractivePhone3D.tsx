import React, { useCallback, useEffect, useRef } from 'react';
import {
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  Home,
  Menu,
  Receipt,
  ShieldCheck,
  Store,
  User,
  Wallet,
} from 'lucide-react';
import { AppLogo } from './AppLogo';

export type PhoneScreenMode = 'home' | 'rent' | 'receipt' | 'shops' | 'azan' | 'ledger';

export interface PhonePrayerItem {
  id: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
  name: string;
  time: string;
  active: boolean;
}

interface InteractivePhone3DProps {
  marketTitle: string;
  salam: string;
  timeLabel: string;
  dateLabel: string;
  isEn: boolean;
  screenMode?: PhoneScreenMode;
  liveWaqts?: PhonePrayerItem[];
  onInteract?: () => void;
  faceFront?: boolean;
}

// Rest angle matching the sleek 3/4 reference pose
const REST_ROT_Y = -20;
const REST_ROT_X = 7;
const FRONT_ROT_Y = 0;
const FRONT_ROT_X = 2;
const MAX_TILT_X = 18;
const MIN_TILT_X = -18;
const HALF_THICKNESS = 11; // 22px curved metallic body
// 13 curved slices from -11px to +11px (front/back edges use bright brushed rim highlight)
const SLICE_Z_VALUES = [-10, -8.3, -6.6, -5, -3.3, -1.6, 0, 1.6, 3.3, 5, 6.6, 8.3, 10];

export function InteractivePhone3D({
  marketTitle,
  salam,
  timeLabel,
  dateLabel,
  isEn,
  screenMode = 'home',
  liveWaqts,
  onInteract,
  faceFront = false,
}: InteractivePhone3DProps) {
  const phoneRef = useRef<HTMLDivElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);
  const restRef = useRef({
    x: faceFront ? FRONT_ROT_X : REST_ROT_X,
    y: faceFront ? FRONT_ROT_Y : REST_ROT_Y,
  });

  // Spring physics state kept entirely in refs for butter-smooth 60-120fps motion
  const rotRef = useRef({ x: restRef.current.x, y: restRef.current.y });
  const targetRef = useRef({ x: restRef.current.x, y: restRef.current.y });
  const velRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    dragStartRotY: number;
    dragStartRotX: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    dragStartRotY: REST_ROT_Y,
    dragStartRotX: REST_ROT_X,
    moved: false,
  });
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);
  const springActiveRef = useRef(false);
  const ambientRafRef = useRef<number | null>(null);
  const ambientPhaseRef = useRef(0);
  const ambientLastTimeRef = useRef(0);
  const ambientEnabledRef = useRef(true);
  const prevScreenModeRef = useRef<PhoneScreenMode>(screenMode);

  const paintTransform = useCallback((x: number, y: number, floatY = 0) => {
    const el = phoneRef.current;
    if (el) {
      el.style.transform = `translateY(${floatY.toFixed(2)}px) rotateY(${y.toFixed(2)}deg) rotateX(${x.toFixed(2)}deg)`;
    }
    const glare = glareRef.current;
    if (glare) {
      const normalized = ((y % 360) + 360) % 360;
      const shift = Math.sin((normalized * Math.PI) / 180) * 40;
      glare.style.background = `linear-gradient(118deg, transparent ${16 + shift}%, rgba(255,255,255,0.28) ${46 + shift}%, transparent ${72 + shift}%)`;
    }
  }, []);

  const stopAmbient = useCallback(() => {
    if (ambientRafRef.current !== null) {
      window.cancelAnimationFrame(ambientRafRef.current);
      ambientRafRef.current = null;
    }
  }, []);

  const startAmbient = useCallback(() => {
    if (!ambientEnabledRef.current || ambientRafRef.current !== null || dragRef.current.active) {
      return;
    }
    ambientLastTimeRef.current = performance.now();

    const loop = (now: number) => {
      if (
        !ambientEnabledRef.current ||
        dragRef.current.active ||
        springActiveRef.current
      ) {
        ambientRafRef.current = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - ambientLastTimeRef.current) / 1000));
      ambientLastTimeRef.current = now;
      ambientPhaseRef.current += dt;
      const t = ambientPhaseRef.current;

      const rest = restRef.current;
      const isFront = Math.abs(rest.y) < 1;
      const swingY = isFront ? 9.5 : 12.5;
      const swingX = isFront ? 2.4 : 3.2;

      const nextY = rest.y + Math.sin(t * 0.72) * swingY;
      const nextX = rest.x + Math.cos(t * 0.54) * swingX;
      const floatY = Math.sin(t * 0.85) * -3.5;

      rotRef.current = { x: nextX, y: nextY };
      paintTransform(nextX, nextY, floatY);

      ambientRafRef.current = window.requestAnimationFrame(loop);
    };

    ambientRafRef.current = window.requestAnimationFrame(loop);
  }, [paintTransform]);

  const stopLoop = useCallback(() => {
    stopAmbient();
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    springActiveRef.current = false;
  }, [stopAmbient]);

  // Damped spring loop that smoothly glides phone back to rest angle (or completes a 360° turn)
  const startSpring = useCallback(() => {
    stopAmbient();
    if (springActiveRef.current) return;
    springActiveRef.current = true;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const stiffness = 92; // responsive, lively spring
      const damping = 12.5; // crisp, smooth settle with tiny organic bounce

      const ax = (targetRef.current.x - rotRef.current.x) * stiffness - velRef.current.x * damping;
      const ay = (targetRef.current.y - rotRef.current.y) * stiffness - velRef.current.y * damping;

      velRef.current.x += ax * dt;
      velRef.current.y += ay * dt;
      rotRef.current.x += velRef.current.x * dt;
      rotRef.current.y += velRef.current.y * dt;

      paintTransform(rotRef.current.x, rotRef.current.y);

      const settled =
        Math.abs(targetRef.current.x - rotRef.current.x) < 0.08 &&
        Math.abs(targetRef.current.y - rotRef.current.y) < 0.08 &&
        Math.abs(velRef.current.x) < 0.15 &&
        Math.abs(velRef.current.y) < 0.15;

      if (settled) {
        rotRef.current.x = targetRef.current.x;
        rotRef.current.y = targetRef.current.y;
        velRef.current.x = 0;
        velRef.current.y = 0;
        paintTransform(rotRef.current.x, rotRef.current.y);
        rafRef.current = null;
        springActiveRef.current = false;
        ambientPhaseRef.current = 0;
        startAmbient();
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [paintTransform, startAmbient, stopAmbient]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ambientEnabledRef.current = !prefersReduced;
    paintTransform(rotRef.current.x, rotRef.current.y);
    if (!prefersReduced) {
      startAmbient();
    }
    return () => stopLoop();
  }, [paintTransform, startAmbient, stopLoop]);

  useEffect(() => {
    const nextX = faceFront ? FRONT_ROT_X : REST_ROT_X;
    const nextY = faceFront ? FRONT_ROT_Y : REST_ROT_Y;
    restRef.current = { x: nextX, y: nextY };
    if (dragRef.current.active) return;
    const nearestTurn = Math.round((rotRef.current.y - nextY) / 360) * 360 + nextY;
    targetRef.current = { x: nextX, y: nearestTurn };
    startSpring();
  }, [faceFront, startSpring]);

  // Keep prevScreenModeRef synced without jolting the phone mid-scroll
  useEffect(() => {
    prevScreenModeRef.current = screenMode;
  }, [screenMode]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    onInteract?.();
    stopLoop();
    velRef.current = { x: 0, y: 0 };
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      dragStartRotY: rotRef.current.y,
      dragStartRotX: rotRef.current.x,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;

    const totalDx = e.clientX - d.startX;
    const totalDy = e.clientY - d.startY;
    if (!d.moved && Math.abs(totalDx) < 3 && Math.abs(totalDy) < 3) return;
    d.moved = true;

    // 1:1 responsive horizontal spin (full 360°+) & subtle vertical tilt
    const nextY = d.dragStartRotY + totalDx * 0.9;
    const nextX = Math.max(
      MIN_TILT_X,
      Math.min(MAX_TILT_X, d.dragStartRotX - totalDy * 0.25),
    );

    rotRef.current = { x: nextX, y: nextY };
    paintTransform(nextX, nextY);

    d.lastX = e.clientX;
    d.lastY = e.clientY;
  };

  const releaseAndSpringBack = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    d.pointerId = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    // Release gently springs the phone back to its clean active rest pose (3/4 on hero, straight front in chapters)
    const rest = restRef.current;
    const nearestTurn = Math.round((rotRef.current.y - rest.y) / 360) * 360 + rest.y;
    targetRef.current = { x: rest.x, y: nearestTurn };
    startSpring();
  };

  const handleFull360Spin = () => {
    onInteract?.();
    stopLoop();
    const rest = restRef.current;
    const current = rotRef.current.y;
    const nextTurn = Math.round((current - rest.y) / 360) * 360 + 360 + rest.y;
    targetRef.current = { x: rest.x, y: nextTurn };
    startSpring();
  };
  void handleFull360Spin;

  // Subtle magnetic 3D tilt when hovering on desktop (without pressing)
  const handleHoverMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active || e.pointerType !== 'mouse') return;
    const rest = restRef.current;
    const r = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const ny = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    targetRef.current = {
      x: Math.max(MIN_TILT_X, Math.min(MAX_TILT_X, rest.x - ny * 7)),
      y: rest.y + nx * 16,
    };
    startSpring();
  };

  const handleHoverLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active || e.pointerType !== 'mouse') return;
    targetRef.current = { x: restRef.current.x, y: restRef.current.y };
    startSpring();
  };

  const activeNav: 'home' | 'shops' | 'receipt' | 'azan' | 'account' =
    screenMode === 'shops'
      ? 'shops'
      : screenMode === 'receipt'
        ? 'receipt'
        : screenMode === 'azan'
          ? 'azan'
          : screenMode === 'ledger'
            ? 'account'
            : 'home';

  const renderScreenBody = () => {
    if (screenMode === 'receipt') {
      return (
        <div className="space-y-1.5 p-2 sm:space-y-2 sm:p-2.5">
          <div className="phone-live-shimmer rounded-xl bg-gradient-to-br from-[#0A6270] to-[#04303C] p-2 text-white sm:p-2.5">
            <p className="text-[7px] text-[#CCFBF1]">
              {isEn ? 'Digital Payment Receipt' : 'ডিজিটাল পেমেন্ট রসিদ'}
            </p>
            <p className="mt-0.5 text-[10.5px] font-bold sm:text-[11px]">
              {isEn ? 'Payment Confirmed' : 'ভাড়া পরিশোধ নিশ্চিত'}
            </p>
            <p className="mt-0.5 font-mono text-[8.5px] text-[#FDE68A] sm:mt-1 sm:text-[9px]">#SR-2026-104</p>
          </div>
          <div className="space-y-1 rounded-xl border border-[#CBE0E4] bg-white p-2 text-[7.5px] sm:space-y-1.5 sm:p-2.5 sm:text-[8px]">
            <div className="flex items-center justify-between border-b border-[#EBF3F4] pb-1">
              <span className="text-[#557078]">{isEn ? 'Shop' : 'দোকান'}</span>
              <span className="font-bold text-[#0F2A33]">{isEn ? 'Shop #04' : 'দোকান নং ০৪'}</span>
            </div>
            <div className="flex items-center justify-between border-b border-[#EBF3F4] pb-1">
              <span className="text-[#557078]">{isEn ? 'Method' : 'মাধ্যম'}</span>
              <span className="font-bold text-[#0A6270]">
                {isEn ? 'bKash / Cash' : 'বিকাশ / ক্যাশ'}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-[#EBF3F4] pb-1">
              <span className="text-[#557078]">{isEn ? 'Discount' : 'ডিসকাউন্ট'}</span>
              <span className="font-bold text-[#0F766E]">- ৳১০০</span>
            </div>
            <div className="flex items-center justify-between pt-0.5">
              <span className="font-bold text-[#142B33]">{isEn ? 'Status' : 'অবস্থা'}</span>
              <span className="phone-live-pulse inline-flex items-center gap-0.5 rounded-full bg-[#E6F7F2] px-1.5 py-0.5 text-[7px] font-bold text-[#0F766E]">
                <CheckCircle2 className="h-2.5 w-2.5" />
                {isEn ? 'Approved' : 'অনুমোদিত'}
              </span>
            </div>
          </div>
          <div className="phone-live-shimmer phone-live-btn rounded-xl bg-[#0A6270] px-2 py-1.5 text-center text-[8px] font-bold text-white shadow-xs sm:py-2 sm:text-[8.5px]">
            {isEn ? 'Download / Print Receipt' : 'রসিদ প্রিন্ট ও সংরক্ষণ করুন'}
          </div>
          <div className="hidden rounded-xl border border-[#DCE7EA] bg-[#F2F9FA] px-2.5 py-2 text-[7.5px] leading-snug text-[#27464F] sm:block">
            {isEn
              ? 'Every approved payment generates a permanent digital copy for both owner and shopkeeper.'
              : 'অনুমোদিত প্রতিটি ভাড়ার রসিদ মালিক ও দোকানদার দুই পক্ষই যেকোনো সময় দেখতে পারবেন।'}
          </div>
        </div>
      );
    }

    if (screenMode === 'shops') {
      const sampleShops = isEn
        ? [
            { num: '01', name: 'Grocery Store', status: 'Paid', ok: true },
            { num: '02', name: 'Pharmacy Care', status: 'Paid', ok: true },
            { num: '03', name: 'Cloth House', status: 'Pending', ok: false },
            { num: '04', name: 'Tea & Snacks', status: 'Due', ok: false },
          ]
        : [
            { num: '০১', name: 'মুদি দোকান', status: 'পরিশোধ', ok: true },
            { num: '০২', name: 'ফার্মেসি', status: 'পরিশোধ', ok: true },
            { num: '০৩', name: 'কাপড়ের দোকান', status: 'অপেক্ষমান', ok: false },
            { num: '০৪', name: 'চা ও নাস্তা', status: 'বকেয়া', ok: false },
          ];
      return (
        <div className="space-y-1.5 p-2 sm:space-y-2 sm:p-2.5">
          <div className="flex items-center justify-between px-0.5">
            <p className="text-[9.5px] font-extrabold text-[#0A5A63] sm:text-[10px]">
              {isEn ? 'Market Shops' : 'মার্কেটের সব দোকান'}
            </p>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F6F3] px-1.5 py-0.5 text-[6.5px] font-bold text-[#0F766E] sm:px-2 sm:text-[7px]">
              <span className="phone-live-dot h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              {isEn ? 'Live List' : 'তালিকা'}
            </span>
          </div>
          <div className="space-y-1 sm:space-y-1.5">
            {sampleShops.map((shop, idx) => (
              <div
                key={shop.num}
                className="flex items-center justify-between rounded-xl border border-[#DCE7EA] bg-white px-2 py-1 sm:px-2.5 sm:py-2"
              >
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-lg bg-[#E8F4F6] text-[7.5px] font-extrabold text-[#0A6270] sm:h-6 sm:w-6 sm:text-[8px]">
                    {shop.num}
                  </span>
                  <div className="leading-tight">
                    <p className="text-[8px] font-bold text-[#142B33] sm:text-[8.5px]">{shop.name}</p>
                    <p className="hidden text-[6.5px] text-[#557078] sm:block">
                      {isEn ? 'Monthly ledger' : 'মাসিক ভাড়া হিসাব'}
                    </p>
                  </div>
                </div>
                <span
                  className={`phone-live-pulse rounded-full px-1.5 py-0.5 text-[6.5px] font-bold sm:text-[7px] ${
                    shop.ok ? 'bg-[#E6F7F2] text-[#0F766E]' : 'bg-[#FEF3C7] text-[#92400E]'
                  }`}
                  style={{ animationDelay: `${idx * 0.4}s` }}
                >
                  {shop.status}
                </span>
              </div>
            ))}
          </div>
          <div className="phone-live-shimmer rounded-xl bg-[#0A6270] px-2 py-1 text-center text-[7.5px] font-bold text-white sm:px-2.5 sm:py-1.5 sm:text-[8px]">
            {isEn ? 'Tap any shop for full history' : 'যেকোনো দোকানে ট্যাপ করে ইতিহাস দেখুন'}
          </div>
        </div>
      );
    }

    if (screenMode === 'azan') {
      const waqts =
        liveWaqts && liveWaqts.length === 5
          ? liveWaqts
          : isEn
            ? [
                { id: 'fajr' as const, name: 'Fajr', time: '05:18 AM', active: false },
                { id: 'dhuhr' as const, name: 'Dhuhr', time: '12:04 PM', active: false },
                { id: 'asr' as const, name: 'Asr', time: '03:42 PM', active: true },
                { id: 'maghrib' as const, name: 'Maghrib', time: '05:24 PM', active: false },
                { id: 'isha' as const, name: 'Isha', time: '06:44 PM', active: false },
              ]
            : [
                { id: 'fajr' as const, name: 'ফজর', time: '০৫:১৮ AM', active: false },
                { id: 'dhuhr' as const, name: 'যোহর', time: '১২:০৪ PM', active: false },
                { id: 'asr' as const, name: 'আসর', time: '০৩:৪২ PM', active: true },
                { id: 'maghrib' as const, name: 'মাগরিব', time: '০৫:২৪ PM', active: false },
                { id: 'isha' as const, name: 'এশা', time: '০৬:৪৪ PM', active: false },
              ];
      return (
        <div className="space-y-1.5 p-2 sm:space-y-2 sm:p-2.5">
          <div className="phone-live-shimmer rounded-xl bg-gradient-to-br from-[#0F766E] via-[#0A5D6A] to-[#053644] p-1.5 text-white sm:p-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[6.5px] text-[#CCFBF1] sm:text-[7px]">
                {isEn ? 'Masjid an-Nabawi Voice' : 'মসজিদে নববীর কণ্ঠে'}
              </p>
              <Bell className="phone-live-dot h-2.5 w-2.5 text-[#FDE68A] sm:h-3 sm:w-3" />
            </div>
            <p className="mt-0.5 text-[9.5px] font-bold sm:text-[11px]">
              {isEn ? 'Madinah Azan & Dua' : 'মদিনার আযান ও দোয়া'}
            </p>
            <p className="mt-0.5 hidden text-[7.5px] text-white/85 sm:block">
              {isEn ? 'Works completely offline' : 'ইন্টারনেট ছাড়াই ওয়াক্ত হলে বাজবে'}
            </p>
          </div>
          <div className="space-y-1">
            {waqts.map((w) => (
              <div
                key={w.name}
                className={`flex items-center justify-between rounded-lg px-2 py-0.5 text-[8px] sm:px-2.5 sm:py-1.5 sm:text-[8.5px] ${
                  w.active
                    ? 'phone-live-pulse border border-[#0F766E]/40 bg-[#E6F7F2] font-bold text-[#053A44]'
                    : 'border border-[#DCE7EA] bg-white text-[#233E47]'
                }`}
              >
                <span>{w.name}</span>
                <span className="font-mono text-[7.5px] tabular-nums sm:text-[8px]">{w.time}</span>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-[#F3D29B] bg-[#FFFBEB] px-2 py-1 text-center text-[6.5px] font-semibold text-[#78350F] sm:px-2.5 sm:py-1.5 sm:text-[7px]">
            {isEn ? 'Dua after Azan included' : 'আযান শেষে স্বয়ংক্রিয়ভাবে দোয়া পড়বে'}
          </div>
          <div className="hidden items-center justify-between rounded-xl border border-[#CBE0E4] bg-[#F2F9FA] px-2.5 py-2 text-[7.5px] sm:flex">
            <span className="font-bold text-[#064857]">
              {isEn ? 'Audio Mode' : 'অডিও মোড'}
            </span>
            <span className="rounded-full bg-[#0A6270] px-2 py-0.5 text-[6.5px] font-bold text-white">
              {isEn ? 'Madinah · Offline' : 'মদিনা · অফলাইন'}
            </span>
          </div>
        </div>
      );
    }

    if (screenMode === 'ledger') {
      const bars = [48, 72, 60, 86, 68, 92];
      return (
        <div className="space-y-1.5 p-2 sm:space-y-2 sm:p-2.5">
          <div className="phone-live-shimmer rounded-xl bg-gradient-to-br from-[#0A6270] to-[#04303C] p-1.5 text-white sm:p-2.5">
            <p className="text-[6.5px] text-[#CCFBF1] sm:text-[7px]">
              {isEn ? 'Monthly Summary' : 'মাসিক হিসাব ও রিপোর্ট'}
            </p>
            <p className="mt-0.5 text-[9.5px] font-bold sm:text-[11px]">
              {isEn ? 'Complete Market Ledger' : 'সম্পূর্ণ মার্কেট খতিয়ান'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-xl border border-[#DCE7EA] bg-white p-1.5 sm:p-2">
              <p className="text-[6.5px] text-[#557078] sm:text-[7px]">{isEn ? 'Collected' : 'মোট আদায়'}</p>
              <p className="mt-0.5 text-[9px] font-extrabold text-[#0F766E] sm:text-[10px]">
                {isEn ? 'Synced' : 'হালনাগাদ'}
              </p>
            </div>
            <div className="rounded-xl border border-[#DCE7EA] bg-white p-1.5 sm:p-2">
              <p className="text-[6.5px] text-[#557078] sm:text-[7px]">{isEn ? 'Backup' : 'ক্লাউড ব্যাকআপ'}</p>
              <p className="mt-0.5 text-[9px] font-extrabold text-[#0A6270] sm:text-[10px]">
                {isEn ? 'Secure' : 'নিরাপদ'}
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-[#DCE7EA] bg-white p-1.5 sm:p-2.5">
            <div className="mb-1 flex items-center justify-between text-[7px] font-bold text-[#142B33] sm:mb-2 sm:text-[7.5px]">
              <span>{isEn ? 'Collection Trend' : 'আদায়ের ধারা'}</span>
              <BarChart3 className="h-3 w-3 text-[#0A6270]" />
            </div>
            <div className="flex h-12 items-end justify-between gap-1 px-0.5 sm:h-16 sm:gap-1.5 sm:px-1">
              {bars.map((pct, i) => (
                <div
                  key={i}
                  className="phone-live-bar flex-1 rounded-t-md bg-gradient-to-t from-[#064857] to-[#14B8A6]"
                  style={{ height: `${pct}%`, animationDelay: `${i * 0.25}s` }}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl bg-[#E8F6F3] px-2 py-1 text-[7px] font-semibold text-[#064857] sm:px-2.5 sm:py-2 sm:text-[7.5px]">
            <ShieldCheck className="phone-live-dot h-3 w-3 shrink-0 text-[#0F766E] sm:h-3.5 sm:w-3.5" />
            <span>
              {isEn ? 'Protected with Firebase cloud' : 'Firebase সার্ভারে সুরক্ষিত ব্যাকআপ'}
            </span>
          </div>
          <div className="hidden grid-cols-2 gap-1.5 sm:grid">
            <div className="rounded-xl border border-[#DCE7EA] bg-white p-2">
              <p className="text-[6.5px] text-[#557078]">
                {isEn ? 'Early Discount' : 'আগাম ছাড়'}
              </p>
              <p className="mt-0.5 text-[8.5px] font-bold text-[#0F766E]">
                {isEn ? '৳100 (5–10)' : '৳১০০ (৫–১০ তারিখ)'}
              </p>
            </div>
            <div className="rounded-xl border border-[#DCE7EA] bg-white p-2">
              <p className="text-[6.5px] text-[#557078]">
                {isEn ? 'Reports' : 'রিপোর্ট'}
              </p>
              <p className="mt-0.5 text-[8.5px] font-bold text-[#0A6270]">
                {isEn ? 'Printable' : 'প্রিন্ট ও PDF'}
              </p>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-2 p-2.5">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5">
            <AppLogo className="h-4 w-4 rounded-sm" />
            <span className="text-[10px] font-extrabold text-[#0A5A63]">{marketTitle}</span>
          </div>
          <div className="flex items-center gap-1 text-[#4A6369]">
            <Bell className="h-3 w-3" />
            <Menu className="h-3 w-3" />
          </div>
        </div>

        <div className="phone-live-shimmer rounded-xl bg-gradient-to-br from-[#0F8387] via-[#0A5D6A] to-[#053644] p-2 text-white sm:p-2.5">
          <p className="text-[7.5px] text-white/80">{salam}</p>
          <p className="mt-0.5 text-[10.5px] font-bold leading-tight sm:text-[11px]">
            {screenMode === 'rent'
              ? isEn
                ? 'Simple monthly rent & dues'
                : 'মাসিক ভাড়া ও বকেয়ার সহজ হিসাব'
              : isEn
                ? 'Rent & receipts in your hand'
                : 'দোকান ভাড়া ও হিসাব হাতের মুঠোয়'}
          </p>
          <p className="mt-1 inline-flex items-center gap-1 font-mono text-[8px] text-[#FDE68A] tabular-nums">
            <span className="phone-live-dot h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            {timeLabel}
          </p>
          <div className="mt-1.5 grid grid-cols-2 gap-1 sm:mt-2">
            <span className="phone-live-btn rounded-full bg-white px-1.5 py-0.5 text-center text-[7.5px] font-bold text-[#074957]">
              {isEn ? 'Rent Bill' : 'ভাড়া হিসাব'}
            </span>
            <span className="rounded-full border border-white/35 bg-white/10 px-1.5 py-0.5 text-center text-[7.5px] font-semibold text-white">
              {isEn ? 'Receipts' : 'রসিদ দেখুন'}
            </span>
          </div>
        </div>

        <div className="phone-live-pulse flex items-center gap-2 rounded-xl border border-[#BFE0DA] bg-[#E8F6F3] px-2 py-1.5 sm:px-2.5 sm:py-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0A6270] text-white">
            <Bell className="phone-live-dot h-3 w-3" />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[9px] font-bold text-[#053A44]">
              {isEn ? 'Madinah Azan & Dua' : 'মদিনার আযান ও দোয়া'}
            </p>
            <p className="truncate text-[7.5px] text-[#17555F]">{dateLabel}</p>
          </div>
        </div>

        <div className="space-y-1">
          <p className="px-0.5 text-[8px] font-bold text-[#4A6369]">
            {isEn ? 'At a glance' : 'এক নজরে'}
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="phone-live-shimmer rounded-xl border border-[#DCE7EA] bg-white p-1.5 sm:p-2">
              <Building2 className="h-3.5 w-3.5 text-[#0A6270]" />
              <p className="mt-1 text-[9.5px] font-bold text-[#142B33] sm:text-[10px]">
                {isEn ? 'Shops' : 'দোকান'}
              </p>
              <p className="text-[7px] text-[#557078]">
                {isEn ? 'Auto monthly bill' : 'মাসিক বিল হিসাব'}
              </p>
            </div>
            <div className="phone-live-shimmer rounded-xl border border-[#DCE7EA] bg-white p-1.5 sm:p-2">
              <Wallet className="h-3.5 w-3.5 text-[#0F766E]" />
              <p className="mt-1 text-[9.5px] font-bold text-[#142B33] sm:text-[10px]">
                {isEn ? 'Offline' : 'অফলাইন'}
              </p>
              <p className="text-[7px] text-[#557078]">
                {isEn ? 'Cloud synced' : 'ক্লাউড ব্যাকআপ'}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col items-center gap-2.5">
      {/* Perspective Stage — touch-action: pan-y keeps vertical scrolling silky on phones! */}
      <div
        role="img"
        tabIndex={0}
        aria-label={
          isEn
            ? 'Interactive 3D phone — drag to spin'
            : 'থ্রিডি ফোন — ঘোরাতে টাচ করে টানুন'
        }
        onKeyDown={(e) => {
          stopLoop();
          if (e.key === 'ArrowLeft') targetRef.current.y = rotRef.current.y - 35;
          else if (e.key === 'ArrowRight') targetRef.current.y = rotRef.current.y + 35;
          else if (e.key === 'ArrowUp')
            targetRef.current.x = Math.min(MAX_TILT_X, rotRef.current.x + 10);
          else if (e.key === 'ArrowDown')
            targetRef.current.x = Math.max(MIN_TILT_X, rotRef.current.x - 10);
          else return;
          startSpring();
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={(e) => {
          if (dragRef.current.active) {
            handlePointerMove(e);
          } else {
            handleHoverMove(e);
          }
        }}
        onPointerUp={releaseAndSpringBack}
        onPointerCancel={releaseAndSpringBack}
        onPointerLeave={handleHoverLeave}
        className="hero-phone-stage relative flex items-center justify-center cursor-grab select-none active:cursor-grabbing"
      >
        {/* Subtle luminous peacock halo directly behind the phone */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[330px] w-[330px] -translate-x-1/2 -translate-y-1/2 rounded-full sm:h-[460px] sm:w-[460px]"
          style={{
            background:
              'radial-gradient(closest-side, rgba(94, 234, 212, 0.24), rgba(94, 234, 212, 0) 74%)',
          }}
        />

        {/* Sleek tall 300:640 ratio 3D phone matching the reference site's curved 13-slice body */}
        <div
          ref={phoneRef}
          className="phone-3d-body relative h-[320px] w-[155px] sm:h-[456px] sm:w-[220px] lg:h-[504px] lg:w-[242px]"
          style={{
            transform: `rotateY(${REST_ROT_Y}deg) rotateX(${REST_ROT_X}deg)`,
          }}
        >
          {/* 13 Stacked Rounded Slices — creates a seamless curved metallic chassis with zero square corners or gaps! */}
          {SLICE_Z_VALUES.map((z, idx) => {
            const isRim = idx === 0 || idx === SLICE_Z_VALUES.length - 1;
            return (
              <div
                key={z}
                aria-hidden="true"
                className={`phone-3d-slice ${isRim ? 'phone-3d-rim' : ''}`}
                style={{ transform: `translateZ(${z}px)` }}
              />
            );
          })}

          {/* FRONT FACE — Real live Shop Rent UI */}
          <div
            className="phone-3d-face phone-3d-front pointer-events-none flex flex-col justify-between overflow-hidden rounded-[36px] border-[4px] border-[#0E3944] bg-[#FAF6F0] text-[#17282E]"
            style={{ transform: `translateZ(${HALF_THICKNESS}px)` }}
          >
            {/* Dynamic Moving Glass Reflection */}
            <div
              ref={glareRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20"
            />

            <div>
              <div className="flex items-center justify-between bg-white px-4 pb-1 pt-2 text-[9px] font-bold text-[#142126]">
                <span className="tabular-nums">9:41</span>
                <div className="h-3.5 w-14 rounded-full bg-[#0F1418]" />
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-1.5 w-3 rounded-[2px] border border-[#142126] bg-[#142126]" />
                </span>
              </div>

              {renderScreenBody()}
            </div>

            <div className="relative flex items-center justify-around border-t border-[#DCE7EA] bg-white px-2 pb-2 pt-1.5 text-[6.5px] font-semibold text-[#557078]">
              <span
                className={`flex flex-col items-center gap-0.5 ${
                  activeNav === 'home' ? 'font-bold text-[#0A6270]' : ''
                }`}
              >
                <Home className="h-3 w-3" />
                <span>{isEn ? 'Home' : 'হোম'}</span>
              </span>
              <span
                className={`flex flex-col items-center gap-0.5 ${
                  activeNav === 'shops' ? 'font-bold text-[#0A6270]' : ''
                }`}
              >
                <Store className="h-3 w-3" />
                <span>{isEn ? 'Shop' : 'দোকান'}</span>
              </span>
              <span
                className={`-mt-4 flex h-7 w-7 items-center justify-center rounded-full text-white shadow-md ring-2 ring-white ${
                  activeNav === 'receipt' ? 'bg-[#0F766E]' : 'bg-[#0A6270]'
                }`}
              >
                <Receipt className="h-3.5 w-3.5" />
              </span>
              <span
                className={`flex flex-col items-center gap-0.5 ${
                  activeNav === 'azan' ? 'font-bold text-[#0A6270]' : ''
                }`}
              >
                <Bell className="h-3 w-3" />
                <span>{isEn ? 'Azan' : 'আযান'}</span>
              </span>
              <span
                className={`flex flex-col items-center gap-0.5 ${
                  activeNav === 'account' ? 'font-bold text-[#0A6270]' : ''
                }`}
              >
                <User className="h-3 w-3" />
                <span>{isEn ? 'Ledger' : 'হিসাব'}</span>
              </span>
            </div>
          </div>

          {/* BACK FACE — Realistic Smartphone Back Cover with Triple Camera & Branding */}
          <div
            aria-hidden="true"
            className="phone-3d-face phone-3d-back pointer-events-none flex flex-col items-center justify-between overflow-hidden rounded-[36px] border-[4px] border-[#1A5866] bg-gradient-to-br from-[#0F6575] via-[#083F4C] to-[#04242F] p-5 text-white"
            style={{ transform: `rotateY(180deg) translateZ(${HALF_THICKNESS}px)` }}
          >
            <div className="flex w-full justify-start">
              <div className="grid h-[76px] w-[72px] grid-cols-2 grid-rows-2 gap-1.5 rounded-[20px] border border-white/15 bg-[#062933]/90 p-2 shadow-inner">
                <div className="phone-camera-lens" />
                <div className="flex flex-col items-center justify-around">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FEF3C7] ring-2 ring-white/25" />
                  <span className="h-2 w-2 rounded-full bg-[#0E7490]/60" />
                </div>
                <div className="phone-camera-lens" />
                <div className="phone-camera-lens" />
              </div>
            </div>

            <div className="flex flex-col items-center gap-2 text-center opacity-95">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/12 p-1.5 ring-1 ring-white/25">
                <AppLogo className="h-full w-full rounded-xl" />
              </div>
              <div>
                <p className="font-display text-sm font-bold text-white">{marketTitle}</p>
                <p className="text-[10px] font-medium tracking-wider text-[#99F6E4]">Shop Rent</p>
              </div>
            </div>

            <div className="h-2" />
          </div>
        </div>
      </div>
    </div>
  );
}
