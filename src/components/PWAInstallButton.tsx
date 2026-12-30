import { useState } from 'react';
import { Check, Copy, Download, ExternalLink } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';
import { useLanguage } from '../context/LanguageContext';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export function PWAInstallButton({ compact = false, fullWidth = false }: PWAInstallButtonProps) {
  const { isEn } = useLanguage();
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
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  // Only hide once running as an installed standalone app
  if (isInstalled) return null;

  async function handleClick() {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard may be blocked in restricted iframes
    }
  }

  const buttonClass = `inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#DFD1BE] bg-[#F7F1E7] px-3.5 py-2 text-xs font-semibold text-[#7D1D23] transition-colors hover:bg-[#EFE6D8] whitespace-nowrap ${
    fullWidth ? 'w-full' : ''
  }`;

  return (
    <>
      {downloadInfo.hasApk ? (
        <a
          href={downloadInfo.downloadUrl}
          download={downloadInfo.filename || 'shop-rent.apk'}
          className={buttonClass}
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>
            {compact
              ? isEn
                ? 'Download'
                : 'ডাউনলোড'
              : isEn
                ? 'Download Android APK'
                : 'অ্যাপ ডাউনলোড করুন (APK)'}
          </span>
        </a>
      ) : (
        <button type="button" onClick={() => void handleClick()} className={buttonClass}>
          <Download className="h-4 w-4 shrink-0" />
          <span>
            {compact
              ? isEn
                ? 'Install'
                : 'ইনস্টল'
              : isEn
                ? 'Install App on Phone'
                : 'ফোনে অ্যাপ ইনস্টল করুন'}
          </span>
        </button>
      )}

      <Modal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title={isEn ? 'Install Shop Rent on Phone' : 'ফোনে Shop Rent ইনস্টল করুন'}
        subtitle={
          isEn
            ? 'Add directly to your phone home screen without an app store.'
            : 'প্লে-স্টোর ছাড়াই সরাসরি ফোনের হোম স্ক্রিনে অ্যাপ হিসেবে যোগ করুন।'
        }
      >
        <div className="space-y-4 text-sm leading-relaxed text-[#4E3A32]">
          {isInstallable ? (
            <button
              type="button"
              onClick={() => {
                void install().then((accepted) => {
                  if (accepted) setShowGuide(false);
                });
              }}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0A6270] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#074B56]"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>{isEn ? 'Install App Right Now' : 'এখনই ফোনে ইনস্টল করুন'}</span>
            </button>
          ) : chromeIntentUrl && (isAndroid || isInAppBrowser || isInIframe) && !isIOS ? (
            <a
              href={chromeIntentUrl}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0A6270] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#074B56]"
            >
              <ExternalLink className="h-4 w-4 shrink-0" />
              <span>
                {isEn ? 'Open in Google Chrome & Install' : 'Chrome-এ খুলুন ও ইনস্টল করুন'}
              </span>
            </a>
          ) : null}

          <div className="rounded-xl border border-[#F5DFB0] bg-[#FFFBEB] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#7A4D06]">
            {isEn
              ? 'Note: This app is currently a web app (PWA), so it installs directly from Chrome instead of downloading an .apk file.'
              : 'জেনে রাখুন: এটি বর্তমানে একটি ওয়েব অ্যাপ (PWA) — তাই আলাদা .apk ফাইলের বদলে সরাসরি Chrome থেকেই ইনস্টল হয়।'}
          </div>

          {isIOS ? (
            <div className="space-y-2 rounded-xl bg-[#FBF6EE] p-4">
              <div className="font-semibold text-[#2B1B1C]">আইফোন / আইপ্যাড (Safari)</div>
              <ol className="space-y-1.5 text-sm">
                <li>১. এই লিংকটি Safari ব্রাউজারে ওপেন করুন।</li>
                <li>২. নিচের <strong>Share</strong> আইকনে ট্যাপ করুন।</li>
                <li>৩. <strong>Add to Home Screen</strong> নির্বাচন করে <strong>Add</strong> চাপুন।</li>
              </ol>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl bg-[#FBF6EE] p-4">
              <div className="font-semibold text-[#2B1B1C]">অ্যান্ড্রয়েড ফোন (Chrome)</div>
              <ol className="space-y-1.5 text-sm">
                <li>
                  {isInstallable ? (
                    <>
                      ১. উপরের <strong>“এখনই ফোনে ইনস্টল করুন”</strong> বাটনে চাপুন।
                    </>
                  ) : chromeIntentUrl && (isAndroid || isInAppBrowser || isInIframe) ? (
                    <>
                      ১. উপরের <strong>“Chrome-এ খুলুন ও ইনস্টল করুন”</strong> চাপুন অথবা লিংক কপি করে{' '}
                      <strong>Chrome</strong>-এ খুলুন।
                    </>
                  ) : (
                    <>
                      ১. নিচের লিংক কপি করে ফোনের <strong>Google Chrome</strong> ব্রাউজারে খুলুন।
                    </>
                  )}
                </li>
                <li>২. পপআপ এলে <strong>Install</strong> চাপুন — না এলে উপরের <strong>⋮ (তিন ডট)</strong> মেনুতে ট্যাপ করুন।</li>
                <li>৩. <strong>Install app</strong> অথবা <strong>Add to Home screen</strong> চাপুন।</li>
              </ol>
            </div>
          )}

          <div className="flex items-center gap-2 rounded-xl border border-[#DFD3C1] bg-white px-3 py-2">
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-[#6D5B54]">
              {typeof window !== 'undefined' ? window.location.origin : ''}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#7D1D23] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#64151B]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'কপি হয়েছে' : 'কপি'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="w-full rounded-xl border border-[#DFD3C1] px-4 py-2.5 text-sm font-medium text-[#3D2A29] hover:bg-[#F3EADD]"
          >
            বন্ধ করুন
          </button>
        </div>
      </Modal>
    </>
  );
}
