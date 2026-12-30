import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Compass, Loader2, MapPin, Search } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useOverlayBackClose } from '../hooks/useAppHistory';
import {
  buildDetailedSavedLocation,
  buildSavedLocation,
  filterDistricts,
  findNearestDistrict,
  saveSavedLocation,
  type SavedLocation,
} from '../utils/bdLocations';

interface LocationPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (location: SavedLocation) => void;
}

export function LocationPickerModal({ open, onClose, onSelect }: LocationPickerModalProps) {
  const { isEn } = useLanguage();
  const [step, setStep] = useState<'choice' | 'district'>('choice');
  const [search, setSearch] = useState('');
  const [areaText, setAreaText] = useState('');
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState('');

  useOverlayBackClose(open, onClose, 'location-picker');

  useEffect(() => {
    if (open) {
      setStep('choice');
      setSearch('');
      setAreaText('');
      setDetecting(false);
      setError('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filteredDistricts = useMemo(() => filterDistricts(search), [search]);

  if (!open) return null;

  function dispatchLocationUpdated(location: SavedLocation) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('bk-location-updated', {
          detail: { location },
        }),
      );
    }
  }

  function handlePositionSuccess(position: GeolocationPosition) {
    void (async () => {
      const { latitude, longitude } = position.coords;
      const nearest = findNearestDistrict(latitude, longitude);
      let location = buildSavedLocation(nearest, 'gps', { lat: latitude, lng: longitude });

      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        try {
          const resp = await fetch(
            `/api/location/reverse?lat=${encodeURIComponent(latitude.toFixed(6))}&lng=${encodeURIComponent(longitude.toFixed(6))}`,
          );
          if (resp.ok) {
            const json = (await resp.json()) as { labelBn?: string; labelEn?: string };
            if (json.labelBn || json.labelEn) {
              location = {
                districtId: nearest.id,
                labelBn: json.labelBn || json.labelEn || location.labelBn,
                labelEn: json.labelEn || json.labelBn || location.labelEn,
                source: 'gps',
                lat: latitude,
                lng: longitude,
                updatedAt: new Date().toISOString(),
              };
            }
          }
        } catch {
          // Fall back cleanly to offline nearest district
        }
      }

      saveSavedLocation(location);
      dispatchLocationUpdated(location);
      setDetecting(false);
      onSelect(location);
      onClose();
    })();
  }

  function handleGeoError(geoErr: GeolocationPositionError) {
    setDetecting(false);
    const msg = (geoErr.message || '').toLowerCase();
    if (geoErr.code === geoErr.PERMISSION_DENIED) {
      if (msg.includes('permissions policy') || msg.includes('feature policy') || msg.includes('disabled in this document')) {
        setError(
          isEn
            ? 'GPS is blocked inside this preview frame. Open the app directly in Chrome (Published link) to allow GPS, or select your district below.'
            : 'এই প্রিভিউর ভেতরে GPS ব্লক করা আছে। সরাসরি Chrome ব্রাউজারে (Publish করা লিংকে) অ্যাপটি খুললে GPS অনুমতি চাইবে—অথবা নিচ থেকে জেলা নির্বাচন করুন।',
        );
      } else {
        setError(
          isEn
            ? 'Location is blocked in your browser. Tap the lock (🔒) icon in Chrome → Permissions → Location → Allow, turn on phone GPS, then reload.'
            : 'ব্রাউজারে লোকেশন ব্লক করা আছে। Chrome-এর ওপরের 🔒 আইকনে ট্যাপ করে Permissions → Location → Allow দিন এবং ফোনের GPS চালু করে পেজ রিলোড করুন।',
        );
      }
    } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
      setError(
        isEn
          ? 'Could not get GPS signal. Turn on Location/GPS on your phone and try again.'
          : 'ফোনের GPS সিগন্যাল পাওয়া যায়নি। ফোনের Location চালু করে আবার চেষ্টা করুন।',
      );
    } else {
      setError(
        isEn
          ? 'GPS took too long. Move closer to a window or open sky and try again, or select a district.'
          : 'GPS ধরতে সময় বেশি লাগছে। একটু খোলা জায়গায় গিয়ে আবার চেষ্টা করুন অথবা জেলা নির্বাচন করুন।',
      );
    }
  }

  function handleUseGps() {
    setError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError(
        isEn
          ? 'GPS is not supported on this device. Please select a district.'
          : 'এই ডিভাইসে জিপিএস (GPS) পাওয়া যায়নি। অনুগ্রহ করে জেলা নির্বাচন করুন।',
      );
      return;
    }

    setDetecting(true);
    // Stage 1: try precise GPS first
    navigator.geolocation.getCurrentPosition(
      handlePositionSuccess,
      (geoErr) => {
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          handleGeoError(geoErr);
          return;
        }
        // Stage 2: indoor / Android GPS timeout fallback using network/Wi-Fi location
        navigator.geolocation.getCurrentPosition(
          handlePositionSuccess,
          handleGeoError,
          {
            enableHighAccuracy: false,
            timeout: 12_000,
            maximumAge: 300_000,
          },
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 9_000,
        maximumAge: 30_000,
      },
    );
  }

  function handleSelectDistrict(districtId: string) {
    const matched = filteredDistricts.find((d) => d.id === districtId) ?? findNearestDistrict(23.8103, 90.4125);
    if (!matched) return;
    const customArea = areaText.trim();
    const location = customArea
      ? buildDetailedSavedLocation(matched, customArea, customArea, 'manual')
      : buildSavedLocation(matched, 'manual');
    saveSavedLocation(location);
    dispatchLocationUpdated(location);
    onSelect(location);
    onClose();
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-5 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Set Location' : 'অবস্থান নির্ধারণ করুন'}
    >
      <div
        className={`loc-modal-card w-full max-w-[380px] overflow-hidden rounded-3xl border shadow-2xl ${
          step === 'choice' ? 'p-6 sm:p-7' : 'flex max-h-[82vh] flex-col'
        }`}
      >
        {step === 'choice' ? (
          <div className="flex flex-col items-center">
            <h2 className="loc-modal-title text-center text-xl font-bold">
              {isEn ? 'Set Location' : 'অবস্থান নির্ধারণ করুন'}
            </h2>

            <div className="mt-6 w-full space-y-3.5">
              <button
                type="button"
                disabled={detecting}
                onClick={handleUseGps}
                className="loc-modal-gps-btn flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 py-3 text-base font-semibold shadow-sm transition-colors disabled:opacity-65"
              >
                {detecting ? (
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
                ) : (
                  <Compass className="h-5 w-5 shrink-0" />
                )}
                <span>
                  {detecting
                    ? isEn
                      ? 'Detecting GPS location...'
                      : 'জিপিএস অবস্থান খোঁজা হচ্ছে...'
                    : isEn
                      ? 'Use GPS Location'
                      : 'জিপিএস (GPS) ব্যবহার করুন'}
                </span>
              </button>

              <button
                type="button"
                disabled={detecting}
                onClick={() => {
                  setError('');
                  setStep('district');
                }}
                className="loc-modal-district-btn flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 py-3 text-base font-semibold shadow-sm transition-colors disabled:opacity-65"
              >
                <BookOpen className="h-5 w-5 shrink-0 text-[#374151]" />
                <span>{isEn ? 'Select District' : 'জেলা নির্বাচন করুন'}</span>
              </button>
            </div>

            {error ? (
              <p
                role="alert"
                className="loc-modal-error mt-4 w-full rounded-xl border px-3.5 py-2.5 text-center text-xs font-medium leading-relaxed"
              >
                {error}
              </p>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              className="loc-modal-cancel-btn mt-6 min-h-[42px] rounded-xl px-7 py-2 text-sm font-bold transition-colors"
            >
              {isEn ? 'Cancel' : 'বাতিল'}
            </button>
          </div>
        ) : (
          <>
            {/* Header & Search — matched to screenshot */}
            <div className="shrink-0 space-y-3.5 border-b border-white/10 px-5 pt-5 pb-4">
              <div className="relative flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setStep('choice');
                    setSearch('');
                    setAreaText('');
                  }}
                  aria-label={isEn ? 'Back' : 'ফিরে যান'}
                  className="absolute left-0 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#D1D5DB] hover:bg-white/10 hover:text-white"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <h2 className="loc-modal-title text-center text-lg font-bold">
                  {isEn ? 'Select District' : 'জেলা নির্বাচন করুন'}
                </h2>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isEn ? 'Search district...' : 'জেলার নাম খুঁজুন...'}
                  aria-label={isEn ? 'Search district' : 'জেলা খুঁজুন'}
                  className="loc-modal-input w-full rounded-xl border py-2.5 pl-10 pr-3 text-sm outline-none"
                />
              </div>
            </div>

            {/* Clean full-width alphabetical district list */}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {filteredDistricts.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#9CA3AF]">
                  {isEn ? 'No district found.' : 'কোনো জেলা পাওয়া যায়নি।'}
                </p>
              ) : (
                <ul className="divide-y divide-white/10">
                  {filteredDistricts.map((district) => (
                    <li key={district.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectDistrict(district.id)}
                        className="loc-modal-list-item flex w-full items-center justify-between gap-3 px-6 py-3.5 text-left text-[15px] font-medium text-white transition-colors"
                      >
                        <span className="flex items-center gap-2.5">
                          <MapPin className="h-4 w-4 shrink-0 text-[#3EC6B2]/80" />
                          <span>{isEn ? district.nameEn : district.nameBn}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Bottom Close button */}
            <div className="shrink-0 border-t border-white/10 py-3.5 text-center">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] rounded-xl px-6 py-1.5 text-sm font-semibold text-[#E5E7EB] transition-colors hover:bg-white/10"
              >
                {isEn ? 'Close' : 'বন্ধ করুন'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
