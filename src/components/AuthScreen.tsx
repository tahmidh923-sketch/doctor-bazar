import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  LogIn,
  MapPin,
  Menu,
  Receipt,
  ShieldCheck,
  Square,
  Store,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { signInWithGoogleForApp } from '../services/firebaseBackend';
import type { ApplicationAgreement, SafeUser, UserRole } from '../types/domain';
import { apiFetch, isFirebaseApiMode, setApiBackendMode } from '../utils/api';
import { normalizeApplicationAgreement } from '../utils/agreementConfig';
import { computeDailyPrayerTimes, formatMinutes12h } from '../utils/prayerTimes';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallButton } from './PWAInstallButton';
import { PrayerTimesModal } from './PrayerTimesModal';
import { InteractivePhone3D, type PhonePrayerItem, type PhoneScreenMode } from './InteractivePhone3D';
import { Modal } from './Modal';
import { ThemeToggleButton } from './ThemeToggleButton';
import { getGreetingParts, useLanguage } from '../context/LanguageContext';
import { AppLogo } from './AppLogo';

const BN_DIGIT_MAP = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
function toBnDigits(input: string): string {
  return input.replace(/\d/g, (d) => BN_DIGIT_MAP[Number(d)] ?? d);
}

// Default Muladi / Barishal coordinates for offline live prayer schedule on landing page
const DEFAULT_MARKET_COORDS = { lat: 22.91, lng: 90.41 };

// Verified positions on public/bangladesh-map.png (672x900)
const BD_MAP_HUB = { x: 352, y: 572 }; // Muladi / Barishal
const BD_MAP_NODES = [
  { id: 'rangpur', x: 185, y: 162, delay: '0.2s' },
  { id: 'rajshahi', x: 122, y: 368, delay: '0.8s' },
  { id: 'khulna', x: 184, y: 598, delay: '1.4s' },
  { id: 'sylhet', x: 562, y: 306, delay: '2.0s' },
  { id: 'chattogram', x: 556, y: 636, delay: '2.6s' },
  { id: 'coxsbazar', x: 586, y: 782, delay: '1.1s' },
];

const SHOWCASE_AUTO_CYCLE_MS = 4800;

interface AuthScreenProps {
  setupRequired: boolean;
  marketName: string;
  address: string;
  applicationAgreement?: ApplicationAgreement;
  onAuthenticated: (token: string, user: SafeUser) => void;
}

type AuthMode = 'home' | 'login' | 'register';

interface ShowcaseItem {
  id: Exclude<PhoneScreenMode, 'home'>;
  label: string;
  labelEn: string;
  title: string;
  titleEn: string;
  sub: string;
  subEn: string;
  previewTarget: 'admin' | 'tenant' | 'azan';
}

const SHOWCASE_ITEMS: ShowcaseItem[] = [
  {
    id: 'rent',
    label: 'ভাড়া',
    labelEn: 'Rent',
    title: 'ভাড়া দেখুন, হিসাব রাখুন',
    titleEn: 'Track Rent & Dues',
    sub: 'প্রতি মাসের দোকান ভাড়া, বকেয়া ও ডিসকাউন্ট হিসাব — সব এক জায়গায়।',
    subEn: 'Monthly shop rent, dues, and early-payment discounts — all in one place.',
    previewTarget: 'admin',
  },
  {
    id: 'receipt',
    label: 'রসিদ',
    labelEn: 'Receipt',
    title: 'সহজ পেমেন্ট, দ্রুত রসিদ',
    titleEn: 'Instant Digital Receipts',
    sub: 'বিকাশ, নগদ বা ক্যাশে পেমেন্ট নিশ্চিত হলেই সাথে সাথে ডিজিটাল রসিদ।',
    subEn: 'Confirm bKash, Nagad, or cash payments and share digital receipts instantly.',
    previewTarget: 'tenant',
  },
  {
    id: 'shops',
    label: 'দোকান',
    labelEn: 'Shops',
    title: 'সব দোকান এক তালিকায়',
    titleEn: 'Every Shop in One List',
    sub: 'কোন দোকানে কত বকেয়া, কার ভাড়া পরিশোধ — এক নজরেই দেখে নিন।',
    subEn: 'See which shops have paid, which are pending, and who has dues at a glance.',
    previewTarget: 'admin',
  },
  {
    id: 'azan',
    label: 'আযান',
    labelEn: 'Azan',
    title: 'মদিনার আযান ও নামাজ',
    titleEn: 'Madinah Azan & Prayer',
    sub: 'নেট ছাড়াই ওয়াক্ত হলে সুন্দর কণ্ঠে আযান ও শেষে দোয়া শোনায়।',
    subEn: 'Hear the Masjid an-Nabawi Azan and Dua on time even while offline.',
    previewTarget: 'azan',
  },
  {
    id: 'ledger',
    label: 'হিসাব',
    labelEn: 'Ledger',
    title: 'মাসিক হিসাব ও রিপোর্ট',
    titleEn: 'Monthly Ledger & Reports',
    sub: 'মোট আদায়, বকেয়া ও ক্লাউড ব্যাকআপ — সব তথ্য নিরাপদে সংরক্ষিত।',
    subEn: 'Total collections, dues, and cloud backups — always organized and safe.',
    previewTarget: 'admin',
  },
];

const PLEDGE_BORDER_CLASSES = [
  'pledge-line-1',
  'pledge-line-2',
  'pledge-line-3',
  'pledge-line-4',
];

function EthicalPledgeCard({
  lines,
  compact = false,
}: {
  lines: string[];
  compact?: boolean;
}) {
  return (
    <div
      className={`ethical-pledge-card rounded-2xl border border-[#E8DEC9] bg-[#FFFBF2] ${
        compact ? 'space-y-1.5 p-3 text-[13.5px]' : 'space-y-2 p-4 text-[15.5px]'
      } leading-snug shadow-sm`}
    >
      {lines.map((text, idx) => {
        const cls = PLEDGE_BORDER_CLASSES[idx % PLEDGE_BORDER_CLASSES.length];
        return (
          <p key={`${cls}-${idx}`} className={`${cls} border-l-[3.5px] pl-2.5 font-bold`}>
            {text}
          </p>
        );
      })}
    </div>
  );
}

export function AuthScreen({
  setupRequired,
  marketName,
  address,
  applicationAgreement,
  onAuthenticated,
}: AuthScreenProps) {
  const agreement = React.useMemo(
    () => normalizeApplicationAgreement(applicationAgreement),
    [applicationAgreement],
  );
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    isInIframe,
    chromeIntentUrl,
    downloadInfo,
    install,
  } = usePWAInstall();
  const [mode, setMode] = useState<AuthMode>('home');
  const [menuOpen, setMenuOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<'admin' | 'tenant' | 'azan'>('admin');
  const [showcaseTab, setShowcaseTab] = useState<Exclude<PhoneScreenMode, 'home'>>('rent');
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [prayerOpen, setPrayerOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cycleTick, setCycleTick] = useState(0);
  const [autoPausedUntil, setAutoPausedUntil] = useState(0);
  const [mobileInStory, setMobileInStory] = useState(false);
  const heroFoldRef = useRef<HTMLElement | null>(null);
  const mobilePhoneStageRef = useRef<HTMLDivElement | null>(null);
  const programmaticScrollUntilRef = useRef(0);
  const scrollAnimRafRef = useRef<number | null>(null);
  const autoInstallHandledRef = React.useRef(false);
  const [role, setRole] = useState<UserRole>('admin');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Admin first-run setup state
  const [ownerName, setOwnerName] = useState('');
  const [newMarketName, setNewMarketName] = useState(marketName || 'ডাক্তার বাজার');
  const [newAddress, setNewAddress] = useState(address || 'মৃধারহাট, মুলাদী, বরিশাল');
  const [setupPhone, setSetupPhone] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [includeSample] = useState(false);

  // Tenant self-registration state (agreement -> form -> submitted)
  const [registerStep, setRegisterStep] = useState<'agreement' | 'form' | 'submitted'>('agreement');
  const [agreeChoice, setAgreeChoice] = useState<'yes' | 'no' | null>(null);
  const [regName, setRegName] = useState('');
  const [regBusiness, setRegBusiness] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [pendingMessage, setPendingMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [googleNotice, setGoogleNotice] = useState<{
    tone: 'info' | 'warn';
    text: string;
    showReapply?: boolean;
  } | null>(null);
  const [connectedGoogleEmail, setConnectedGoogleEmail] = useState<string>(() =>
    auth.currentUser?.emailVerified ? auth.currentUser.email || '' : '',
  );
  const [error, setError] = useState('');

  const { lang, isEn } = useLanguage();
  const [now, setNow] = useState<Date>(() => new Date());
  const [heroLineIdx, setHeroLineIdx] = useState(0);

  React.useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  React.useEffect(() => {
    if (mode !== 'home' || typeof window === 'undefined') return;
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const id = window.setInterval(() => {
      setHeroLineIdx((prev) => (prev + 1) % (SHOWCASE_ITEMS.length + 1));
    }, 4600);
    return () => window.clearInterval(id);
  }, [mode]);

  React.useEffect(() => {
    const cancelScrollAnim = () => {
      if (scrollAnimRafRef.current !== null) {
        window.cancelAnimationFrame(scrollAnimRafRef.current);
        scrollAnimRafRef.current = null;
      }
      programmaticScrollUntilRef.current = 0;
    };
    window.addEventListener('touchstart', cancelScrollAnim, { passive: true });
    window.addEventListener('wheel', cancelScrollAnim, { passive: true });
    return () => {
      cancelScrollAnim();
      window.removeEventListener('touchstart', cancelScrollAnim);
      window.removeEventListener('wheel', cancelScrollAnim);
    };
  }, []);

  // Desktop scroll-synced chapter observer (switches sticky 3D phone screen + active tab live!)
  React.useEffect(() => {
    if (mode !== 'home' || typeof IntersectionObserver === 'undefined') return;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-story-tab]'));
    if (nodes.length === 0) return;

    const desktopObserver = new IntersectionObserver(
      (entries) => {
        if (window.innerWidth < 1024) return;
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length === 0) return;
        const tabId = visible[0].target.getAttribute('data-story-tab') as
          | Exclude<PhoneScreenMode, 'home'>
          | null;
        if (tabId) setShowcaseTab(tabId);
      },
      { rootMargin: '-32% 0px -42% 0px', threshold: [0.2, 0.5, 0.8] },
    );

    nodes.forEach((n) => desktopObserver.observe(n));
    return () => {
      desktopObserver.disconnect();
    };
  }, [mode]);

  // Exact video scroll engine (zero React re-renders during drag!):
  // 1) Hero text & all 5 chapter captions physically scroll UP behind the sticky 3D phone (z-10 behind z-20!)
  // 2) Direct DOM opacity smoothly softens each text as it passes behind the 3D phone bezel
  // 3) Switches 3D phone screen + active bottom pill cleanly when the next chapter rises below the phone
  React.useEffect(() => {
    if (mode !== 'home' || typeof window === 'undefined') return;
    let rafId: number | null = null;
    let lastActiveMobileTab: Exclude<PhoneScreenMode, 'home'> | null = null;

    const measure = () => {
      rafId = null;
      const heroEl = heroFoldRef.current;
      const copyEls = Array.from(
        document.querySelectorAll<HTMLElement>('[data-m-chapter-copy]'),
      );

      if (window.innerWidth >= 1024) {
        if (heroEl) {
          heroEl.style.opacity = '1';
          heroEl.style.pointerEvents = '';
        }
        copyEls.forEach((el) => {
          el.style.opacity = '1';
        });
        setMobileInStory(false);
        return;
      }

      const vh = window.innerHeight;
      const phoneRect = mobilePhoneStageRef.current?.getBoundingClientRect();
      const phoneBottom = phoneRect ? phoneRect.bottom : 396;
      const phoneFadeEnd = Math.max(80, phoneBottom - 185);
      const y = window.scrollY;

      // Hero text physically slides UP behind the sticky 3D phone, softly fading as letters peek out on both sides
      if (heroEl) {
        const heroInner = heroEl.firstElementChild as HTMLElement | null;
        if (heroInner) {
          const hr = heroInner.getBoundingClientRect();
          const heroOpacity = Math.max(
            0,
            Math.min(1, (hr.top - (phoneBottom - 210)) / 240),
          );
          heroInner.style.opacity = heroOpacity.toFixed(3);
          heroEl.style.pointerEvents = heroOpacity < 0.25 ? 'none' : '';
        }
      }

      // Show bottom 5-tab bar & switch phone front-facing once the Hero clears beneath the phone
      const inStory = y > Math.max(210, vh * 0.36);
      setMobileInStory(inStory);

      // Fade each chapter copy smoothly as it passes UP behind the sticky 3D phone!
      let bestTab: Exclude<PhoneScreenMode, 'home'> | null = null;
      let bestDist = Infinity;
      const focalY = phoneBottom + Math.min(92, Math.max(58, (vh - phoneBottom - 76) * 0.48));

      copyEls.forEach((el) => {
        const r = el.getBoundingClientRect();
        // Smooth fade: full 1.0 when below the phone, gently fading 1 -> 0 as it slides behind the phone
        const fadeStart = phoneBottom + 16;
        const opacity = Math.max(
          0,
          Math.min(1, (r.top - phoneFadeEnd) / Math.max(120, fadeStart - phoneFadeEnd)),
        );
        el.style.opacity = opacity.toFixed(3);

        const mid = r.top + r.height * 0.5;
        // Favor the chapter sitting cleanly in the reading band beneath the phone
        if (r.bottom > phoneBottom - 40 && r.top < vh - 20) {
          const dist = Math.abs(mid - focalY);
          if (dist < bestDist) {
            bestDist = dist;
            bestTab = el.getAttribute('data-m-chapter-copy') as Exclude<
              PhoneScreenMode,
              'home'
            >;
          }
        }
      });

      if (
        inStory &&
        bestTab &&
        bestTab !== lastActiveMobileTab &&
        performance.now() >= programmaticScrollUntilRef.current
      ) {
        lastActiveMobileTab = bestTab;
        setShowcaseTab(bestTab);
      }
      if (!inStory) {
        lastActiveMobileTab = null;
      }
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [mode]);

  React.useEffect(() => {
    if (mode !== 'home' || autoInstallHandledRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('install') !== '1') return;
    autoInstallHandledRef.current = true;
    params.delete('install');
    const qs = params.toString();
    const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
    if (!isInstalled) {
      setInstallGuideOpen(true);
    }
  }, [mode, isInstalled]);

  // Auto-cycle the 5 feature tabs on desktop (paused while scrolling through mobile story chapters or modals)
  React.useEffect(() => {
    if (mode !== 'home' || previewOpen || installGuideOpen || prayerOpen || mobileInStory) return;
    if (typeof window === 'undefined') return;
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      if (window.innerWidth < 1024) return;
      if (Date.now() < autoPausedUntil) return;
      setShowcaseTab((prev) => {
        const idx = SHOWCASE_ITEMS.findIndex((item) => item.id === prev);
        const nextIdx = (idx + 1) % SHOWCASE_ITEMS.length;
        return SHOWCASE_ITEMS[nextIdx].id;
      });
      setCycleTick((t) => t + 1);
    }, SHOWCASE_AUTO_CYCLE_MS);

    return () => window.clearInterval(timer);
  }, [mode, previewOpen, installGuideOpen, prayerOpen, autoPausedUntil, mobileInStory]);

  const pauseAutoCycle = React.useCallback((ms = 12000) => {
    setAutoPausedUntil(Date.now() + ms);
    setCycleTick((t) => t + 1);
  }, []);

  const greeting = getGreetingParts(now, lang);

  // Real offline daily prayer times for Muladi, Barishal (updates cleanly every minute)
  const minuteBucket = Math.floor(now.getTime() / 60000);
  const livePrayerSummary = React.useMemo(() => {
    const bdDate = new Date(minuteBucket * 60000 + 6 * 3600 * 1000);
    const nowMinutes = bdDate.getUTCHours() * 60 + bdDate.getUTCMinutes();
    const schedule = computeDailyPrayerTimes({
      year: bdDate.getUTCFullYear(),
      month: bdDate.getUTCMonth() + 1,
      day: bdDate.getUTCDate(),
      lat: DEFAULT_MARKET_COORDS.lat,
      lng: DEFAULT_MARKET_COORDS.lng,
      tzOffsetHours: 6,
      asrSchool: 'hanafi',
      nowMinutes,
    });
    const list = [
      { id: 'fajr' as const, bn: 'ফজর', en: 'Fajr', range: schedule.fajr },
      { id: 'dhuhr' as const, bn: 'যোহর', en: 'Dhuhr', range: schedule.dhuhr },
      { id: 'asr' as const, bn: 'আসর', en: 'Asr', range: schedule.asr },
      { id: 'maghrib' as const, bn: 'মাগরিব', en: 'Maghrib', range: schedule.maghrib },
      { id: 'isha' as const, bn: 'এশা', en: 'Isha', range: schedule.isha },
    ];
    const phoneWaqts: PhonePrayerItem[] = list.map((w) => {
      const timeStr = formatMinutes12h(w.range.startMinutes);
      return {
        id: w.id,
        name: isEn ? w.en : w.bn,
        time: isEn ? timeStr : toBnDigits(timeStr),
        active: schedule.activeFardId === w.id,
      };
    });
    const nextItem =
      list.find((w) => w.range.startMinutes > nowMinutes) ?? list[0];
    const nextTimeStr = formatMinutes12h(nextItem.range.startMinutes);
    return {
      phoneWaqts,
      nextLabel: isEn ? nextItem.en : nextItem.bn,
      nextTime: isEn ? nextTimeStr : toBnDigits(nextTimeStr),
    };
  }, [minuteBucket, isEn]);

  const displayMarket = marketName || 'ডাক্তার বাজার';
  const rawAddress = address || 'মৃধারহাট, মুলাদী, বরিশাল';
  const displayAddress =
    isEn && rawAddress === 'মৃধারহাট, মুলাদী, বরিশাল'
      ? 'Mridharhat, Muladi, Barishal'
      : rawAddress;

  function switchMode(next: AuthMode) {
    setError('');
    setGoogleNotice(null);
    setShowPassword(false);
    if (next === 'register') {
      setRegisterStep('agreement');
      setAgreeChoice(null);
      setPendingMessage('');
      setConnectedGoogleEmail(auth.currentUser?.emailVerified ? auth.currentUser.email || '' : '');
    }
    setMode(next);
  }

  async function handleGoogleLogin() {
    setError('');
    setGoogleNotice(null);
    setGoogleSubmitting(true);
    try {
      const res = await signInWithGoogleForApp(role);
      if (res.kind === 'authenticated') {
        setApiBackendMode('firebase');
        onAuthenticated('firebase', res.user);
        return;
      }
      if (res.kind === 'pending_application') {
        setGoogleNotice({ tone: 'info', text: res.message });
        return;
      }
      if (res.kind === 'rejected_application') {
        setGoogleNotice({ tone: 'warn', text: res.message, showReapply: true });
        return;
      }
      // needs_application: take shopkeeper smoothly to agreement step with Google verified
      setApiBackendMode('firebase');
      setConnectedGoogleEmail(res.email || auth.currentUser?.email || '');
      if (res.displayName && !regName) {
        setRegName(res.displayName);
      }
      setRegisterStep('agreement');
      setAgreeChoice(null);
      setPendingMessage('');
      setMode('register');
      setGoogleNotice({
        tone: 'info',
        text: isEn
          ? `Google verified (${res.email}). Accept the agreement to submit your shopkeeper application.`
          : `Google অ্যাকাউন্ট (${res.email}) যুক্ত হয়েছে। নিচের চুক্তিনামায় সম্মতি দিয়ে আবেদন জমা দিন।`,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not sign in with Google. Please try again.'
            : 'Google দিয়ে লগইন করা যায়নি। আবার চেষ্টা করুন।',
      );
    } finally {
      setGoogleSubmitting(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiFetch<{ token: string; user: SafeUser }>('/api/auth/login', {
        method: 'POST',
        body: { phone, password, role },
      });
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'লগইন সম্পূর্ণ হয়নি। আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiFetch<{ token: string; user: SafeUser }>('/api/auth/setup-admin', {
        method: 'POST',
        body: {
          name: ownerName,
          marketName: newMarketName,
          address: newAddress,
          phone: setupPhone,
          password: setupPassword,
          includeSample,
        },
      });
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'অ্যাডমিন অ্যাকাউন্ট তৈরি করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterTenant(e: React.FormEvent) {
    e.preventDefault();
    if (agreeChoice !== 'yes') {
      setError(
        isEn
          ? 'Please select "Yes" to accept the rules and agreement first.'
          : 'আগে নির্দেশনা ও চুক্তিনামায় "হ্যাঁ" টিক দিয়ে সম্মতি দিন।',
      );
      setRegisterStep('agreement');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const useFirebaseMode = isFirebaseApiMode() || Boolean(connectedGoogleEmail);
      if (useFirebaseMode && !auth.currentUser?.emailVerified) {
        const cred = await signInWithPopup(auth, googleProvider);
        if (!cred.user.emailVerified) {
          throw new Error(
            isEn ? 'Your Google email is not verified.' : 'আপনার Google ইমেইলটি ভেরিফাই করা নেই।',
          );
        }
        setConnectedGoogleEmail(cred.user.email || '');
        setApiBackendMode('firebase');
      }

      const data = await apiFetch<{ pendingApproval?: boolean; message?: string; token?: string; user?: SafeUser }>(
        '/api/auth/register-tenant',
        {
          method: 'POST',
          body: {
            name: regName,
            businessName: regBusiness,
            address: regAddress,
            phone: regPhone,
            password: regPassword,
            agreedToTerms: true,
          },
        },
      );
      if (data.pendingApproval || !data.token || !data.user) {
        setPendingMessage(
          data.message ||
            'আপনার আবেদন ও চুক্তিনামা বাজার কর্তৃপক্ষের কাছে পাঠানো হয়েছে। অ্যাডমিন অনুমোদন করলে ঢুকতে পারবেন।',
        );
        setRegisterStep('submitted');
        setRegPassword('');
        return;
      }
      onAuthenticated(data.token, data.user);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError(
          isEn ? 'Google sign-in was cancelled.' : 'Google লগইন বাতিল করা হয়েছে। আবার চেষ্টা করুন।',
        );
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          isEn
            ? 'This domain is not yet added in Firebase Authorized Domains.'
            : 'এই ডোমেইনটি Firebase Console-এ Authorized Domains তালিকায় যুক্ত নেই।',
        );
      } else {
        setError(err instanceof Error ? err.message : 'আবেদন জমা দেওয়া যায়নি। আবার চেষ্টা করুন।');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownloadClick() {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setInstallGuideOpen(true);
      }
      return;
    }
    setInstallGuideOpen(true);
  }

  async function handleCopyOrigin() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard may be blocked in restricted iframes
    }
  }

  if (mode === 'home') {
    const marketTitle =
      isEn && displayMarket === 'ডাক্তার বাজার' ? 'Daktar Bazar' : displayMarket;

    return (
      <div className="flex min-h-screen w-full flex-col bg-[#FBF6EE] text-[#2B1B1C] dark:bg-[#101013] dark:text-[#F4F4F5]">
        {/* Top Cream Header Bar (matched to screenshot) */}
        <header className="sticky top-0 z-30 border-b border-[#E7DCCB] bg-[#FBF6EE]/95 backdrop-blur-sm dark:border-white/10 dark:bg-[#121216]/95">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="flex shrink-0 items-center gap-2.5 text-left whitespace-nowrap"
              aria-label={marketTitle}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-t-2xl rounded-b-lg border-2 border-[#0A5866] bg-white p-0.5 shadow-xs dark:border-[#5EEAD4] dark:bg-[#18181C]">
                <AppLogo className="h-full w-full rounded-t-xl rounded-b-md" />
              </div>
              <div className="leading-tight">
                <span className="hero-topbar-brand font-display block text-[20px] font-bold tracking-tight whitespace-nowrap sm:text-[22px]">
                  {marketTitle}
                </span>
                <span className="block text-[11px] font-semibold tracking-wide text-[#9E7232] dark:text-[#FDE68A]">
                  Shop Rent
                </span>
              </div>
            </button>

            {/* Desktop Clean Single-Line Nav */}
            <nav className="hidden items-center gap-7 text-sm font-semibold text-[#233940] md:flex dark:text-[#E4E4E7]">
              <button
                type="button"
                onClick={() => {
                  setPreviewTab('admin');
                  setPreviewOpen(true);
                }}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0A6270] dark:hover:text-[#5EEAD4]"
              >
                {isEn ? 'Preview' : 'প্রিভিউ'}
              </button>
              <button
                type="button"
                onClick={() => setPrayerOpen(true)}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0A6270] dark:hover:text-[#5EEAD4]"
              >
                {isEn ? 'Prayer & Azan' : 'নামাজ ও আযান'}
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0A6270] dark:hover:text-[#5EEAD4]"
              >
                {isEn ? 'Apply' : 'নতুন আবেদন'}
              </button>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-[#0A6270] px-4 py-2 text-xs font-bold text-white whitespace-nowrap transition-colors hover:bg-[#074B56]"
              >
                {isEn ? 'Sign In' : 'লগইন করুন'}
              </button>
              <ThemeToggleButton compact />
            </nav>

            {/* Mobile Hamburger Button */}
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={isEn ? 'Open menu' : 'মেনু খুলুন'}
              aria-expanded={menuOpen}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#0A5866] transition-colors hover:bg-[#E7F2F3] md:hidden dark:text-[#5EEAD4] dark:hover:bg-white/10"
            >
              {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>

          {/* Mobile Slide-Down Navigation Menu */}
          {menuOpen ? (
            <div className="border-t border-[#E7DCCB] bg-[#FBF6EE] px-4 pb-4 pt-2 shadow-lg md:hidden dark:border-white/10 dark:bg-[#141418]">
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    switchMode('login');
                  }}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-xl bg-[#0A6270] px-4 py-2.5 text-sm font-bold text-white"
                >
                  <LogIn className="h-4 w-4 shrink-0" />
                  <span>{isEn ? 'Sign In (Admin / Shopkeeper)' : 'লগইন করুন (অ্যাডমিন / দোকানদার)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    switchMode('register');
                  }}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#182F36] hover:bg-[#E7F2F3] dark:text-[#F4F4F5] dark:hover:bg-white/10"
                >
                  <UserPlus className="h-4 w-4 shrink-0 text-[#0A6270] dark:text-[#5EEAD4]" />
                  <span>{isEn ? 'New Shopkeeper Application' : 'নতুন দোকানদার আবেদন'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setPreviewTab('admin');
                    setPreviewOpen(true);
                  }}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#182F36] hover:bg-[#E7F2F3] dark:text-[#F4F4F5] dark:hover:bg-white/10"
                >
                  <Eye className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#6EE7B7]" />
                  <span>{isEn ? 'View App Preview' : 'অ্যাপ প্রিভিউ দেখুন'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setPrayerOpen(true);
                  }}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#182F36] hover:bg-[#E7F2F3] dark:text-[#F4F4F5] dark:hover:bg-white/10"
                >
                  <Bell className="h-4 w-4 shrink-0 text-[#B45309] dark:text-[#FDE68A]" />
                  <span>{isEn ? 'Prayer Times & Azan' : 'নামাজের সময় ও আযান'}</span>
                </button>
                <div className="mt-1 flex items-center justify-between border-t border-[#E7DCCB] pt-2.5 px-2 dark:border-white/10">
                  <span className="text-xs font-semibold text-[#556D75] dark:text-[#A1A1AA]">
                    {isEn ? 'Theme & Language' : 'থিম ও ভাষা'}
                  </span>
                  <ThemeToggleButton compact />
                </div>
              </div>
            </div>
          ) : null}
        </header>

        {/* Full-Page Peacock Teal-Sapphire Showcase (Desktop Sticky 3D Phone + Left Scroll Chapters) */}
        {(() => {
          const activeItem =
            SHOWCASE_ITEMS.find((item) => item.id === showcaseTab) || SHOWCASE_ITEMS[0];

          const liveSwitcherBlock = (
            <>
              {/* Live Auto-Cycling 5-Tab Switcher Bar */}
              <div
                role="tablist"
                aria-label={isEn ? 'App features' : 'অ্যাপের সুবিধাসমূহ'}
                className="relative z-10 flex w-full items-center justify-between gap-1.5"
              >
                {SHOWCASE_ITEMS.map((tab) => {
                  const selected = tab.id === activeItem.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={selected}
                      onClick={() => {
                        setShowcaseTab(tab.id);
                        pauseAutoCycle(12000);
                        if (window.innerWidth >= 1024) {
                          document
                            .getElementById(`chapter-${tab.id}`)
                            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }
                      }}
                      className={`relative flex min-h-[42px] flex-1 items-center justify-center overflow-hidden rounded-xl px-2 py-2 text-[13px] font-bold whitespace-nowrap transition-all sm:text-[14px] ${
                        selected
                          ? 'hero-story-tab-active bg-white text-[#064857] shadow-lg'
                          : 'bg-[#042A36]/65 text-white/90 backdrop-blur-xs hover:bg-[#042A36]/85'
                      }`}
                    >
                      <span>{isEn ? tab.labelEn : tab.label}</span>
                      {selected ? (
                        <span
                          key={`prog-${activeItem.id}-${cycleTick}`}
                          aria-hidden="true"
                          className="hero-tab-progress absolute bottom-0 left-0 h-[3px] w-full bg-gradient-to-r from-[#0A6270] to-[#14B8A6]"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {/* Live Active Feature Mini-Card + Real Clock & Next Prayer Strip */}
              <div className="relative z-10 mt-2.5 w-full space-y-2">
                <div
                  key={activeItem.id}
                  className="hero-card-swap flex items-center justify-between gap-3 rounded-2xl border border-white/18 bg-[#042B37]/72 px-3.5 py-2.5 text-left shadow-[0_10px_28px_-14px_rgba(0,0,0,0.55)] backdrop-blur-md"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/14 text-[#99F6E4]">
                      {activeItem.id === 'rent' ? (
                        <Wallet className="h-4 w-4" />
                      ) : activeItem.id === 'receipt' ? (
                        <Receipt className="h-4 w-4" />
                      ) : activeItem.id === 'shops' ? (
                        <Store className="h-4 w-4" />
                      ) : activeItem.id === 'azan' ? (
                        <Bell className="h-4 w-4 text-[#FDE68A]" />
                      ) : (
                        <BarChart3 className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-[13.5px] font-bold text-white">
                        {isEn ? activeItem.titleEn : activeItem.title}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-[11.5px] font-medium text-[#CCFBF1]/90">
                        {isEn ? activeItem.subEn : activeItem.sub}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      pauseAutoCycle(20000);
                      setPreviewTab(activeItem.previewTarget);
                      setPreviewOpen(true);
                    }}
                    aria-label={isEn ? 'Open feature preview' : 'ফিচার প্রিভিউ দেখুন'}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white transition-colors hover:bg-white/28"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Real Live Clock + Next Prayer + Barishal Location Row */}
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 px-1 text-[11.5px] font-semibold text-[#CCFBF1]">
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#34D399] opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
                    </span>
                    <span className="font-mono text-white">{greeting.timeLabel}</span>
                  </span>
                  <span aria-hidden="true" className="opacity-45">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => setPrayerOpen(true)}
                    className="inline-flex items-center gap-1 text-[#FDE68A] transition-colors hover:text-white"
                  >
                    <Bell className="h-3 w-3 shrink-0" />
                    <span className="tabular-nums">
                      {isEn
                        ? `Next: ${livePrayerSummary.nextLabel} ${livePrayerSummary.nextTime}`
                        : `পরবর্তী: ${livePrayerSummary.nextLabel} ${livePrayerSummary.nextTime}`}
                    </span>
                  </button>
                  <span aria-hidden="true" className="hidden opacity-45 sm:inline">
                    ·
                  </span>
                  <span className="hidden items-center gap-1 text-white/85 sm:inline-flex">
                    <MapPin className="h-3 w-3 shrink-0 text-[#99F6E4]" />
                    <span>{isEn ? 'Muladi, Barishal' : 'মুলাদী, বরিশাল'}</span>
                  </span>
                </div>
              </div>
            </>
          );

          const heroDownloadButton = (fullMobile = false) =>
            isInstalled ? (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`hero-download-btn hero-download-live inline-flex items-center justify-center gap-2.5 rounded-2xl px-5 font-bold whitespace-nowrap transition-transform hover:scale-[1.01] active:scale-[0.98] ${
                  fullMobile
                    ? 'min-h-[52px] w-full max-w-[300px] py-3 text-[16px]'
                    : 'min-h-[56px] w-full max-w-[300px] py-3 text-[16.5px] sm:max-w-none'
                }`}
              >
                <LogIn className="hero-download-icon-bob h-5 w-5 shrink-0" />
                <span>{isEn ? 'Open App / Sign In' : 'লগইন করুন'}</span>
              </button>
            ) : downloadInfo.hasApk ? (
              <a
                href={downloadInfo.downloadUrl}
                download={downloadInfo.filename || 'shop-rent.apk'}
                className={`hero-download-btn hero-download-live inline-flex items-center justify-center gap-2.5 rounded-2xl px-5 font-bold whitespace-nowrap transition-transform hover:scale-[1.01] active:scale-[0.98] ${
                  fullMobile
                    ? 'min-h-[52px] w-full max-w-[300px] py-3 text-[16px]'
                    : 'min-h-[56px] w-full max-w-[300px] py-3 text-[16.5px] sm:max-w-none'
                }`}
              >
                <Download className="hero-download-icon-bob h-5 w-5 shrink-0" />
                <span>{isEn ? 'Download APK' : 'অ্যাপ ডাউনলোড করুন'}</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => void handleDownloadClick()}
                className={`hero-download-btn hero-download-live inline-flex items-center justify-center gap-2.5 rounded-2xl px-5 font-bold whitespace-nowrap transition-transform hover:scale-[1.01] active:scale-[0.98] ${
                  fullMobile
                    ? 'min-h-[52px] w-full max-w-[300px] py-3 text-[16px]'
                    : 'min-h-[56px] w-full max-w-[300px] py-3 text-[16.5px] sm:max-w-none'
                }`}
              >
                <Download className="hero-download-icon-bob h-5 w-5 shrink-0" />
                <span>
                  {isInstallable
                    ? isEn
                      ? 'Install App Now'
                      : 'অ্যাপ ইনস্টল করুন'
                    : isEn
                      ? 'Download App'
                      : 'অ্যাপ ডাউনলোড করুন'}
                </span>
              </button>
            );

          const liveMapRadarLayers = (mobileMode: boolean) => (
            <>
              {/* Rotating Faint Radar Sweep Cone */}
              <div
                aria-hidden="true"
                className={`hero-radar-sweep pointer-events-none absolute left-1/2 rounded-full opacity-75 ${
                  mobileMode
                    ? 'top-[185px] h-[390px] w-[390px] sm:top-[248px] sm:h-[540px] sm:w-[540px]'
                    : 'top-[41%] h-[640px] w-[640px]'
                }`}
                style={{
                  maskImage:
                    'radial-gradient(closest-side, rgba(0,0,0,0.92) 45%, rgba(0,0,0,0) 100%)',
                  WebkitMaskImage:
                    'radial-gradient(closest-side, rgba(0,0,0,0.92) 45%, rgba(0,0,0,0) 100%)',
                }}
              />

              {/* Expanding Live Sonar Pulse Rings */}
              <div
                aria-hidden="true"
                className={`hero-radar-pulse pointer-events-none absolute left-1/2 rounded-full border border-[#5EEAD4]/50 ${
                  mobileMode
                    ? 'top-[185px] h-[350px] w-[350px] sm:top-[248px] sm:h-[500px] sm:w-[500px]'
                    : 'top-[41%] h-[590px] w-[590px]'
                }`}
              />
              <div
                aria-hidden="true"
                className={`hero-radar-pulse hero-radar-pulse-delay pointer-events-none absolute left-1/2 rounded-full border border-[#99F6E4]/40 ${
                  mobileMode
                    ? 'top-[185px] h-[350px] w-[350px] sm:top-[248px] sm:h-[500px] sm:w-[500px]'
                    : 'top-[41%] h-[590px] w-[590px]'
                }`}
              />

              {/* Crisp Static Concentric Radar Grid */}
              <svg
                aria-hidden="true"
                viewBox="0 0 600 600"
                className={`pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-25 select-none ${
                  mobileMode
                    ? 'top-[185px] h-[440px] w-[440px] sm:top-[248px] sm:h-[580px] sm:w-[580px]'
                    : 'top-[41%] h-[680px] w-[680px]'
                }`}
              >
                <circle cx="300" cy="300" r="115" fill="none" stroke="#FFFFFF" strokeWidth="1" />
                <circle cx="300" cy="300" r="175" fill="none" stroke="#FFFFFF" strokeWidth="1" />
                <circle cx="300" cy="300" r="235" fill="none" stroke="#FFFFFF" strokeWidth="1" />
                <circle cx="300" cy="300" r="295" fill="none" stroke="#FFFFFF" strokeWidth="0.9" />
              </svg>

              {/* Glowing Live Bangladesh Map + Pulsing Muladi/Barishal Beacon & Connected Arcs */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute left-1/2 aspect-[672/900] -translate-x-1/2 -translate-y-1/2 select-none ${
                  mobileMode
                    ? 'top-[190px] h-[410px] sm:top-[250px] sm:h-[530px]'
                    : 'top-[41%] h-[600px]'
                }`}
              >
                <img
                  src="/bangladesh-map.png"
                  alt=""
                  className="hero-map-glow h-full w-full object-contain opacity-[0.46]"
                />
                <svg
                  viewBox="0 0 672 900"
                  className="absolute inset-0 h-full w-full overflow-visible"
                >
                  {BD_MAP_NODES.map((node) => {
                    const mx = (node.x + BD_MAP_HUB.x) / 2;
                    const my = (node.y + BD_MAP_HUB.y) / 2 - 22;
                    return (
                      <g key={node.id}>
                        <path
                          d={`M ${node.x} ${node.y} Q ${mx} ${my} ${BD_MAP_HUB.x} ${BD_MAP_HUB.y}`}
                          fill="none"
                          stroke="#5EEAD4"
                          strokeOpacity="0.58"
                          strokeWidth="2.4"
                          className="hero-map-arc"
                        />
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r="13"
                          fill="none"
                          stroke="#5EEAD4"
                          strokeOpacity="0.55"
                          strokeWidth="1.8"
                          className="hero-pin-ripple"
                          style={{ animationDelay: node.delay }}
                        />
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r="7"
                          fill="#CCFBF1"
                          fillOpacity="0.92"
                          className="hero-node-dot"
                          style={{ animationDelay: node.delay }}
                        />
                      </g>
                    );
                  })}
                  {/* Active Muladi / Barishal Pulsing Market Beacon */}
                  <circle
                    cx={BD_MAP_HUB.x}
                    cy={BD_MAP_HUB.y}
                    r="16"
                    fill="none"
                    stroke="#FDE68A"
                    strokeWidth="2.5"
                    className="hero-pin-ripple"
                  />
                  <circle
                    cx={BD_MAP_HUB.x}
                    cy={BD_MAP_HUB.y}
                    r="16"
                    fill="none"
                    stroke="#5EEAD4"
                    strokeWidth="2"
                    className="hero-pin-ripple hero-pin-ripple-delay"
                  />
                  <circle cx={BD_MAP_HUB.x} cy={BD_MAP_HUB.y} r="8" fill="#FDE68A" />
                  <circle cx={BD_MAP_HUB.x} cy={BD_MAP_HUB.y} r="3.5" fill="#064857" />
                </svg>
              </div>
            </>
          );

          const mobilePhoneMode: PhoneScreenMode = mobileInStory ? activeItem.id : 'home';

          return (
            <main className="hero-showcase-bg relative flex-1 overflow-x-clip text-white">
              {/* =====================================================================
                  MOBILE & TABLET (< lg): Exact Video Sticky-Phone Scroll Storytelling
                  Hero fades behind sticky phone → 5 chapters scroll underneath one by one
                  with sticky bottom 5-tab bar → releases cleanly into Cream Cards!
                 ===================================================================== */}
              <div className="relative lg:hidden">
                {/* LAYER 1 (z-0): STICKY MAP + RADAR RINGS — stays behind ALL scrolling text & phone! */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none sticky top-16 z-0 flex h-[calc(100svh-4rem)] w-full justify-center overflow-x-clip"
                >
                  <div className="relative h-full w-full max-w-[460px]">
                    {liveMapRadarLayers(true)}
                  </div>
                </div>

                {/* LAYER 3 (z-20): STICKY OPAQUE 3D PHONE + FLOATING "প্রিভিউ দেখুন" PILL — texts literally slide BEHIND this phone! */}
                <div className="pointer-events-none sticky top-16 z-20 -mt-[calc(100svh-4rem)] flex h-[calc(100svh-4rem)] w-full flex-col items-center justify-start pt-3 sm:pt-5">
                  <div
                    ref={mobilePhoneStageRef}
                    className="pointer-events-auto relative flex w-full max-w-[360px] items-center justify-center sm:max-w-[390px]"
                  >
                    <InteractivePhone3D
                      marketTitle={marketTitle}
                      salam={greeting.salam}
                      timeLabel={greeting.timeLabel}
                      dateLabel={greeting.dateLabel}
                      isEn={isEn}
                      screenMode={mobilePhoneMode}
                      liveWaqts={livePrayerSummary.phoneWaqts}
                      faceFront={mobileInStory}
                      onInteract={() => pauseAutoCycle(15000)}
                    />

                    {/* Floating White "প্রিভিউ দেখুন" Pill pinned cleanly on the right edge without covering receipt numbers */}
                    <button
                      type="button"
                      onClick={() => {
                        pauseAutoCycle(20000);
                        setPreviewTab(mobileInStory ? activeItem.previewTarget : 'admin');
                        setPreviewOpen(true);
                      }}
                      className="hero-preview-float pointer-events-auto absolute right-1 top-[42%] z-30 inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-[11.5px] font-bold text-[#064857] whitespace-nowrap transition-transform hover:scale-[1.03] active:scale-[0.98] sm:-right-2 sm:min-h-[44px] sm:gap-2 sm:rounded-2xl sm:px-4 sm:py-2.5 sm:text-sm"
                    >
                      <Eye className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                      <span>{isEn ? 'View Preview' : 'প্রিভিউ দেখুন'}</span>
                    </button>
                  </div>
                </div>

                {/* LAYER 2 (z-10): REAL SCROLLING HERO + 5 CHAPTERS — physically pass IN FRONT of radar (z-0) and BEHIND 3D phone (z-20)! */}
                <div className="relative z-10 -mt-[calc(100svh-4rem)]">
                  {/* HERO FIRST FOLD (glides up & peeks behind both sides of the sticky 3D phone!) */}
                  <section
                    ref={heroFoldRef}
                    className="relative flex min-h-[calc(100svh-4rem)] flex-col items-center justify-end px-4 pb-6 pt-[336px] text-center sm:px-6 sm:pb-10 sm:pt-[480px]"
                  >
                    <div
                      className="flex w-full max-w-[420px] flex-col items-center"
                      style={{ willChange: 'opacity' }}
                    >
                      <div className="hero-underphone-stage flex flex-col items-center">
                        <h1
                          className="hero-live-headline font-display text-[26px] font-bold leading-[1.2] tracking-tight sm:text-[36px]"
                          style={{ textWrap: 'balance' }}
                        >
                          {isEn
                            ? 'Your shop rent ledger in one simple app'
                            : 'আপনার দোকান ভাড়া ও হিসাব এখন এক অ্যাপে'}
                        </h1>

                        <div className="mt-1.5 flex min-h-[44px] items-center justify-center overflow-hidden sm:mt-3 sm:min-h-[54px]">
                          <p
                            key={heroLineIdx}
                            className="hero-live-subtitle hero-cycle-line max-w-[34ch] text-[14px] font-medium leading-snug sm:max-w-[38ch] sm:text-[17px]"
                          >
                            {heroLineIdx === 0
                              ? isEn
                                ? 'Monthly rent, dues, payment approvals, receipts, and prayer times — all in one place.'
                                : 'মাসিক ভাড়া, বকেয়া, পেমেন্ট অনুমোদন, রসিদ ও নামাজের সময় — সবকিছু সহজেই।'
                              : isEn
                                ? SHOWCASE_ITEMS[heroLineIdx - 1].subEn
                                : SHOWCASE_ITEMS[heroLineIdx - 1].sub}
                          </p>
                        </div>
                      </div>

                      {/* Centered Full-Size Live Glowing Download Button */}
                      <div className="mt-4 flex w-full justify-center sm:mt-5">
                        {heroDownloadButton(true)}
                      </div>

                      {/* Subtle Free & Location Meta Line */}
                      <div className="mt-2.5 flex w-full flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[12px] font-medium text-white/85 sm:text-[13px]">
                        <span>
                          {isEn
                            ? 'Free · Android & iPhone'
                            : 'বিনামূল্যে, অ্যান্ড্রয়েড ও আইফোনের জন্য'}
                        </span>
                        <span aria-hidden="true" className="opacity-60">
                          ·
                        </span>
                        <span>{displayAddress}</span>
                      </div>

                      {/* Rounded Cream "প্লে স্টোরে নেই কেন?" Teaser Card */}
                      <button
                        type="button"
                        onClick={() => {
                          document
                            .getElementById('why-not-playstore')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="hero-security-card mt-2.5 inline-flex min-h-[56px] w-full max-w-[340px] items-center justify-between gap-2.5 rounded-2xl px-4 py-2.5 text-left transition-transform hover:scale-[1.01] active:scale-[0.98] sm:mt-3.5 sm:max-w-[380px]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <ShieldCheck className="h-5 w-5 shrink-0 text-[#0A6270]" />
                          <div className="min-w-0 leading-tight">
                            <span className="block truncate text-[14px] font-bold text-[#064857]">
                              {isEn ? 'Why not on Play Store?' : 'প্লে স্টোরে নেই কেন?'}
                            </span>
                            <span className="block truncate text-[11.5px] font-medium text-[#3C535A]">
                              {isEn
                                ? 'Reason & data safety info'
                                : 'কারণ ও তথ্যের নিরাপত্তা জেনে নিন'}
                            </span>
                          </div>
                        </div>
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#3C535A]" />
                      </button>
                    </div>
                  </section>

                  {/* Calm breathing gap between Hero clearing behind phone & Chapter 1 rising up */}
                  <div aria-hidden="true" className="h-[10svh]" />

                  {/* 5 REAL SCROLLING CHAPTERS — each title rises below the phone, then slowly slides UP behind the 3D phone! */}
                  <div className="relative pb-6">
                    {SHOWCASE_ITEMS.map((item) => (
                      <section
                        key={item.id}
                        id={`m-chapter-${item.id}`}
                        className="flex min-h-[78svh] flex-col items-center justify-end px-5 pb-[96px] text-center sm:min-h-[82svh] sm:pb-[118px]"
                      >
                        <div
                          data-m-chapter-copy={item.id}
                          className="flex w-full max-w-[360px] flex-col items-center"
                          style={{ willChange: 'opacity' }}
                        >
                          <h2
                            className="font-display text-[25px] font-bold leading-[1.2] tracking-tight text-white sm:text-[32px]"
                            style={{ textWrap: 'balance' }}
                          >
                            {isEn ? item.titleEn : item.title}
                          </h2>
                          <p className="mt-1.5 text-[14px] font-medium leading-relaxed text-white/92 sm:mt-2 sm:text-[16.5px]">
                            {isEn ? item.subEn : item.sub}
                          </p>
                        </div>
                      </section>
                    ))}
                  </div>
                </div>

                {/* LAYER 4 (z-30): STICKY BOTTOM 5-TAB PILL BAR (matches 00:07–00:34 of the reference video!) */}
                <div
                  className={`sticky bottom-4 z-30 mx-auto w-full max-w-[400px] px-4 pb-2 transition-all duration-500 ${
                    mobileInStory
                      ? 'translate-y-0 opacity-100'
                      : 'pointer-events-none translate-y-3 opacity-0'
                  }`}
                >
                  <div
                    role="tablist"
                    aria-label={isEn ? 'App features' : 'অ্যাপের সুবিধাসমূহ'}
                    className="flex w-full items-center justify-between gap-1.5"
                  >
                    {SHOWCASE_ITEMS.map((tab) => {
                      const selected = tab.id === activeItem.id;
                      return (
                        <button
                          key={tab.id}
                          role="tab"
                          type="button"
                          aria-selected={selected}
                          onClick={() => {
                            setShowcaseTab(tab.id);
                            pauseAutoCycle(15000);
                            const section = document.getElementById(`m-chapter-${tab.id}`);
                            const copy = section?.querySelector<HTMLElement>(
                              '[data-m-chapter-copy]',
                            );
                            if (!copy || typeof window === 'undefined') return;
                            if (scrollAnimRafRef.current !== null) {
                              window.cancelAnimationFrame(scrollAnimRafRef.current);
                            }
                            const r = copy.getBoundingClientRect();
                            // Land the chapter headline + subtitle cleanly right below the 3D phone & above the 5-tab bar
                            const phoneRect = mobilePhoneStageRef.current?.getBoundingClientRect();
                            const phoneBottom = phoneRect ? phoneRect.bottom : 396;
                            const bandBottom = window.innerHeight - 92;
                            const desiredTop =
                              phoneBottom + Math.max(16, (bandBottom - phoneBottom - r.height) * 0.45);
                            const targetY = Math.max(0, window.scrollY + r.top - desiredTop);
                            const startY = window.scrollY;
                            const delta = targetY - startY;
                            const duration = 900;
                            programmaticScrollUntilRef.current = performance.now() + duration + 180;
                            if (Math.abs(delta) < 4) return;
                            const startTime = performance.now();
                            const step = (now: number) => {
                              const p = Math.min(1, (now - startTime) / duration);
                              const ease =
                                p < 0.5
                                  ? 4 * p * p * p
                                  : 1 - Math.pow(-2 * p + 2, 3) / 2;
                              window.scrollTo(0, startY + delta * ease);
                              if (p < 1) {
                                scrollAnimRafRef.current = window.requestAnimationFrame(step);
                              } else {
                                scrollAnimRafRef.current = null;
                              }
                            };
                            scrollAnimRafRef.current = window.requestAnimationFrame(step);
                          }}
                          className={`flex min-h-[42px] flex-1 items-center justify-center rounded-xl px-2 py-2 text-[13px] font-bold whitespace-nowrap shadow-[0_8px_20px_-8px_rgba(2,24,32,0.55)] transition-colors duration-300 ${
                            selected
                              ? 'hero-story-tab-active bg-white text-[#064857]'
                              : 'bg-[#042A36]/86 text-white/95 hover:bg-[#042A36]'
                          }`}
                        >
                          {isEn ? tab.labelEn : tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* =====================================================================
                  DESKTOP (>= lg): Balanced 2-Column Sticky 3D Phone + Left Chapters
                 ===================================================================== */}
              <div className="hidden px-6 pb-16 pt-6 lg:block">
                <div className="mx-auto grid w-full max-w-6xl items-start gap-10 lg:grid-cols-12">
                  {/* RIGHT STICKY 3D PHONE + LIVE MAP + 5-TAB BAR + LIVE CLOCK */}
                  <div className="relative order-2 flex flex-col items-center lg:sticky lg:top-20 lg:col-span-6 lg:min-h-[calc(100vh-6rem)] lg:justify-center">
                    {liveMapRadarLayers(false)}

                    <div className="relative z-10 flex w-full max-w-[430px] items-center justify-center">
                      <InteractivePhone3D
                        marketTitle={marketTitle}
                        salam={greeting.salam}
                        timeLabel={greeting.timeLabel}
                        dateLabel={greeting.dateLabel}
                        isEn={isEn}
                        screenMode={activeItem.id}
                        liveWaqts={livePrayerSummary.phoneWaqts}
                        onInteract={() => pauseAutoCycle(15000)}
                      />

                      <button
                        type="button"
                        onClick={() => {
                          pauseAutoCycle(20000);
                          setPreviewTab(activeItem.previewTarget);
                          setPreviewOpen(true);
                        }}
                        className="hero-preview-float absolute -right-6 top-[42%] z-30 inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-bold text-[#064857] whitespace-nowrap transition-transform hover:scale-[1.03] active:scale-[0.98]"
                      >
                        <Eye className="h-4 w-4 shrink-0" />
                        <span>{isEn ? 'View Preview' : 'প্রিভিউ দেখুন'}</span>
                      </button>
                    </div>

                    <div className="mt-4 w-full max-w-[420px]">{liveSwitcherBlock}</div>
                  </div>

                  {/* LEFT HERO + 5 SCROLL-SYNCED CHAPTERS */}
                  <div className="relative z-10 order-1 flex flex-col items-start text-left lg:col-span-6">
                    <div className="flex w-full max-w-[540px] flex-col items-start justify-center lg:min-h-[calc(100vh-8rem)]">
                      <div className="hero-underphone-stage flex flex-col items-start">
                        <h1
                          className="hero-live-headline font-display text-[48px] font-bold leading-[1.18] tracking-tight"
                          style={{ textWrap: 'balance' }}
                        >
                          {isEn
                            ? 'Your shop rent ledger in one simple app'
                            : 'আপনার দোকান ভাড়া ও হিসাব এখন এক অ্যাপে'}
                        </h1>

                        <div className="mt-3.5 flex min-h-[58px] items-center overflow-hidden">
                          <p
                            key={`d-${heroLineIdx}`}
                            className="hero-live-subtitle hero-cycle-line max-w-[36ch] text-[18px] font-medium leading-relaxed"
                          >
                            {heroLineIdx === 0
                              ? isEn
                                ? 'Monthly rent, dues, payment approvals, receipts, and prayer times — all in one place.'
                                : 'মাসিক ভাড়া, বকেয়া, পেমেন্ট অনুমোদন, রসিদ ও নামাজের সময় — সবকিছু সহজেই।'
                              : isEn
                                ? SHOWCASE_ITEMS[heroLineIdx - 1].subEn
                                : SHOWCASE_ITEMS[heroLineIdx - 1].sub}
                          </p>
                        </div>
                      </div>

                      <div className="mt-6 flex w-full flex-row flex-wrap items-stretch gap-3">
                        <div className="flex flex-1">{heroDownloadButton(false)}</div>

                        <button
                          type="button"
                          onClick={() => {
                            document
                              .getElementById('why-not-playstore')
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="hero-security-card inline-flex min-h-[56px] flex-1 items-center justify-between gap-2.5 rounded-2xl px-4 py-2.5 text-left transition-transform hover:scale-[1.01] active:scale-[0.98]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <ShieldCheck className="h-5 w-5 shrink-0 text-[#0A6270]" />
                            <div className="min-w-0 leading-tight">
                              <span className="block truncate text-[14px] font-bold text-[#064857]">
                                {isEn ? 'Why not on Play Store?' : 'প্লে স্টোরে নেই কেন?'}
                              </span>
                              <span className="block truncate text-[11.5px] font-medium text-[#3C535A]">
                                {isEn
                                  ? 'Reason & data safety info'
                                  : 'কারণ ও তথ্যের নিরাপত্তা জেনে নিন'}
                              </span>
                            </div>
                          </div>
                          <ChevronDown className="h-4 w-4 shrink-0 text-[#3C535A]" />
                        </button>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2.5 text-sm font-semibold text-white/95">
                        <button
                          type="button"
                          onClick={() => switchMode('login')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/35 bg-white/12 px-4 py-1.5 whitespace-nowrap backdrop-blur-xs transition-colors hover:bg-white/22"
                        >
                          <LogIn className="h-4 w-4 shrink-0" />
                          <span>{isEn ? 'Sign In' : 'লগইন করুন'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => switchMode('register')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/35 bg-white/12 px-4 py-1.5 whitespace-nowrap backdrop-blur-xs transition-colors hover:bg-white/22"
                        >
                          <UserPlus className="h-4 w-4 shrink-0" />
                          <span>{isEn ? 'New Account' : 'নতুন অ্যাকাউন্ট'}</span>
                        </button>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-medium text-white/85">
                        <span>
                          {isEn
                            ? 'Free · Android & iPhone'
                            : 'বিনামূল্যে, অ্যান্ড্রয়েড ও আইফোনের জন্য'}
                        </span>
                        <span aria-hidden="true" className="opacity-60">
                          ·
                        </span>
                        <span>{displayAddress}</span>
                      </div>
                    </div>

                    <div className="flex w-full max-w-[500px] flex-col">
                      {SHOWCASE_ITEMS.map((item) => {
                        const isActive = item.id === activeItem.id;
                        return (
                          <button
                            key={item.id}
                            id={`chapter-${item.id}`}
                            type="button"
                            data-story-tab={item.id}
                            onClick={() => setShowcaseTab(item.id)}
                            className={`group flex min-h-[52vh] w-full flex-col justify-center py-10 text-left transition-opacity duration-300 ${
                              isActive ? 'opacity-100' : 'opacity-35 hover:opacity-75'
                            }`}
                          >
                            <h2 className="font-display text-[40px] font-bold leading-tight tracking-tight text-white">
                              {isEn ? item.titleEn : item.title}
                            </h2>
                            <p className="mt-3 max-w-[34ch] text-[18px] font-medium leading-relaxed text-white/90">
                              {isEn ? item.subEn : item.sub}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </main>
          );
        })()}

        {/* BOTTOM SECTION: Subtle Mobile Live Clock/Prayer Strip + Two Rounded Warm Cream Cards */}
        <section className="hero-showcase-bg relative space-y-6 px-4 pb-12 pt-4 sm:space-y-8 sm:px-6 sm:pb-16 sm:pt-12 lg:border-t lg:border-white/10">
          {/* Mobile-only compact Live Clock & Real Next Prayer Pill right above Card 1 */}
          <div className="mx-auto flex w-full max-w-5xl items-center justify-center lg:hidden">
            <div className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl border border-white/16 bg-[#042B37]/65 px-4 py-2 text-[12px] font-semibold text-[#CCFBF1] backdrop-blur-md">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#34D399] opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
                </span>
                <span className="font-mono text-white">{greeting.timeLabel}</span>
              </span>
              <span aria-hidden="true" className="opacity-45">
                ·
              </span>
              <button
                type="button"
                onClick={() => setPrayerOpen(true)}
                className="inline-flex items-center gap-1 text-[#FDE68A] transition-colors hover:text-white"
              >
                <Bell className="h-3 w-3 shrink-0" />
                <span className="tabular-nums">
                  {isEn
                    ? `Next: ${livePrayerSummary.nextLabel} ${livePrayerSummary.nextTime}`
                    : `পরবর্তী: ${livePrayerSummary.nextLabel} ${livePrayerSummary.nextTime}`}
                </span>
              </button>
            </div>
          </div>

          {/* Card 1: Play Store FAQ + Data Security (2-column on desktop) */}
          <div
            id="why-not-playstore"
            className="mx-auto grid w-full max-w-5xl scroll-mt-20 gap-8 rounded-[28px] bg-[#FAF4E8] p-7 text-[#263236] shadow-[0_24px_60px_-20px_rgba(2,24,32,0.55)] sm:p-10 md:grid-cols-12 md:gap-12"
          >
            <div className="md:col-span-5">
              <h2 className="font-display text-[28px] font-bold leading-tight text-[#074957] sm:text-[32px]">
                {isEn ? 'Why not on Play Store?' : 'প্লে স্টোরে নেই কেন?'}
              </h2>

              <p className="mt-4 text-[15.5px] leading-[1.7] text-[#2F3E42] sm:text-[16px]">
                {isEn
                  ? 'Publishing this kind of app on Google Play requires an organization account. Because we built this specifically for our market, we provide it directly from this page as a fast, lightweight web app (PWA). When arranged, we will publish it on the Play Store too, InshaAllah.'
                  : 'এ ধরনের অ্যাপের জন্য গুগলের অর্গানাইজেশন অ্যাকাউন্ট লাগে। আমাদের নিজস্ব মার্কেটের জন্য এটি হালকা ও দ্রুতগতির ওয়েব অ্যাপ (PWA) হিসেবে আপাতত সরাসরি এই পাতা থেকেই দিচ্ছি। ব্যবস্থা হলে প্লে স্টোরেও দেব, ইনশাআল্লাহ।'}
              </p>

              <p className="mt-4 text-[15.5px] font-bold leading-relaxed text-[#0A6270] sm:text-[16px]">
                {isEn
                  ? 'Download or install this app only from this page, nowhere else.'
                  : 'শুধু এই পাতা থেকেই অ্যাপটি নামাবেন, অন্য কোথাও থেকে নয়।'}
              </p>
            </div>

            <div className="md:col-span-7">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-[#0F766E]" />
                <h3 className="font-display text-[21px] font-bold leading-snug text-[#0F766E] sm:text-[23px]">
                  {isEn ? 'Your information is safe with us' : 'আপনার তথ্য আমাদের কাছে আমানত'}
                </h3>
              </div>

              <ul className="mt-4 space-y-3 text-[15px] leading-[1.6] text-[#2B3B40] sm:text-[15.5px]">
                {(isEn
                  ? [
                      'Your data is never sold or shared with advertisers or sponsors.',
                      'Nobody else can browse your personal details. Only the market admin and the respective shopkeeper see their rent records.',
                      'Phone numbers, rent ledgers, and payment requests are stored securely on encrypted Firebase servers.',
                      'Prayer times and Madinah Azan work offline with zero extra tracking.',
                      'You can update or request deletion of your account and data at any time through the market admin.',
                    ]
                  : [
                      'তথ্য বিক্রি করা হয় না, স্পন্সরকেও দেওয়া হয় না।',
                      'তালিকায় কেউ আপনার ব্যক্তিগত তথ্য দেখেন না। কেবল বাজার অ্যাডমিন ও সংশ্লিষ্ট দোকানদার নিজের হিসাব দেখেন।',
                      'ফোন নম্বর, ভাড়া ও পেমেন্টের হিসাব সার্ভারে নিরাপদভাবে (Firebase এনক্রিপ্টেড) সংরক্ষিত থাকে।',
                      'নামাজের সময় ও মদিনার আযান অফলাইনেও চলে — কোনো বাড়তি ট্র্যাকিং নেই।',
                      'চাইলে অ্যাডমিনের মাধ্যমে নিজের অ্যাকাউন্ট ও তথ্য আপডেট বা মুছে ফেলতে পারবেন।',
                    ]
                ).map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <Check className="mt-1 h-4 w-4 shrink-0 text-[#0F766E]" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Card 2: "আজই ফোনে রাখুন" 3-Step Chrome Download / Install Card (exact match to full-page screenshot) */}
          <div
            id="install-on-phone"
            className="mx-auto grid w-full max-w-5xl scroll-mt-20 items-center gap-8 rounded-[28px] bg-[#FAF4E8] p-7 text-[#263236] shadow-[0_24px_60px_-20px_rgba(2,24,32,0.55)] sm:p-10 md:grid-cols-12 md:gap-12"
          >
            <div className="md:col-span-5">
              <h2 className="font-display text-[30px] font-bold leading-tight text-[#074957] sm:text-[36px]">
                {isEn ? 'Install on your phone today' : 'আজই ফোনে রাখুন'}
              </h2>

              {isInstalled ? (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="mt-5 inline-flex min-h-[54px] w-full max-w-[260px] items-center justify-center gap-2.5 rounded-2xl bg-[#0A6270] px-6 py-3.5 text-[16.5px] font-bold text-white shadow-[0_12px_24px_-10px_rgba(6,72,87,0.55)] transition-colors hover:bg-[#074B56] active:scale-[0.98]"
                >
                  <LogIn className="h-5 w-5 shrink-0" />
                  <span>{isEn ? 'Open App / Sign In' : 'লগইন করুন'}</span>
                </button>
              ) : downloadInfo.hasApk ? (
                <a
                  href={downloadInfo.downloadUrl}
                  download={downloadInfo.filename || 'shop-rent.apk'}
                  className="hero-download-live-teal mt-5 inline-flex min-h-[54px] w-full max-w-[260px] items-center justify-center gap-2.5 rounded-2xl bg-[#0A6270] px-6 py-3.5 text-[16.5px] font-bold text-white transition-transform hover:scale-[1.01] hover:bg-[#074B56] active:scale-[0.98]"
                >
                  <Download className="hero-download-icon-bob h-5 w-5 shrink-0" />
                  <span>{isEn ? 'Download APK' : 'অ্যাপ ডাউনলোড করুন'}</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleDownloadClick()}
                  className="hero-download-live-teal mt-5 inline-flex min-h-[54px] w-full max-w-[260px] items-center justify-center gap-2.5 rounded-2xl bg-[#0A6270] px-6 py-3.5 text-[16.5px] font-bold text-white transition-transform hover:scale-[1.01] hover:bg-[#074B56] active:scale-[0.98]"
                >
                  <Download className="hero-download-icon-bob h-5 w-5 shrink-0" />
                  <span>
                    {isInstallable
                      ? isEn
                        ? 'Install App Now'
                        : 'অ্যাপ ইনস্টল করুন'
                      : isEn
                        ? 'Download App'
                        : 'অ্যাপ ডাউনলোড করুন'}
                  </span>
                </button>
              )}

              <p className="mt-3 text-[13px] font-medium text-[#4A5F66]">
                {downloadInfo.hasApk
                  ? isEn
                    ? 'Direct Android APK download · Free'
                    : 'সরাসরি Android APK ডাউনলোড · বিনামূল্যে'
                  : isEn
                    ? 'Web app (PWA) for Chrome & Safari · Free'
                    : 'ওয়েব অ্যাপ (PWA) · Chrome ও Safari-তে সরাসরি ইনস্টল · বিনামূল্যে'}
              </p>
            </div>

            {/* 3-Step Vertical Numbered Install Timeline */}
            <ol className="relative space-y-6 md:col-span-7">
              <span
                aria-hidden="true"
                className="absolute bottom-5 left-[17px] top-5 w-[2px] bg-[#CDE0E3]"
              />
              {(isEn
                ? [
                    {
                      n: '1',
                      title: 'Tap Download (Opens Chrome Install)',
                      desc: 'On Chrome, tapping Download launches the real browser install prompt directly.',
                    },
                    {
                      n: '2',
                      title: 'Confirm Install / Add',
                      desc: 'Tap Install in the popup, or open Chrome’s ⋮ menu and choose Install app.',
                    },
                    {
                      n: '3',
                      title: 'Launch From Home Screen',
                      desc: 'The Shop Rent icon appears on your phone — sign in for accounts and offline Madinah Azan.',
                    },
                  ]
                : [
                    {
                      n: '১',
                      title: 'ডাউনলোড বাটনে চাপুন',
                      desc: 'বাটনে ট্যাপ করলে Chrome থেকে সরাসরি অ্যাপ ইনস্টল / ডাউনলোড অপশন খুলবে।',
                    },
                    {
                      n: '২',
                      title: 'Install / অনুমতি দিন',
                      desc: 'Chrome-এ আসা পপআপে Install চাপুন অথবা উপরের ⋮ মেনু থেকে Install app দিন।',
                    },
                    {
                      n: '৩',
                      title: 'হোম স্ক্রিন থেকে শুরু করুন',
                      desc: 'ফোনের স্ক্রিনে আইকন চলে আসবে; লগইন করেই হিসাব ও অফলাইন আযান চালু।',
                    },
                  ]
              ).map((step) => (
                <li key={step.n} className="relative flex items-start gap-4">
                  <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A6270] text-[15px] font-bold text-white shadow-sm">
                    {step.n}
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <h3 className="text-[16.5px] font-bold leading-snug text-[#0B3944]">
                      {step.title}
                    </h3>
                    <p className="mt-0.5 text-[14.5px] leading-relaxed text-[#455B61]">
                      {step.desc}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <footer className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 pt-2 text-center text-xs text-white/80 sm:flex-row sm:text-left">
            <span>
              {marketTitle} · {displayAddress}
            </span>
            <div className="flex items-center gap-4 font-semibold text-white">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="transition-colors hover:text-[#99F6E4]"
              >
                {isEn ? 'Sign In' : 'লগইন'}
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="transition-colors hover:text-[#99F6E4]"
              >
                {isEn ? 'Apply' : 'নতুন আবেদন'}
              </button>
              <button
                type="button"
                onClick={() => setPrayerOpen(true)}
                className="transition-colors hover:text-[#99F6E4]"
              >
                {isEn ? 'Azan' : 'নামাজ ও আযান'}
              </button>
            </div>
          </footer>
        </section>

        {/* Interactive App Preview Modal */}
        <Modal
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title={isEn ? 'Shop Rent App Preview' : 'Shop Rent অ্যাপের প্রিভিউ'}
          subtitle={
            isEn
              ? 'Explore what’s inside before signing in.'
              : 'ভেতরে কী কী সুবিধা আছে এক নজরে দেখে নিন।'
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EBF3F4] p-1">
              {[
                { id: 'admin' as const, bn: 'অ্যাডমিন', en: 'Admin' },
                { id: 'tenant' as const, bn: 'দোকানদার', en: 'Shopkeeper' },
                { id: 'azan' as const, bn: 'নামাজ ও আযান', en: 'Azan' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPreviewTab(t.id)}
                  className={`min-h-[38px] rounded-lg px-2 text-xs font-bold whitespace-nowrap transition-colors ${
                    previewTab === t.id
                      ? 'bg-white text-[#0A6270] shadow-sm'
                      : 'text-[#4F6870] hover:text-[#152B32]'
                  }`}
                >
                  {isEn ? t.en : t.bn}
                </button>
              ))}
            </div>

            {previewTab === 'admin' ? (
              <div className="space-y-2.5 rounded-2xl border border-[#CBE0E4] bg-[#F2F9FA] p-4 text-sm text-[#1D353C]">
                <h4 className="font-bold text-[#074957]">
                  {isEn ? 'Owner / Admin Dashboard' : 'মালিক / অ্যাডমিন প্যানেল'}
                </h4>
                <ul className="space-y-1.5 text-xs leading-relaxed">
                  <li>• সব দোকান, ভাড়াটিয়া, মাসিক বিল ও বকেয়ার হিসাব এক স্ক্রিনে।</li>
                  <li>• বিকাশ/নগদ/ক্যাশ পেমেন্ট অনুমোদন ও প্রিন্টযোগ্য রসিদ।</li>
                  <li>• নতুন দোকানদার আবেদন অনুমোদন ও Google Firebase ক্লাউড ব্যাকআপ।</li>
                </ul>
              </div>
            ) : previewTab === 'tenant' ? (
              <div className="space-y-2.5 rounded-2xl border border-[#CBE0E4] bg-[#F2F9FA] p-4 text-sm text-[#1D353C]">
                <h4 className="font-bold text-[#0F766E]">
                  {isEn ? 'Shopkeeper Portal' : 'দোকানদার (ভাড়াটিয়া) পোর্টাল'}
                </h4>
                <ul className="space-y-1.5 text-xs leading-relaxed">
                  <li>• নিজের দোকানের মাসিক ভাড়া, পরিশোধ ও বকেয়ার হিসাব যেকোনো সময় দেখা।</li>
                  <li>• ৫–১০ তারিখে ভাড়া দিলে ১০০ টাকা ডিসকাউন্ট ও নোটিশ আপডেট।</li>
                  <li>• অনলাইনে পেমেন্ট রিকোয়েস্ট জমা ও ডিজিটাল রসিদ সংগ্রহ।</li>
                </ul>
              </div>
            ) : (
              <div className="space-y-2.5 rounded-2xl border border-[#BBD9C7] bg-[#EDF7F1] p-4 text-sm text-[#145338]">
                <h4 className="font-bold">
                  {isEn ? 'Live Prayer Times, Madinah Azan & Dua' : 'নামাজের সময়, মদিনার আযান ও দোয়া'}
                </h4>
                <ul className="space-y-1.5 text-xs leading-relaxed">
                  <li>• GPS অনুযায়ী ২৪ ঘণ্টা সঠিক ফরজ, নফল ও নিষিদ্ধ সময়সূচি।</li>
                  <li>• মসজিদে নববী (মদিনা)-এর সুন্দর কণ্ঠের আসল আযান ও সাধারণ আযান।</li>
                  <li>• আযান শেষে স্বয়ংক্রিয়ভাবে দোয়া পড়া — অফলাইনেও চলে।</li>
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewOpen(false);
                    setPrayerOpen(true);
                  }}
                  className="mt-1 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0A6270] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#074B56]"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Open Prayer & Azan' : 'নামাজ ও আযান খুলুন'}</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setPreviewOpen(false);
                  switchMode('login');
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0A6270] px-4 py-2 text-xs font-bold text-white hover:bg-[#074B56]"
              >
                <LogIn className="h-4 w-4" />
                <span>{isEn ? 'Sign In' : 'লগইন করুন'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewOpen(false);
                  switchMode('register');
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#CBE0E4] bg-white px-4 py-2 text-xs font-bold text-[#142B33] hover:bg-[#EBF3F4]"
              >
                <UserPlus className="h-4 w-4" />
                <span>{isEn ? 'New Account' : 'নতুন আবেদন'}</span>
              </button>
            </div>
          </div>
        </Modal>

        {/* App Install Guide Modal (with direct Android Chrome launch link) */}
        <Modal
          open={installGuideOpen}
          onClose={() => setInstallGuideOpen(false)}
          title={isEn ? 'Install Shop Rent on Phone' : 'Chrome থেকে অ্যাপ ইনস্টল করুন'}
          subtitle={
            isEn
              ? 'Open directly in Chrome to trigger the native install/download prompt.'
              : 'সরাসরি Chrome-এর ডাউনলোড/ইনস্টল অপশন চালু করতে নিচের ধাপ অনুসরণ করুন।'
          }
        >
          <div className="space-y-4 text-sm leading-relaxed text-[#253B42]">
            {isInstallable ? (
              <button
                type="button"
                onClick={() => {
                  void install().then((accepted) => {
                    if (accepted) setInstallGuideOpen(false);
                  });
                }}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0A6270] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#074B56]"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>
                  {isEn ? 'Install App Right Now' : 'এখনই ফোনে ইনস্টল করুন'}
                </span>
              </button>
            ) : chromeIntentUrl && (isAndroid || isInAppBrowser || isInIframe) && !isIOS ? (
              <a
                href={chromeIntentUrl}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0A6270] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#074B56]"
              >
                <ExternalLink className="h-4 w-4 shrink-0" />
                <span>
                  {isEn ? 'Open in Google Chrome & Install' : 'Chrome-এ খুলুন ও ইনস্টল করুন'}
                </span>
              </a>
            ) : null}

            <div className="rounded-xl border border-[#F5DFB0] bg-[#FFFBEB] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#7A4D06]">
              {isEn
                ? 'Note: This is currently a web app (PWA), so it installs directly from Chrome instead of downloading an .apk file. Once a native .apk file is added, this same button will download it directly.'
                : 'জেনে রাখুন: এটি বর্তমানে একটি ওয়েব অ্যাপ (PWA) — আলাদা .apk ফাইল এখনো যুক্ত করা হয়নি। তাই সরাসরি Chrome থেকেই ইনস্টল হবে; পরে .apk ফাইল যুক্ত করলে এই একই বাটনে সরাসরি .apk ডাউনলোড হবে।'}
            </div>

            {isIOS ? (
              <div className="space-y-2 rounded-xl bg-[#F2F9FA] p-4">
                <div className="font-semibold text-[#142B33]">আইফোন / আইপ্যাড (Safari)</div>
                <ol className="space-y-1.5 text-sm">
                  <li>১. এই লিংকটি Safari ব্রাউজারে ওপেন করুন।</li>
                  <li>২. নিচের <strong>Share</strong> আইকনে ট্যাপ করুন।</li>
                  <li>৩. <strong>Add to Home Screen</strong> নির্বাচন করে <strong>Add</strong> চাপুন।</li>
                </ol>
              </div>
            ) : (
              <div className="space-y-2 rounded-xl bg-[#F2F9FA] p-4">
                <div className="font-semibold text-[#142B33]">অ্যান্ড্রয়েড ফোন (Google Chrome)</div>
                <ol className="space-y-1.5 text-sm">
                  <li>
                    {isInstallable ? (
                      <>
                        ১. উপরের <strong>“এখনই ফোনে ইনস্টল করুন”</strong> বাটনে চাপুন।
                      </>
                    ) : chromeIntentUrl && (isAndroid || isInAppBrowser || isInIframe) ? (
                      <>
                        ১. উপরের <strong>“Chrome-এ খুলুন ও ইনস্টল করুন”</strong> বাটনে চাপুন অথবা লিংকটি কপি করে{' '}
                        <strong>Chrome</strong>-এ খুলুন।
                      </>
                    ) : (
                      <>
                        ১. নিচের লিংকটি কপি করে ফোনের <strong>Google Chrome</strong> ব্রাউজারে খুলুন।
                      </>
                    )}
                  </li>
                  <li>
                    ২. ডাউনলোড পপআপ এলে <strong>Install</strong> চাপুন — না এলে উপরের ডানদিকের{' '}
                    <strong>⋮ (তিন ডট)</strong> মেনুতে ট্যাপ করুন।
                  </li>
                  <li>
                    ৩. <strong>Install app</strong> / <strong>Add to Home screen</strong> চাপুন।
                  </li>
                </ol>
              </div>
            )}

            <div className="flex items-center gap-2 rounded-xl border border-[#CBE0E4] bg-white px-3 py-2">
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-[#4F6870]">
                {typeof window !== 'undefined' ? window.location.origin : ''}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyOrigin()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#0A6270] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#074B56]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'কপি হয়েছে' : 'কপি'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setInstallGuideOpen(false)}
              className="w-full rounded-xl border border-[#CBE0E4] px-4 py-2.5 text-sm font-medium text-[#1D353C] hover:bg-[#EBF3F4]"
            >
              বন্ধ করুন
            </button>
          </div>
        </Modal>

        {/* Live Prayer Times & Madinah Azan Modal accessible right from the 1st page */}
        <PrayerTimesModal
          open={prayerOpen}
          onClose={() => setPrayerOpen(false)}
          locationLabel={displayAddress}
        />
      </div>
    );
  }

  return (
    <div className="ledger-paper flex min-h-screen w-full flex-col items-center justify-center px-3 py-5 sm:px-6 sm:py-8 md:px-6 md:py-6 lg:px-10">
      <div className="w-full max-w-[480px] sm:max-w-[600px] md:max-w-[960px] lg:max-w-[1180px] xl:max-w-[1320px]">
        {/* Ledger Cover Card */}
        <main className="overflow-hidden rounded-[28px] border border-[#EAE0D0] bg-[#FFFDF9] shadow-[0_18px_46px_-18px_rgba(95,24,28,0.22)] md:grid md:grid-cols-12">
          {/* Peacock Teal Ledger Header (matched to landing hero) */}
          <div className="auth-cover-header relative bg-gradient-to-br from-[#0E7C7B] via-[#095866] to-[#053543] px-7 pb-8 pt-7 text-white sm:px-8 sm:pb-9 sm:pt-8 md:col-span-5 md:flex md:flex-col md:justify-between md:px-7 md:py-8 lg:px-10 lg:py-10">
            <div>
              <div className="flex items-start justify-between gap-2">
                <AppLogo className="h-14 w-14 shadow-md ring-2 ring-[#5EEAD4]/50 md:h-15 md:w-15 lg:h-16 lg:w-16" />
                <div className="flex items-center justify-end">
                  <ThemeToggleButton compact />
                </div>
              </div>

              <div className="mt-5 space-y-0.5 text-xs font-medium text-[#CCFBF1]/95 sm:text-[13px] md:mt-6 lg:mt-8 lg:text-sm">
                <div>
                  <span>{greeting.salam} · </span>
                  <span className="tabular-nums">{greeting.dateLabel}</span>
                </div>
                <div className="font-mono tabular-nums text-white/90">{greeting.timeLabel}</div>
              </div>
              <div className="auth-brand-kicker mt-2 text-[15px] font-semibold tracking-wide md:mt-4 lg:mt-5 lg:text-base">
                Shop Rent
              </div>
              <div>
                <h1
                  className="auth-brand-title font-display mt-1 inline-block pb-0.5 text-[38px] font-bold leading-tight sm:text-[42px] md:text-[38px] lg:text-[48px] xl:text-[54px]"
                  style={{ textWrap: 'balance' }}
                >
                  {isEn && displayMarket === 'ডাক্তার বাজার' ? 'Daktar Bazar' : displayMarket}
                </h1>
              </div>
              <div className="auth-brand-address mt-1.5 flex items-center gap-1.5 text-[17px] font-medium md:text-base lg:text-xl">
                <MapPin className="h-4 w-4 shrink-0 lg:h-5 lg:w-5" />
                <span>{displayAddress}</span>
              </div>
              <div className="mt-6 hidden border-t border-white/15 pt-5 text-sm leading-relaxed text-[#D1FAE5]/90 md:block">
                {isEn
                  ? 'Digital shop rent ledger, monthly bills, payment approvals, and printable receipts in one place.'
                  : 'ডিজিটাল দোকান ভাড়া খাতা, মাসিক বিল, পেমেন্ট অনুমোদন ও রসিদ ব্যবস্থাপনা — সবকিছু এক জায়গায়।'}
              </div>
            </div>
          </div>

          {/* Card Body */}
          <div className="px-6 py-7 sm:px-8 sm:py-8 md:col-span-7 md:flex md:flex-col md:justify-center md:px-7 md:py-7 lg:px-10 lg:py-9">
            {mode === 'login' ? (
              <div>
                <button
                  type="button"
                  onClick={() => switchMode('home')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-medium text-[#6D5B54] transition-colors hover:text-[#7D1D23]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>{isEn ? 'Back' : 'ফিরে যান'}</span>
                </button>

                <h2 className="mt-2 text-xl font-bold text-[#2B1B1C]">
                  {isEn ? 'Sign in to your account' : 'অ্যাকাউন্টে লগইন করুন'}
                </h2>

                {/* Role Segmented Switch */}
                <div
                  role="tablist"
                  aria-label={isEn ? 'User role' : 'ব্যবহারকারীর ধরন'}
                  className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-[#F1E8DA] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={role === 'admin'}
                    onClick={() => {
                      setRole('admin');
                      setError('');
                      setGoogleNotice(null);
                    }}
                    className={`min-h-[40px] rounded-lg px-2.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                      role === 'admin'
                        ? 'bg-white text-[#7D1D23] shadow-sm'
                        : 'text-[#6D5B54] hover:text-[#2B1B1C]'
                    }`}
                  >
                    {isEn ? 'Admin (Owner)' : 'অ্যাডমিন (মালিক)'}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={role === 'tenant'}
                    onClick={() => {
                      setRole('tenant');
                      setError('');
                      setGoogleNotice(null);
                    }}
                    className={`min-h-[40px] rounded-lg px-2.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                      role === 'tenant'
                        ? 'bg-white text-[#7D1D23] shadow-sm'
                        : 'text-[#6D5B54] hover:text-[#2B1B1C]'
                    }`}
                  >
                    {isEn ? 'Shopkeeper' : 'দোকানদার (ভাড়াটিয়া)'}
                  </button>
                </div>

                {/* Primary Google Sign-In (works everywhere including Vercel) */}
                <div className="mt-5 space-y-3">
                  <button
                    type="button"
                    onClick={() => void handleGoogleLogin()}
                    disabled={googleSubmitting || submitting}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#D8CBB8] bg-white px-4 py-2.5 text-[15px] font-semibold text-[#2B1B1C] shadow-xs transition-colors hover:bg-[#FAF4EA] disabled:opacity-70"
                  >
                    {googleSubmitting ? (
                      <span className="inline-flex items-center gap-2" aria-hidden="true">
                        <span className="loading-dot !h-2 !w-2 !bg-[#0A6270]" />
                        <span className="loading-dot loading-dot-2 !h-2 !w-2 !bg-[#0A6270]" />
                        <span className="loading-dot loading-dot-3 !h-2 !w-2 !bg-[#0A6270]" />
                      </span>
                    ) : (
                      <>
                        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            fill="#4285F4"
                            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                          />
                        </svg>
                        <span>
                          {role === 'admin'
                            ? isEn
                              ? 'Continue with Google (Admin)'
                              : 'Google দিয়ে অ্যাডমিন লগইন'
                            : isEn
                              ? 'Continue with Google (Shopkeeper)'
                              : 'Google দিয়ে দোকানদার লগইন'}
                        </span>
                      </>
                    )}
                  </button>

                  {googleNotice ? (
                    <div
                      role="status"
                      className={`rounded-xl border px-3.5 py-2.5 text-center text-xs font-medium leading-relaxed ${
                        googleNotice.tone === 'warn'
                          ? 'border-[#EAC5C5] bg-[#FCEAEA] text-[#B4232A]'
                          : 'border-[#BBD9C7] bg-[#EDF7F1] text-[#145338]'
                      }`}
                    >
                      <p>{googleNotice.text}</p>
                      {googleNotice.showReapply ? (
                        <button
                          type="button"
                          onClick={() => {
                            setGoogleNotice(null);
                            setRegisterStep('agreement');
                            setAgreeChoice(null);
                            setMode('register');
                          }}
                          className="mt-2 inline-flex items-center justify-center rounded-lg bg-[#7D1D23] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#64151B]"
                        >
                          {isEn ? 'Apply Again' : 'আবার আবেদন করুন'}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex items-center gap-3 pt-1">
                    <span className="h-px flex-1 bg-[#E5D8C5]" />
                    <span className="text-[11px] font-medium text-[#7A675D]">
                      {isEn ? 'or mobile & password' : 'অথবা মোবাইল ও পাসওয়ার্ড দিয়ে'}
                    </span>
                    <span className="h-px flex-1 bg-[#E5D8C5]" />
                  </div>
                </div>

                <form onSubmit={handleLogin} className="mt-4 space-y-4">
                  <div>
                    <label htmlFor="login-phone" className="block text-sm font-medium text-[#3D2A29]">
                      {isEn ? 'Mobile Number' : 'মোবাইল নাম্বার'}
                    </label>
                    <input
                      id="login-phone"
                      type="tel"
                      autoComplete="username"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="mt-1.5 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#2B1B1C] outline-none transition-colors focus:border-[#7D1D23] focus:ring-2 focus:ring-[#7D1D23]/15"
                    />
                  </div>

                  <div>
                    <label htmlFor="login-password" className="block text-sm font-medium text-[#3D2A29]">
                      {isEn ? 'Password' : 'পাসওয়ার্ড'}
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={isEn ? 'Enter your password' : 'আপনার পাসওয়ার্ড লিখুন'}
                        className="w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 pr-11 text-sm text-[#2B1B1C] outline-none transition-colors focus:border-[#7D1D23] focus:ring-2 focus:ring-[#7D1D23]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#6D5B54] hover:text-[#2B1B1C]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {error ? (
                    <p
                      role="alert"
                      className="rounded-xl border border-[#EAC5C5] bg-[#FCEAEA] px-4 py-2.5 text-center text-sm font-medium text-[#B4232A]"
                    >
                      {error}
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={submitting}
                    aria-label={
                      submitting
                        ? isEn
                          ? 'Please wait'
                          : 'অপেক্ষা করুন'
                        : undefined
                    }
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#7D1D23] px-5 py-2.5 text-base font-semibold text-white transition-colors hover:bg-[#64151B] disabled:opacity-80"
                  >
                    {submitting ? (
                      <span className="inline-flex items-center gap-2" aria-hidden="true">
                        <span className="loading-dot !h-2 !w-2 !bg-white/95" />
                        <span className="loading-dot loading-dot-2 !h-2 !w-2 !bg-white/95" />
                        <span className="loading-dot loading-dot-3 !h-2 !w-2 !bg-white/95" />
                      </span>
                    ) : (
                      <>
                        <LogIn className="h-4 w-4" />
                        <span>
                          {role === 'admin'
                            ? isEn
                              ? 'Open Admin Panel'
                              : 'অ্যাডমিন প্যানেলে ঢুকুন'
                            : isEn
                              ? 'Open Shopkeeper Portal'
                              : 'দোকানদার পোর্টালে ঢুকুন'}
                        </span>
                      </>
                    )}
                  </button>
                </form>

                {role === 'tenant' ? (
                  <p className="mt-4 text-center text-xs leading-relaxed text-[#6D5B54]">
                    {isEn
                      ? 'Forgot your password? Contact market management (Admin).'
                      : 'পাসওয়ার্ড ভুলে গেলে বাজার কর্তৃপক্ষ (অ্যাডমিন)-এর সাথে যোগাযোগ করুন।'}
                  </p>
                ) : null}
              </div>
            ) : null}

            {mode === 'register' && setupRequired ? (
              <div>
                <button
                  type="button"
                  onClick={() => switchMode('home')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-medium text-[#6D5B54] transition-colors hover:text-[#7D1D23]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>ফিরে যান</span>
                </button>

                <h2 className="mt-2 text-xl font-bold text-[#2B1B1C]">প্রথমবার অ্যাডমিন সেটআপ</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#6D5B54]">
                  বাজারের নাম এবং মালিক (অ্যাডমিন) মোবাইল নাম্বার ও পাসওয়ার্ড দিয়ে শুরু করুন।
                </p>

                <form onSubmit={handleSetup} className="mt-4 space-y-3.5">
                  <div>
                    <label htmlFor="setup-market" className="block text-sm font-medium text-[#3D2A29]">
                      বাজার / মার্কেটের নাম
                    </label>
                    <input
                      id="setup-market"
                      type="text"
                      required
                      value={newMarketName}
                      onChange={(e) => setNewMarketName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-address" className="block text-sm font-medium text-[#3D2A29]">
                      ঠিকানা
                    </label>
                    <input
                      id="setup-address"
                      type="text"
                      value={newAddress}
                      onChange={(e) => setNewAddress(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-owner" className="block text-sm font-medium text-[#3D2A29]">
                      মালিকের নাম
                    </label>
                    <input
                      id="setup-owner"
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="যেমন: মোঃ রফিকুল ইসলাম"
                      className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-phone" className="block text-sm font-medium text-[#3D2A29]">
                      অ্যাডমিন মোবাইল নাম্বার
                    </label>
                    <input
                      id="setup-phone"
                      type="tel"
                      required
                      value={setupPhone}
                      onChange={(e) => setSetupPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2 font-mono text-sm tabular-nums text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-password" className="block text-sm font-medium text-[#3D2A29]">
                      পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)
                    </label>
                    <input
                      id="setup-password"
                      type="password"
                      required
                      minLength={6}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="একটি শক্তিশালী পাসওয়ার্ড দিন"
                      className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                    />
                  </div>

                  {error ? (
                    <p
                      role="alert"
                      className="rounded-xl border border-[#EAC5C5] bg-[#FCEAEA] px-3.5 py-2 text-center text-sm font-medium text-[#B4232A]"
                    >
                      {error}
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#7D1D23] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#64151B] disabled:opacity-60"
                  >
                    <KeyRound className="h-4 w-4" />
                    {submitting ? 'তৈরি হচ্ছে...' : 'অ্যাডমিন অ্যাকাউন্ট তৈরি করুন'}
                  </button>
                </form>
              </div>
            ) : null}

            {mode === 'register' && !setupRequired ? (
              <div>
                {registerStep === 'agreement' ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => switchMode('home')}
                      className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-medium text-[#6D5B54] transition-colors hover:text-[#7D1D23]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>{isEn ? 'Back' : 'ফিরে যান'}</span>
                    </button>

                    <div className="mt-2 flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F9ECEC] text-[#7D1D23]">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-[#78645B]">
                          {isEn ? agreement.stepLabelEn : agreement.stepLabelBn}
                        </div>
                        <h2 className="text-lg font-bold leading-snug text-[#2B1B1C]">
                          {isEn ? agreement.headingEn : agreement.headingBn}
                        </h2>
                      </div>
                    </div>

                    <div className="mt-3">
                      <EthicalPledgeCard
                        lines={isEn ? agreement.pledgeLinesEn : agreement.pledgeLinesBn}
                        compact
                      />
                    </div>

                    <div className="mt-3 max-h-[240px] space-y-2.5 overflow-y-auto rounded-2xl border border-[#E8DEC9] bg-[#FAF4EA] p-3 text-[13px] leading-relaxed text-[#3D2A29] md:max-h-[280px] md:p-4 lg:max-h-[340px] lg:text-[14.5px]">
                      <p className="font-semibold text-[#7D1D23]">
                        {isEn ? agreement.introEn : agreement.introBn}
                      </p>
                      <ol className="list-decimal space-y-2 pl-5">
                        {(isEn ? agreement.rulesEn : agreement.rulesBn).map((rule, idx) => (
                          <li key={`rule-${idx}`}>{rule}</li>
                        ))}
                      </ol>

                      <div className="hadith-box mt-3 rounded-xl border border-[#BBD9C7] bg-[#EDF7F1] p-3 text-[12.5px] leading-relaxed">
                        <div className="hadith-title mb-2 font-bold text-[#145338]">
                          {isEn ? agreement.hadithTitleEn : agreement.hadithTitleBn}
                        </div>
                        <ul className="space-y-2.5">
                          {(isEn ? agreement.hadithsEn : agreement.hadithsBn).map((h, idx) => (
                            <li key={`hadith-${idx}`}>
                              <p className="hadith-quote font-semibold text-[#133A29] underline decoration-[#1B6B4A]/70 decoration-2 underline-offset-4">
                                {h.quote}
                              </p>
                              {h.reference ? (
                                <span className="hadith-ref mt-0.5 block text-[11px] font-medium text-[#35634D]">
                                  {h.reference}
                                </span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Yes / No 2 Checkbox Options */}
                    <div className="mt-4 space-y-2.5" role="radiogroup" aria-label={isEn ? 'Do you agree?' : 'আপনি কি শর্তাবলি মানবেন?'}>
                      <div className="text-xs font-semibold text-[#3D2A29]">
                        {isEn ? agreement.agreeQuestionEn : agreement.agreeQuestionBn}
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={agreeChoice === 'yes'}
                          onClick={() => {
                            setAgreeChoice('yes');
                            setError('');
                          }}
                          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-colors ${
                            agreeChoice === 'yes'
                              ? 'border-[#1B6B4A] bg-[#EDF7F1] text-[#145338]'
                              : 'border-[#DFD3C1] bg-white text-[#4E3A32] hover:bg-[#FAF4EA]'
                          }`}
                        >
                          {agreeChoice === 'yes' ? (
                            <CheckSquare className="h-5 w-5 shrink-0 text-[#1B6B4A]" />
                          ) : (
                            <Square className="h-5 w-5 shrink-0 text-[#9E8B7F]" />
                          )}
                          <span>{isEn ? 'Yes (Agree)' : 'হ্যাঁ, মানি'}</span>
                        </button>

                        <button
                          type="button"
                          role="radio"
                          aria-checked={agreeChoice === 'no'}
                          onClick={() => {
                            setAgreeChoice('no');
                            setError('');
                          }}
                          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-colors ${
                            agreeChoice === 'no'
                              ? 'border-[#B4232A] bg-[#FCEAEA] text-[#B4232A]'
                              : 'border-[#DFD3C1] bg-white text-[#4E3A32] hover:bg-[#FAF4EA]'
                          }`}
                        >
                          {agreeChoice === 'no' ? (
                            <CheckSquare className="h-5 w-5 shrink-0 text-[#B4232A]" />
                          ) : (
                            <Square className="h-5 w-5 shrink-0 text-[#9E8B7F]" />
                          )}
                          <span>{isEn ? 'No' : 'না, মানি না'}</span>
                        </button>
                      </div>
                    </div>

                    {agreeChoice === 'no' ? (
                      <p
                        role="alert"
                        className="mt-3 rounded-xl border border-[#EAC5C5] bg-[#FCEAEA] px-3.5 py-2.5 text-center text-xs font-medium leading-relaxed text-[#B4232A]"
                      >
                        {isEn
                          ? 'You must accept the rules and agreement ("Yes") to proceed to the application form.'
                          : 'নির্দেশনা ও চুক্তিনামায় "হ্যাঁ" টিক না দিলে আবেদন ফর্মে যাওয়া যাবে না।'}
                      </p>
                    ) : null}

                    <button
                      type="button"
                      disabled={agreeChoice !== 'yes'}
                      onClick={() => {
                        setError('');
                        setRegisterStep('form');
                      }}
                      className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#7D1D23] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#64151B] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <span>
                        {isEn ? 'Next: Fill Application Form' : 'পরবর্তী ধাপ: ফর্ম পূরণ করুন'}
                      </span>
                    </button>

                    <div className="mt-4 border-t border-[#EFE6D8] pt-3.5 text-center">
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-[#DFD3C1] bg-[#F8F3EA] px-3 py-2.5 text-[13.5px] font-semibold text-[#332122] transition-colors hover:bg-[#EFE7DA] whitespace-nowrap"
                      >
                        <LogIn className="h-4 w-4 shrink-0" />
                        <span>
                          {isEn
                            ? 'Have an account? Sign In'
                            : 'অ্যাকাউন্ট আছে? লগইন করুন'}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : null}

                {registerStep === 'form' ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setRegisterStep('agreement');
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-medium text-[#6D5B54] transition-colors hover:text-[#7D1D23]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>{isEn ? 'Back to Agreement' : 'চুক্তিনামায় ফিরে যান'}</span>
                    </button>

                    <div className="mt-2 text-[11px] font-semibold text-[#78645B]">
                      {isEn ? 'Step 2 of 2 · Application Form' : 'ধাপ ২ / ২ · আবেদন ফর্ম'}
                    </div>
                    <h2 className="mt-0.5 text-xl font-bold text-[#2B1B1C]">
                      {isEn ? 'New Shopkeeper Form' : 'নতুন দোকানদার আবেদন ফর্ম'}
                    </h2>

                    <div className="shopkeeper-callout mt-3 flex items-center gap-2 rounded-xl border border-[#BBD9C7] bg-[#EDF7F1] px-3 py-2 text-xs font-semibold text-[#145338]">
                      <CheckCircle2 className="shopkeeper-icon h-4 w-4 shrink-0 text-[#1B6B4A]" />
                      <span className="shopkeeper-lead">
                        {connectedGoogleEmail
                          ? isEn
                            ? `Agreement accepted · Google: ${connectedGoogleEmail}`
                            : `চুক্তিনামায় সম্মতি দেওয়া হয়েছে · Google: ${connectedGoogleEmail}`
                          : isEn
                            ? 'Agreement accepted (Yes) — submit for Admin approval.'
                            : 'চুক্তিনামায় সম্মতি দেওয়া হয়েছে (হ্যাঁ) — জমা দিলে অ্যাডমিনের কাছে নোটিশ যাবে।'}
                      </span>
                    </div>

                    <form onSubmit={handleRegisterTenant} className="mt-4 space-y-3.5">
                      <div>
                        <label htmlFor="reg-name" className="block text-sm font-medium text-[#3D2A29]">
                          {isEn ? 'Your Full Name' : 'আপনার নাম'}
                        </label>
                        <input
                          id="reg-name"
                          type="text"
                          required
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          placeholder={isEn ? 'e.g. Md. Karim Mia' : 'যেমন: মোঃ করিম মিয়া'}
                          className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                        />
                      </div>
                      <div>
                        <label htmlFor="reg-business" className="block text-sm font-medium text-[#3D2A29]">
                          {isEn ? 'Shop Name (optional)' : 'দোকানের নাম (ঐচ্ছিক)'}
                        </label>
                        <input
                          id="reg-business"
                          type="text"
                          value={regBusiness}
                          onChange={(e) => setRegBusiness(e.target.value)}
                          placeholder={isEn ? 'e.g. Karim Store' : 'যেমন: করিম স্টোর'}
                          className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                        />
                      </div>
                      <div>
                        <label htmlFor="reg-address" className="block text-sm font-medium text-[#3D2A29]">
                          {isEn ? 'Address (optional)' : 'ঠিকানা (ঐচ্ছিক)'}
                        </label>
                        <input
                          id="reg-address"
                          type="text"
                          value={regAddress}
                          onChange={(e) => setRegAddress(e.target.value)}
                          placeholder={isEn ? 'e.g. Mridharhat, Muladi' : 'যেমন: মৃধারহাট, মুলাদী'}
                          className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                        />
                      </div>
                      <div>
                        <label htmlFor="reg-phone" className="block text-sm font-medium text-[#3D2A29]">
                          {isEn ? 'Mobile Number' : 'মোবাইল নাম্বার'}
                        </label>
                        <input
                          id="reg-phone"
                          type="tel"
                          required
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          placeholder="017XXXXXXXX"
                          className="mt-1 w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                        />
                      </div>
                      {!(connectedGoogleEmail || isFirebaseApiMode()) ? (
                        <div>
                          <label htmlFor="reg-password" className="block text-sm font-medium text-[#3D2A29]">
                            {isEn ? 'Password (min 6 characters)' : 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)'}
                          </label>
                          <div className="relative mt-1">
                            <input
                              id="reg-password"
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={6}
                              value={regPassword}
                              onChange={(e) => setRegPassword(e.target.value)}
                              placeholder={isEn ? 'Set a password' : 'নতুন পাসওয়ার্ড দিন'}
                              className="w-full rounded-xl border border-[#DFD3C1] bg-white px-3.5 py-2.5 pr-11 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#6D5B54] hover:text-[#2B1B1C]"
                            >
                              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>
                      ) : !connectedGoogleEmail ? (
                        <p className="rounded-xl border border-[#CFE3E6] bg-[#F1F8F9] px-3 py-2 text-xs font-medium text-[#0A5866]">
                          {isEn
                            ? 'Submitting will verify your Google account so you can sign in securely anytime.'
                            : 'আবেদন জমা দেওয়ার সময় আপনার Google অ্যাকাউন্ট যাচাই হবে — পরে ওই Google দিয়েই সরাসরি ঢুকতে পারবেন।'}
                        </p>
                      ) : null}

                      {error ? (
                        <p
                          role="alert"
                          className="rounded-xl border border-[#EAC5C5] bg-[#FCEAEA] px-3.5 py-2 text-center text-sm font-medium text-[#B4232A]"
                        >
                          {error}
                        </p>
                      ) : null}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#7D1D23] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#64151B] disabled:opacity-60"
                      >
                        <UserPlus className="h-4 w-4" />
                        <span>
                          {submitting
                            ? isEn
                              ? 'Submitting...'
                              : 'পাঠানো হচ্ছে...'
                            : isEn
                              ? 'Submit Application'
                              : 'আবেদন জমা দিন'}
                        </span>
                      </button>
                    </form>
                  </div>
                ) : null}

                {registerStep === 'submitted' ? (
                  <div className="space-y-4 py-2 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#EDF7F1] text-[#1B6B4A]">
                      <CheckCircle2 className="h-8 w-8" />
                    </div>
                    <h2 className="text-xl font-bold text-[#2B1B1C]">
                      {isEn ? 'Application Sent!' : 'আবেদন পাঠানো হয়েছে!'}
                    </h2>
                    <p className="rounded-2xl border border-[#BBD9C7] bg-[#EDF7F1] px-4 py-3 text-sm font-medium leading-relaxed text-[#145338]">
                      {isEn
                        ? agreement.pendingMessageEn
                        : pendingMessage || agreement.pendingMessageBn}
                    </p>
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#7D1D23] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#64151B]"
                    >
                      <LogIn className="h-4 w-4" />
                      <span>{isEn ? 'Go to Sign In' : 'লগইন পেজে যান'}</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </main>

        <div className="mt-4">
          <PWAInstallButton fullWidth />
        </div>
      </div>
    </div>
  );
}
