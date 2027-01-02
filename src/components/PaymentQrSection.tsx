import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Maximize2,
  Phone,
  QrCode,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { toBanglaDigits } from '../utils/rentLogic';
import {
  getWalletAppLinks,
  normalizeWalletNumber,
  type WalletMethod,
} from '../utils/paymentAppLinks';
import { useLanguage } from '../context/LanguageContext';
import { Modal } from './Modal';

type QrMethod = WalletMethod;

const MAX_QR_DATA_URL_LENGTH = 290_000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

interface QrMethodMeta {
  id: QrMethod;
  bnLabel: string;
  shortBn: string;
  enLabel: string;
  badgeClass: string;
  launchBtnClass: string;
  numberUnderlineClass: string;
  borderAccentClass: string;
  downloadName: string;
}

const METHOD_META: Record<QrMethod, QrMethodMeta> = {
  bkash: {
    id: 'bkash',
    bnLabel: 'বিকাশ (bKash)',
    shortBn: 'বিকাশ',
    enLabel: 'bKash',
    badgeClass: 'bg-[#E2136E] text-white',
    launchBtnClass: 'bg-[#E2136E] text-white hover:bg-[#C2105E]',
    numberUnderlineClass: 'decoration-[#E2136E]/75 hover:decoration-[#E2136E]',
    borderAccentClass: 'border-[#E2136E]/35',
    downloadName: 'daktar-bazar-bkash-qr',
  },
  nagad: {
    id: 'nagad',
    bnLabel: 'নগদ (Nagad)',
    shortBn: 'নগদ',
    enLabel: 'Nagad',
    badgeClass: 'bg-[#D97706] text-white',
    launchBtnClass: 'bg-[#C26700] text-white hover:bg-[#A65700]',
    numberUnderlineClass: 'decoration-[#D97706]/75 hover:decoration-[#D97706]',
    borderAccentClass: 'border-[#F7941D]/45',
    downloadName: 'daktar-bazar-nagad-qr',
  },
};

function getDownloadFilename(method: QrMethod, dataUrl: string): string {
  const base = METHOD_META[method].downloadName;
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return `${base}.jpg`;
  }
  if (dataUrl.startsWith('data:image/webp')) {
    return `${base}.webp`;
  }
  return `${base}.png`;
}

/**
 * Resize a QR image while strictly preserving aspect ratio and adding a white quiet zone
 * so bKash/Nagad camera scanners can decode it reliably on any screen or theme.
 */
async function prepareQrImageDataUrl(file: File): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('শুধু JPG, PNG অথবা WebP ছবি আপলোড করুন।');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('ছবির আকার অনেক বড় (সর্বোচ্চ ১০ এমবি)।');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('সঠিক QR ছবি নির্বাচন করুন।'));
    image.src = rawDataUrl;
  });

  const maxSides = [600, 520, 440, 380];
  for (const maxSide of maxSides) {
    const padding = Math.round(maxSide * 0.04);
    const avail = maxSide - padding * 2;
    const scale = Math.min(avail / img.width, avail / img.height, 1);
    const drawW = Math.max(1, Math.round(img.width * scale));
    const drawH = Math.max(1, Math.round(img.height * scale));
    const canvasW = drawW + padding * 2;
    const canvasH = drawH + padding * 2;

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ব্রাউজারে ছবি প্রসেস করা যায়নি।');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, padding, padding, drawW, drawH);

    // Prefer lossless PNG first so QR module edges stay razor-sharp
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= MAX_QR_DATA_URL_LENGTH) {
      return pngUrl;
    }

    const jpgHigh = canvas.toDataURL('image/jpeg', 0.9);
    if (jpgHigh.length <= MAX_QR_DATA_URL_LENGTH) {
      return jpgHigh;
    }

    const jpgMed = canvas.toDataURL('image/jpeg', 0.8);
    if (jpgMed.length <= MAX_QR_DATA_URL_LENGTH) {
      return jpgMed;
    }
  }

  throw new Error('QR ছবিটি বেশি বড়। অনুগ্রহ করে পরিষ্কার ও ছোট আকারের ছবি দিন।');
}

interface QrZoomModalProps {
  open: boolean;
  onClose: () => void;
  method: QrMethod | null;
  qrUrl: string;
  number?: string;
}

function copyTextFallback(text: string): boolean {
  if (!text || typeof document === 'undefined' || !document.body) return false;
  let textarea: HTMLTextAreaElement | null = null;
  try {
    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.fontSize = '16px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    try {
      textarea.focus({ preventScroll: true });
    } catch {
      textarea.focus();
    }
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

function copyTextSafely(text: string): Promise<boolean> {
  if (!text) return Promise.resolve(false);
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => copyTextFallback(text));
  }
  return Promise.resolve(copyTextFallback(text));
}

function copyBeforeAppLaunch(text: string): void {
  if (!text) return;
  // Run synchronous fallback first so Android app switching never cancels the copy
  const copiedSync = copyTextFallback(text);
  if (!copiedSync && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(text).catch(() => {});
  }
}

function QrZoomModal({ open, onClose, method, qrUrl, number }: QrZoomModalProps) {
  const { isEn } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [openingHint, setOpeningHint] = useState(false);

  if (!method || !qrUrl) return null;
  const meta = METHOD_META[method];
  const label = isEn ? meta.enLabel : meta.bnLabel;
  const cleanNumber = normalizeWalletNumber(number || '');
  const appLinks = getWalletAppLinks(method);

  async function handleCopy() {
    if (!cleanNumber) return;
    const ok = await copyTextSafely(cleanNumber);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleLaunchApp() {
    if (cleanNumber) {
      copyBeforeAppLaunch(cleanNumber);
    }
    setOpeningHint(true);
    window.setTimeout(() => setOpeningHint(false), 4000);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEn ? `${label} QR Code` : `${label} QR কোড`}
      subtitle={
        isEn
          ? 'Scan directly from another phone or download to scan from gallery.'
          : 'অন্য ফোন দিয়ে সরাসরি স্ক্যান করুন অথবা ডাউনলোড করে অ্যাপের গ্যালারি থেকে স্ক্যান করুন।'
      }
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4 text-center">
        <div className="mx-auto inline-flex max-w-full items-center justify-center rounded-2xl border border-[#DFD3C1] bg-white p-4 shadow-sm qr-white-surface">
          <img
            src={qrUrl}
            alt={`${label} QR Code`}
            className="max-h-[340px] w-full max-w-[320px] object-contain"
          />
        </div>

        {number ? (
          <div className="space-y-2 rounded-xl border border-[#E7D9C6] bg-[#FAF4EA] px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="font-medium text-[#5F4B43]">
                {isEn ? 'Tap number to open app:' : 'নাম্বারে ক্লিক করলে অ্যাপে যাবে:'}
              </span>
              <a
                href={appLinks.primaryHref}
                target={appLinks.openInNewTab ? '_blank' : undefined}
                rel={appLinks.openInNewTab ? 'noopener noreferrer' : undefined}
                onClick={handleLaunchApp}
                className={`inline-flex items-center gap-1 font-mono font-bold text-[#2B1B1C] underline decoration-2 underline-offset-4 tabular-nums transition-opacity hover:opacity-80 ${meta.numberUnderlineClass}`}
                aria-label={
                  isEn
                    ? `Copy ${cleanNumber} and open ${meta.enLabel}`
                    : `${toBanglaDigits(cleanNumber)} কপি করে ${meta.shortBn} অ্যাপে যান`
                }
              >
                <span>{isEn ? cleanNumber || number : toBanglaDigits(cleanNumber || number)}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DFD3C1] bg-white px-2.5 py-1 text-xs font-semibold text-[#3D2A29] transition-colors hover:bg-[#F3EADD]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#1B6B4A]" />
                    <span>{isEn ? 'Copied' : 'কপি হয়েছে'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Copy' : 'কপি'}</span>
                  </>
                )}
              </button>
            </div>
            {openingHint ? (
              <p className="text-xs font-semibold text-[#145338]">
                {isEn
                  ? `Number copied! Opening ${meta.enLabel}...`
                  : `নাম্বার কপি হয়েছে! ${meta.shortBn} অ্যাপ খুলছে — Paste করে টাকা পাঠান।`}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <a
            href={appLinks.primaryHref}
            target={appLinks.openInNewTab ? '_blank' : undefined}
            rel={appLinks.openInNewTab ? 'noopener noreferrer' : undefined}
            onClick={handleLaunchApp}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${meta.launchBtnClass}`}
          >
            <ExternalLink className="h-4 w-4" />
            <span>{isEn ? `Open ${meta.enLabel}` : `${meta.shortBn} অ্যাপে যান`}</span>
          </a>
          <a
            href={qrUrl}
            download={getDownloadFilename(method, qrUrl)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#7D1D23] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#64151B]"
          >
            <Download className="h-4 w-4" />
            <span>{isEn ? 'Download QR' : 'QR ডাউনলোড'}</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center rounded-lg border border-[#DFD3C1] px-4 py-2 text-sm font-medium text-[#4E3A32] hover:bg-[#F3EADD]"
          >
            {isEn ? 'Close' : 'বন্ধ করুন'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

interface AdminPaymentQrCardProps {
  token: string;
  bkashNumber?: string;
  nagadNumber?: string;
  bkashQr?: string;
  nagadQr?: string;
  onUpdated: () => Promise<void>;
  onNotify: (text: string, tone?: 'ok' | 'err') => void;
}

export function AdminPaymentQrCard({
  token,
  bkashNumber,
  nagadNumber,
  bkashQr,
  nagadQr,
  onUpdated,
  onNotify,
}: AdminPaymentQrCardProps) {
  const { isEn } = useLanguage();
  const [busyMethod, setBusyMethod] = useState<QrMethod | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<QrMethod | null>(null);
  const [zoomMethod, setZoomMethod] = useState<QrMethod | null>(null);
  const [copiedMethod, setCopiedMethod] = useState<QrMethod | null>(null);
  const [errorByMethod, setErrorByMethod] = useState<Partial<Record<QrMethod, string>>>({});
  const bkashInputRef = useRef<HTMLInputElement | null>(null);
  const nagadInputRef = useRef<HTMLInputElement | null>(null);

  const items: Array<{ method: QrMethod; number?: string; qrUrl: string; inputRef: React.RefObject<HTMLInputElement | null> }> = [
    { method: 'bkash', number: bkashNumber, qrUrl: bkashQr || '', inputRef: bkashInputRef },
    { method: 'nagad', number: nagadNumber, qrUrl: nagadQr || '', inputRef: nagadInputRef },
  ];

  async function handleFileSelected(method: QrMethod, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorByMethod((prev) => ({ ...prev, [method]: undefined }));
    setBusyMethod(method);
    try {
      const qrData = await prepareQrImageDataUrl(file);
      await apiFetch('/api/admin/payment-qr', {
        method: 'POST',
        token,
        body: { method, qrData },
      });
      await onUpdated();
      const label = method === 'bkash' ? 'বিকাশ' : 'নগদ';
      onNotify(
        isEn
          ? `${method === 'bkash' ? 'bKash' : 'Nagad'} QR code saved successfully.`
          : `${label} QR কোড সফলভাবে সংরক্ষণ হয়েছে।`,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not upload QR code.'
            : 'QR কোড আপলোড করা যায়নি।';
      setErrorByMethod((prev) => ({ ...prev, [method]: msg }));
      onNotify(msg, 'err');
    } finally {
      setBusyMethod(null);
    }
  }

  async function handleRemove(method: QrMethod) {
    setErrorByMethod((prev) => ({ ...prev, [method]: undefined }));
    setBusyMethod(method);
    try {
      await apiFetch('/api/admin/payment-qr', {
        method: 'POST',
        token,
        body: { method, qrData: '' },
      });
      setConfirmRemove(null);
      await onUpdated();
      const label = method === 'bkash' ? 'বিকাশ' : 'নগদ';
      onNotify(
        isEn
          ? `${method === 'bkash' ? 'bKash' : 'Nagad'} QR code removed.`
          : `${label} QR কোড মুছে ফেলা হয়েছে।`,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not remove QR code.'
            : 'QR কোড মুছা যায়নি।';
      setErrorByMethod((prev) => ({ ...prev, [method]: msg }));
      onNotify(msg, 'err');
    } finally {
      setBusyMethod(null);
    }
  }

  const zoomItem = zoomMethod ? items.find((i) => i.method === zoomMethod) : null;

  return (
    <section className="rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#2B1B1C]">
            {isEn ? 'bKash & Nagad QR Codes' : 'বিকাশ ও নগদ QR কোড'}
          </h2>
          <p className="mt-1 text-sm text-[#6D5B54]">
            {isEn
              ? 'Upload your bKash and Nagad QR screenshots here. Tenants will see them on their shop page and inside the rent payment modal.'
              : 'এখানে আপনার বিকাশ ও নগদ অ্যাপের QR কোডের ছবি আপলোড করুন। দোকানদাররা ভাড়া পরিশোধ করার সময় সরাসরি স্ক্যান বা ডাউনলোড করতে পারবেন।'}
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
        {items.map(({ method, number, qrUrl, inputRef }) => {
          const meta = METHOD_META[method];
          const label = isEn ? meta.enLabel : meta.bnLabel;
          const isBusy = busyMethod === method;
          const err = errorByMethod[method];
          const isConfirming = confirmRemove === method;

          return (
            <div
              key={method}
              className={`flex flex-col justify-between rounded-xl border bg-white p-4 ${meta.borderAccentClass}`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold ${meta.badgeClass}`}
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </span>
                  {number ? (
                    <div className="flex items-center gap-1.5">
                      <a
                        href={getWalletAppLinks(method).primaryHref}
                        target={getWalletAppLinks(method).openInNewTab ? '_blank' : undefined}
                        rel={getWalletAppLinks(method).openInNewTab ? 'noopener noreferrer' : undefined}
                        onClick={() => {
                          const clean = normalizeWalletNumber(number);
                          copyBeforeAppLaunch(clean);
                          onNotify(
                            isEn
                              ? `Number copied! Opening ${meta.enLabel}...`
                              : `নাম্বার কপি হয়েছে! ${meta.shortBn} অ্যাপ খুলছে।`,
                          );
                        }}
                        className={`inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#4E3A32] underline decoration-1 underline-offset-2 tabular-nums transition-opacity hover:opacity-80 ${meta.numberUnderlineClass}`}
                        title={
                          isEn
                            ? `Click to copy & open ${meta.enLabel}`
                            : `ক্লিক করলে কপি হয়ে ${meta.shortBn} অ্যাপে নিয়ে যাবে`
                        }
                        aria-label={
                          isEn
                            ? `Open ${meta.enLabel} with number ${normalizeWalletNumber(number) || number}`
                            : `${toBanglaDigits(normalizeWalletNumber(number) || number)} কপি করে ${meta.shortBn} অ্যাপে যান`
                        }
                      >
                        <span>{isEn ? number : toBanglaDigits(number)}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          const clean = normalizeWalletNumber(number);
                          const ok = await copyTextSafely(clean);
                          if (ok) {
                            setCopiedMethod(method);
                            window.setTimeout(() => {
                              setCopiedMethod((curr) => (curr === method ? null : curr));
                            }, 2000);
                            onNotify(
                              isEn
                                ? `${meta.enLabel} number copied.`
                                : `${meta.shortBn} নাম্বার কপি হয়েছে।`,
                            );
                          }
                        }}
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#DFD3C1] bg-[#FAF4EA] text-[#3D2A29] transition-colors hover:bg-[#EFE6D8]"
                        title={isEn ? 'Copy number' : 'নাম্বার কপি করুন'}
                        aria-label={isEn ? `Copy ${label} number` : `${label} নাম্বার কপি করুন`}
                      >
                        {copiedMethod === method ? (
                          <Check className="h-3 w-3 text-[#1B6B4A]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  ) : (
                    <span className="font-mono text-xs text-[#6D5B54] tabular-nums">
                      {isEn ? 'No number set' : 'নাম্বার দেওয়া হয়নি'}
                    </span>
                  )}
                </div>

                <div className="mt-4 flex justify-center">
                  {qrUrl ? (
                    <button
                      type="button"
                      onClick={() => setZoomMethod(method)}
                      className="group relative flex h-44 w-44 items-center justify-center overflow-hidden rounded-xl border border-[#DFD3C1] bg-white p-2.5 transition-shadow hover:shadow-md qr-white-surface"
                      title={isEn ? 'View larger QR' : 'বড় করে দেখুন'}
                    >
                      <img
                        src={qrUrl}
                        alt={`${label} QR Code`}
                        className="h-full w-full object-contain"
                      />
                    </button>
                  ) : (
                    <div className="flex h-44 w-44 flex-col items-center justify-center rounded-xl border border-dashed border-[#DFD3C1] bg-[#FAF4EA] px-3 text-center text-[#78645B]">
                      <QrCode className="h-9 w-9 opacity-60" />
                      <span className="mt-2 text-xs font-medium">
                        {isEn ? 'No QR uploaded yet' : 'এখনো QR আপলোড হয়নি'}
                      </span>
                    </div>
                  )}
                </div>

                {err ? (
                  <p className="mt-3 rounded-lg border border-[#EAC5C5] bg-[#FCEAEA] px-3 py-2 text-xs font-medium text-[#B4232A]">
                    {err}
                  </p>
                ) : null}
              </div>

              <div className="mt-4 space-y-2">
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleFileSelected(method, e)}
                  className="hidden"
                />

                {isConfirming ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#EAC5C5] bg-[#FCEAEA] px-3 py-2">
                    <span className="text-xs font-medium text-[#B4232A]">
                      {isEn ? 'Remove this QR?' : 'QR কোডটি মুছবেন?'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRemove(method)}
                        className="rounded-md bg-[#B4232A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#911B21] disabled:opacity-60"
                      >
                        {isBusy ? '...' : isEn ? 'Yes' : 'হ্যাঁ'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmRemove(null)}
                        className="rounded-md border border-[#DFD3C1] bg-white px-2.5 py-1 text-xs font-medium text-[#4E3A32]"
                      >
                        {isEn ? 'Cancel' : 'না'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => inputRef.current?.click()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#7D1D23] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#64151B] disabled:opacity-60"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {isBusy
                          ? isEn
                            ? 'Saving...'
                            : 'সংরক্ষণ হচ্ছে...'
                          : qrUrl
                            ? isEn
                              ? 'Replace QR'
                              : 'QR পরিবর্তন'
                            : isEn
                              ? 'Upload QR'
                              : 'QR ছবি আপলোড'}
                      </span>
                    </button>

                    {qrUrl ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setZoomMethod(method)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#DFD3C1] px-3 py-2 text-xs font-medium text-[#4E3A32] hover:bg-[#F3EADD]"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span>{isEn ? 'Zoom' : 'বড় করে দেখুন'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmRemove(method)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#EAC5C5] px-3 py-2 text-xs font-medium text-[#B4232A] hover:bg-[#FCEAEA]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{isEn ? 'Remove' : 'মুছুন'}</span>
                        </button>
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <QrZoomModal
        open={Boolean(zoomItem?.qrUrl)}
        onClose={() => setZoomMethod(null)}
        method={zoomItem?.method ?? null}
        qrUrl={zoomItem?.qrUrl ?? ''}
        number={zoomItem?.number}
      />
    </section>
  );
}

interface TenantPaymentQrDisplayProps {
  bkashNumber?: string;
  nagadNumber?: string;
  bkashQr?: string;
  nagadQr?: string;
  onlyMethod?: 'bkash' | 'nagad';
  compact?: boolean;
}

export function TenantPaymentQrDisplay({
  bkashNumber,
  nagadNumber,
  bkashQr,
  nagadQr,
  onlyMethod,
  compact = false,
}: TenantPaymentQrDisplayProps) {
  const { isEn } = useLanguage();
  const [copiedMethod, setCopiedMethod] = useState<QrMethod | null>(null);
  const [launchedMethod, setLaunchedMethod] = useState<QrMethod | null>(null);
  const [zoomMethod, setZoomMethod] = useState<QrMethod | null>(null);

  const allItems: Array<{ method: QrMethod; number: string; qrUrl: string }> = [
    { method: 'bkash', number: bkashNumber || '', qrUrl: bkashQr || '' },
    { method: 'nagad', number: nagadNumber || '', qrUrl: nagadQr || '' },
  ];

  const visibleItems = allItems.filter((item) => {
    if (onlyMethod && item.method !== onlyMethod) return false;
    return true;
  });

  if (visibleItems.length === 0) return null;

  async function handleCopyNumber(method: QrMethod, number: string) {
    const clean = normalizeWalletNumber(number);
    if (!clean) return;
    const ok = await copyTextSafely(clean);
    if (ok) {
      setCopiedMethod(method);
      window.setTimeout(() => {
        setCopiedMethod((curr) => (curr === method ? null : curr));
      }, 2200);
    }
  }

  function handleLaunchApp(method: QrMethod, number: string) {
    const clean = normalizeWalletNumber(number);
    if (clean) {
      copyBeforeAppLaunch(clean);
    }
    setLaunchedMethod(method);
    window.setTimeout(() => {
      setLaunchedMethod((curr) => (curr === method ? null : curr));
    }, 4500);
  }

  const zoomItem = zoomMethod ? visibleItems.find((i) => i.method === zoomMethod) : null;
  const hasAnyQr = visibleItems.some((i) => Boolean(i.qrUrl));

  return (
    <div
      className={
        compact
          ? 'rounded-xl border border-[#E7D9C6] bg-[#FAF4EA] p-3.5'
          : 'rounded-2xl border border-[#E7D9C6] bg-[#F5EDE1] p-5'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="h-4 w-4 shrink-0 text-[#7D1D23]" />
          <h3 className={compact ? 'text-xs font-semibold text-[#2B1B1C]' : 'text-sm font-bold text-[#2B1B1C]'}>
            {isEn
              ? 'Send Rent — Payment Numbers & QR Scan'
              : 'ভাড়া পাঠানোর বিকাশ / নগদ নাম্বার ও QR কোড'}
          </h3>
        </div>
        {hasAnyQr ? (
          <span className="text-[11px] font-medium text-[#6D5B54]">
            {isEn
              ? 'Tap number to open app or scan QR'
              : 'নাম্বারে ক্লিক করলে অ্যাপে যাবে অথবা QR স্ক্যান করুন'}
          </span>
        ) : null}
      </div>

      <div
        className={`mt-3.5 grid gap-3.5 ${
          visibleItems.length > 1 ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {visibleItems.map(({ method, number, qrUrl }) => {
          const meta = METHOD_META[method];
          const label = isEn ? meta.enLabel : meta.bnLabel;
          const isCopied = copiedMethod === method;
          const isLaunched = launchedMethod === method;
          const cleanNumber = normalizeWalletNumber(number);
          const appLinks = getWalletAppLinks(method);

          return (
            <div
              key={method}
              className={`rounded-xl border-2 bg-white p-4 ${meta.borderAccentClass}`}
            >
              <div className="space-y-3">
                {/* Top row: Brand badge & instruction on left, QR code + clickable number directly underneath on right */}
                <div className="flex items-start justify-between gap-3 sm:gap-4">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-bold ${meta.badgeClass}`}
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </span>
                    </div>

                    <p className="text-[12px] leading-relaxed text-[#5F4B43]">
                      {isEn
                        ? `Scan the QR code or tap the number below the QR to open ${meta.enLabel}.`
                        : `QR স্ক্যান করুন অথবা QR-এর নিচের নাম্বারে ক্লিক করে সরাসরি ${meta.shortBn} অ্যাপে যান।`}
                    </p>

                    {number ? (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyNumber(method, number)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DFD3C1] bg-[#FAF4EA] px-2.5 py-1 text-[11px] font-semibold text-[#3D2A29] transition-colors hover:bg-[#EFE6D8]"
                          aria-label={isEn ? `Copy ${label} number` : `${label} নাম্বার কপি করুন`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3 w-3 text-[#1B6B4A]" />
                              <span>{isEn ? 'Copied' : 'কপি হয়েছে'}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>{isEn ? 'Copy Number' : 'নাম্বার কপি'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-[#78645B]">
                        {isEn
                          ? 'Not added yet by market owner.'
                          : 'মালিক এখনো নাম্বার যুক্ত করেননি।'}
                      </p>
                    )}
                  </div>

                  {/* Right column: QR code box with clickable number directly underneath it */}
                  <div className="flex shrink-0 flex-col items-center gap-2">
                    {qrUrl ? (
                      <button
                        type="button"
                        onClick={() => setZoomMethod(method)}
                        className={`overflow-hidden rounded-xl border border-[#DFD3C1] bg-white p-1.5 shadow-sm transition-shadow hover:shadow-md qr-white-surface ${
                          compact ? 'h-24 w-24' : 'h-28 w-28 sm:h-32 sm:w-32'
                        }`}
                        title={isEn ? 'Tap to enlarge QR' : 'বড় করে দেখতে ক্লিক করুন'}
                      >
                        <img
                          src={qrUrl}
                          alt={`${label} QR Code`}
                          className="h-full w-full object-contain"
                        />
                      </button>
                    ) : (
                      <div
                        className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-[#DFD3C1] bg-[#FAF4EA] px-2 text-center text-[#78645B] ${
                          compact ? 'h-24 w-24' : 'h-28 w-28 sm:h-32 sm:w-32'
                        }`}
                      >
                        <QrCode className="h-7 w-7 opacity-55" />
                        <span className="mt-1.5 text-[10.5px] font-medium leading-tight">
                          {isEn ? 'QR not set' : 'QR এখনো যুক্ত হয়নি'}
                        </span>
                      </div>
                    )}

                    {number ? (
                      <a
                        href={appLinks.primaryHref}
                        target={appLinks.openInNewTab ? '_blank' : undefined}
                        rel={appLinks.openInNewTab ? 'noopener noreferrer' : undefined}
                        onClick={() => handleLaunchApp(method, number)}
                        className={`inline-flex max-w-full items-center justify-center gap-1 rounded-lg bg-[#FAF4EA] px-2.5 py-1.5 font-mono text-[13.5px] font-bold text-[#2B1B1C] underline decoration-2 underline-offset-4 tabular-nums transition-opacity hover:opacity-80 sm:text-[15px] ${meta.numberUnderlineClass}`}
                        title={
                          isEn
                            ? `Click to copy & open ${meta.enLabel}`
                            : `ক্লিক করলে কপি হয়ে ${meta.shortBn} অ্যাপে নিয়ে যাবে`
                        }
                        aria-label={
                          isEn
                            ? `Open ${meta.enLabel} with number ${cleanNumber || number}`
                            : `${toBanglaDigits(cleanNumber || number)} কপি করে ${meta.shortBn} অ্যাপে যান`
                        }
                      >
                        <span>{isEn ? cleanNumber || number : toBanglaDigits(cleanNumber || number)}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" />
                      </a>
                    ) : null}
                  </div>
                </div>

                {isLaunched ? (
                  <p className="rounded-lg border border-[#BBD9C7] bg-[#EDF7F1] px-3 py-1.5 text-xs font-semibold text-[#145338]">
                    {isEn
                      ? `Number copied! Opening ${meta.enLabel} — paste the number to send rent.`
                      : `নাম্বার কপি হয়েছে! ${meta.shortBn} অ্যাপ খুলছে — Paste করে টাকা পাঠান।`}
                  </p>
                ) : null}

                {/* Full-width action bar underneath for effortless tapping on mobile */}
                {number || qrUrl ? (
                  <div className="space-y-2 border-t border-[#EFE6D8] pt-3">
                    <p className="text-[11.5px] leading-snug text-[#5F4B43]">
                      {qrUrl
                        ? isEn
                          ? `Scan the QR in ${meta.enLabel} or tap the number above, then enter TrxID.`
                          : `পাশের QR স্ক্যান করুন অথবা ${meta.shortBn} নাম্বারে ক্লিক করে টাকা পাঠিয়ে TrxID দিন।`
                        : isEn
                          ? `QR code has not been uploaded yet. Tap the number above to open ${meta.enLabel}.`
                          : `QR এখনো যুক্ত হয়নি। নাম্বারে ক্লিক করে ${meta.shortBn} অ্যাপে টাকা পাঠিয়ে TrxID দিন।`}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {number ? (
                        <>
                          <a
                            href={appLinks.primaryHref}
                            target={appLinks.openInNewTab ? '_blank' : undefined}
                            rel={appLinks.openInNewTab ? 'noopener noreferrer' : undefined}
                            onClick={() => handleLaunchApp(method, number)}
                            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${meta.launchBtnClass}`}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>
                              {isEn ? `Open ${meta.enLabel}` : `${meta.shortBn} অ্যাপে যান`}
                            </span>
                          </a>
                          <a
                            href={appLinks.ussdDialHref}
                            onClick={() => copyBeforeAppLaunch(cleanNumber)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DFD3C1] bg-[#FAF4EA] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#3D2A29] transition-colors hover:bg-[#EFE6D8] whitespace-nowrap"
                          >
                            <Phone className="h-3 w-3" />
                            <span className="font-mono tabular-nums">
                              {isEn ? appLinks.ussdCode : toBanglaDigits(appLinks.ussdCode)}
                            </span>
                          </a>
                        </>
                      ) : null}
                      {qrUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setZoomMethod(method)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DFD3C1] bg-[#FAF4EA] px-2.5 py-1.5 text-xs font-semibold text-[#3D2A29] hover:bg-[#EFE6D8] whitespace-nowrap"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                            <span>{isEn ? 'Zoom' : 'বড় করে দেখুন'}</span>
                          </button>
                          <a
                            href={qrUrl}
                            download={getDownloadFilename(method, qrUrl)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#7D1D23] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#64151B] whitespace-nowrap"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>{isEn ? 'Download' : 'ডাউনলোড'}</span>
                          </a>
                        </>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <QrZoomModal
        open={Boolean(zoomItem?.qrUrl)}
        onClose={() => setZoomMethod(null)}
        method={zoomItem?.method ?? null}
        qrUrl={zoomItem?.qrUrl ?? ''}
        number={zoomItem?.number}
      />
    </div>
  );
}
