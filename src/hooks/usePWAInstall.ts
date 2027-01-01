import { useEffect, useState } from 'react';
import { isFirebaseApiMode } from '../utils/api';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export interface AppDownloadInfo {
  hasApk: boolean;
  filename: string | null;
  sizeBytes: number | null;
  downloadUrl: string;
}

const DEFAULT_DOWNLOAD_INFO: AppDownloadInfo = {
  hasApk: false,
  filename: null,
  sizeBytes: null,
  downloadUrl: '/download',
};

export function buildAndroidChromeIntentUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const scheme = parsed.protocol.replace(':', '');
    return `intent://${parsed.host}/?install=1#Intent;scheme=${scheme};package=com.android.chrome;end`;
  } catch {
    return null;
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? (window.__deferredInstallPrompt ?? null) : null,
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [downloadInfo, setDownloadInfo] = useState<AppDownloadInfo>(DEFAULT_DOWNLOAD_INFO);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));
    setIsInAppBrowser(/fban|fbav|instagram|line|wv|micromessenger|messenger/.test(ua));
    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    if (window.__deferredInstallPrompt) {
      setDeferredPrompt(window.__deferredInstallPrompt);
    }

    let cancelled = false;
    if (!isFirebaseApiMode()) {
      fetch('/api/app/download-info', { cache: 'no-store' })
        .then((r) => {
          const ct = r.headers.get('content-type') || '';
          return r.ok && ct.includes('application/json') ? r.json() : null;
        })
        .then((data: Partial<AppDownloadInfo> | null) => {
          if (cancelled || !data) return;
          setDownloadInfo({
            hasApk: Boolean(data.hasApk),
            filename: typeof data.filename === 'string' ? data.filename : null,
            sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : null,
            downloadUrl: typeof data.downloadUrl === 'string' ? data.downloadUrl : '/download',
          });
        })
        .catch(() => {
          // Keep default PWA install behavior if info endpoint is unreachable
        });
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__deferredInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      window.__deferredInstallPrompt = null;
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      cancelled = true;
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    const activePrompt = deferredPrompt ?? window.__deferredInstallPrompt ?? null;
    if (!activePrompt) return false;
    try {
      await activePrompt.prompt();
      const { outcome } = await activePrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        window.__deferredInstallPrompt = null;
        setDeferredPrompt(null);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const chromeIntentUrl =
    typeof window !== 'undefined' ? buildAndroidChromeIntentUrl(window.location.href) : null;

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    isInIframe,
    chromeIntentUrl,
    downloadInfo,
    install,
  };
}
