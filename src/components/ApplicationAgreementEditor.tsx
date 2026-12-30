import React, { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  FileText,
  Plus,
  RotateCcw,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import type { ApplicationAgreement, HadithItem, MarketSettings } from '../types/domain';
import {
  MAX_HADITH_ITEMS,
  MAX_PLEDGE_LINES,
  MAX_RULES,
  cloneDefaultAgreement,
  normalizeApplicationAgreement,
} from '../utils/agreementConfig';
import { apiFetch } from '../utils/api';
import { useLanguage } from '../context/LanguageContext';
import { isOfflineLikeError } from '../utils/offlineCache';
import {
  AGREEMENT_DRAFT_KEY,
  clearLocalDraft,
  loadLocalDraft,
  recordAgreementEdit,
  saveLocalDraft,
} from '../utils/persistentEdits';

interface ApplicationAgreementEditorProps {
  token: string;
  agreement?: ApplicationAgreement;
  onSaved: () => Promise<void>;
  onNotify: (text: string, tone?: 'ok' | 'err') => void;
}

const PLEDGE_BORDER_CLASSES = [
  'pledge-line-1',
  'pledge-line-2',
  'pledge-line-3',
  'pledge-line-4',
];

export function ApplicationAgreementEditor({
  token,
  agreement,
  onSaved,
  onNotify,
}: ApplicationAgreementEditorProps) {
  const { isEn } = useLanguage();
  const [editLang, setEditLang] = useState<'bn' | 'en'>(isEn ? 'en' : 'bn');
  const [draft, setDraft] = useState<ApplicationAgreement>(() => {
    const savedDraft = loadLocalDraft<ApplicationAgreement>(AGREEMENT_DRAFT_KEY);
    return savedDraft ? normalizeApplicationAgreement(savedDraft) : normalizeApplicationAgreement(agreement);
  });
  const [isDirty, setIsDirty] = useState<boolean>(() =>
    Boolean(loadLocalDraft<ApplicationAgreement>(AGREEMENT_DRAFT_KEY)),
  );
  const [saving, setSaving] = useState(false);
  const lastSyncedJsonRef = useRef<string>(
    JSON.stringify(normalizeApplicationAgreement(agreement)),
  );

  useEffect(() => {
    const normalized = normalizeApplicationAgreement(agreement);
    const nextJson = JSON.stringify(normalized);
    if (isDirty) return;
    if (nextJson !== lastSyncedJsonRef.current) {
      lastSyncedJsonRef.current = nextJson;
      setDraft(normalized);
    }
  }, [agreement, isDirty]);

  useEffect(() => {
    if (isDirty) {
      saveLocalDraft(AGREEMENT_DRAFT_KEY, draft);
    }
  }, [draft, isDirty]);

  const isBnTab = editLang === 'bn';

  const pledgeLines = isBnTab ? draft.pledgeLinesBn : draft.pledgeLinesEn;
  const rules = isBnTab ? draft.rulesBn : draft.rulesEn;
  const hadiths = isBnTab ? draft.hadithsBn : draft.hadithsEn;

  function updatePledgeLine(index: number, value: string) {
    setIsDirty(true);
    setDraft((prev) => {
      const key = isBnTab ? 'pledgeLinesBn' : 'pledgeLinesEn';
      const next = [...prev[key]];
      next[index] = value;
      return { ...prev, [key]: next };
    });
  }

  function addPledgeLine() {
    setIsDirty(true);
    setDraft((prev) => {
      const key = isBnTab ? 'pledgeLinesBn' : 'pledgeLinesEn';
      if (prev[key].length >= MAX_PLEDGE_LINES) return prev;
      return { ...prev, [key]: [...prev[key], ''] };
    });
  }

  function removePledgeLine(index: number) {
    setIsDirty(true);
    setDraft((prev) => {
      const key = isBnTab ? 'pledgeLinesBn' : 'pledgeLinesEn';
      if (prev[key].length <= 1) return prev;
      return { ...prev, [key]: prev[key].filter((_, i) => i !== index) };
    });
  }

  function updateRule(index: number, value: string) {
    setIsDirty(true);
    setDraft((prev) => {
      const key = isBnTab ? 'rulesBn' : 'rulesEn';
      const next = [...prev[key]];
      next[index] = value;
      return { ...prev, [key]: next };
    });
  }

  function addRule() {
    setIsDirty(true);
    setDraft((prev) => {
      const key = isBnTab ? 'rulesBn' : 'rulesEn';
      if (prev[key].length >= MAX_RULES) return prev;
      return { ...prev, [key]: [...prev[key], ''] };
    });
  }

  function removeRule(index: number) {
    setIsDirty(true);
    setDraft((prev) => {
      const key = isBnTab ? 'rulesBn' : 'rulesEn';
      if (prev[key].length <= 1) return prev;
      return { ...prev, [key]: prev[key].filter((_, i) => i !== index) };
    });
  }

  function updateHadith(index: number, field: keyof HadithItem, value: string) {
    setIsDirty(true);
    setDraft((prev) => {
      const key = isBnTab ? 'hadithsBn' : 'hadithsEn';
      const next = prev[key].map((item, i) =>
        i === index ? { ...item, [field]: value } : item,
      );
      return { ...prev, [key]: next };
    });
  }

  function addHadith() {
    setIsDirty(true);
    setDraft((prev) => {
      const key = isBnTab ? 'hadithsBn' : 'hadithsEn';
      if (prev[key].length >= MAX_HADITH_ITEMS) return prev;
      return { ...prev, [key]: [...prev[key], { quote: '', reference: '' }] };
    });
  }

  function removeHadith(index: number) {
    setIsDirty(true);
    setDraft((prev) => {
      const key = isBnTab ? 'hadithsBn' : 'hadithsEn';
      if (prev[key].length <= 1) return prev;
      return { ...prev, [key]: prev[key].filter((_, i) => i !== index) };
    });
  }

  function handleRestoreDefaults() {
    setIsDirty(true);
    setDraft(cloneDefaultAgreement());
    onNotify(
      isEn
        ? 'Default text restored in editor. Click Save to apply.'
        : 'ডিফল্ট লেখা লোড হয়েছে। কার্যকর করতে "সংরক্ষণ করুন" বাটনে চাপ দিন।',
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const normalizedDraft = normalizeApplicationAgreement(draft);
    setSaving(true);
    try {
      const res = await apiFetch<{ applicationAgreement: ApplicationAgreement; settings?: MarketSettings }>(
        '/api/admin/agreement',
        {
          method: 'PUT',
          token,
          body: { agreement: normalizedDraft },
        },
      );
      const savedNormalized = normalizeApplicationAgreement(res.applicationAgreement);
      recordAgreementEdit(savedNormalized, false, undefined, res.settings?.agreementUpdatedAt);
      clearLocalDraft(AGREEMENT_DRAFT_KEY);
      lastSyncedJsonRef.current = JSON.stringify(savedNormalized);
      setDraft(savedNormalized);
      setIsDirty(false);
      await onSaved();
      onNotify(
        isEn
          ? 'Application agreement saved successfully.'
          : 'আবেদন ও চুক্তিনামার লেখা সফলভাবে সংরক্ষণ হয়েছে।',
      );
    } catch (err) {
      if (isOfflineLikeError(err)) {
        recordAgreementEdit(normalizedDraft, true);
        clearLocalDraft(AGREEMENT_DRAFT_KEY);
        lastSyncedJsonRef.current = JSON.stringify(normalizedDraft);
        setDraft(normalizedDraft);
        setIsDirty(false);
        await onSaved();
        onNotify(
          isEn
            ? 'Saved offline — will sync automatically when back online.'
            : 'লেখা ফোনে সংরক্ষিত হয়েছে — নেট সংযোগ পেলে স্বয়ংক্রিয়ভাবে আপডেট হবে।',
        );
      } else {
        onNotify(
          err instanceof Error
            ? err.message
            : isEn
              ? 'Could not save agreement.'
              : 'লেখা সংরক্ষণ করা যায়নি।',
          'err',
        );
      }
    } finally {
      setSaving(false);
    }
  }

  const previewPledge = pledgeLines.filter((l) => l.trim().length > 0);
  const previewRules = rules.filter((r) => r.trim().length > 0);
  const previewHadiths = hadiths.filter((h) => h.quote.trim().length > 0);

  return (
    <div className="space-y-6">
      {/* Header card */}
      <section className="rounded-2xl border border-[#E8DEC9] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F9ECEC] text-[#7D1D23]">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#2B1B1C]">
                {isEn
                  ? 'Application & Agreement Text Editor'
                  : 'আবেদন ও চুক্তিনামার লেখা এডিট করুন'}
              </h2>
              <p className="mt-0.5 text-sm text-[#6D5B54]">
                {isEn
                  ? 'Edit the pledge, rules, hadith quotes, question, and confirmation message shown to new shopkeepers when they apply.'
                  : 'নতুন দোকানদার আবেদন করার সময় যে অঙ্গীকারনামা, নিয়মাবলি, হাদিস, প্রশ্ন ও জমার বার্তা দেখবে, তা এখান থেকে পরিবর্তন করুন।'}
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label={isEn ? 'Edit language' : 'সম্পাদনার ভাষা'}
            className="grid shrink-0 grid-cols-2 gap-1 rounded-xl bg-[#F1E8DA] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={editLang === 'bn'}
              onClick={() => setEditLang('bn')}
              className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                editLang === 'bn'
                  ? 'bg-white text-[#7D1D23] shadow-sm'
                  : 'text-[#6D5B54] hover:text-[#2B1B1C]'
              }`}
            >
              বাংলা লেখা
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={editLang === 'en'}
              onClick={() => setEditLang('en')}
              className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                editLang === 'en'
                  ? 'bg-white text-[#7D1D23] shadow-sm'
                  : 'text-[#6D5B54] hover:text-[#2B1B1C]'
              }`}
            >
              English Text
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Editor Form */}
        <form onSubmit={handleSave} className="space-y-5 xl:col-span-7">
          {/* 1. Ethical Pledge */}
          <section className="rounded-2xl border border-[#E8DEC9] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-[#2B1B1C]">
                  {isBnTab ? '১. অঙ্গীকারনামা (উপরের রঙিন বক্স)' : '1. Ethical Pledge Lines'}
                </h3>
                <p className="text-xs text-[#6D5B54]">
                  {isBnTab
                    ? 'হোম পেজ ও আবেদন পেজের শুরুতে যে লাইনগুলো দেখাবে।'
                    : 'Lines displayed at the top of the home and application pages.'}
                </p>
              </div>
              {pledgeLines.length < MAX_PLEDGE_LINES ? (
                <button
                  type="button"
                  onClick={addPledgeLine}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DFD3C1] bg-[#FAF4EA] px-3 py-1.5 text-xs font-semibold text-[#3D2A29] hover:bg-[#EFE7DA]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isBnTab ? 'লাইন যোগ' : 'Add line'}</span>
                </button>
              ) : null}
            </div>

            <div className="mt-3.5 space-y-2.5">
              {pledgeLines.map((line, idx) => (
                <div key={`pledge-${editLang}-${idx}`} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={line}
                    onChange={(e) => updatePledgeLine(idx, e.target.value)}
                    aria-label={isBnTab ? `অঙ্গীকারনামার লাইন ${idx + 1}` : `Pledge line ${idx + 1}`}
                    placeholder={isBnTab ? `লাইন ${idx + 1} লিখুন...` : `Enter line ${idx + 1}...`}
                    className="w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                  />
                  <button
                    type="button"
                    onClick={() => removePledgeLine(idx)}
                    disabled={pledgeLines.length <= 1}
                    aria-label={isBnTab ? `লাইন ${idx + 1} মুছুন` : `Remove pledge line ${idx + 1}`}
                    className="shrink-0 rounded-lg border border-[#E8DEC9] p-2 text-[#78645B] hover:bg-[#FCEAEA] hover:text-[#B4232A] disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Headings & Intro */}
          <section className="rounded-2xl border border-[#E8DEC9] bg-white p-5 space-y-3.5">
            <h3 className="text-base font-semibold text-[#2B1B1C]">
              {isBnTab ? '২. শিরোনাম ও ভূমিকা' : '2. Heading & Introduction'}
            </h3>
            <div>
              <label htmlFor="agr-step" className="block text-sm font-medium text-[#3D2A29]">
                {isBnTab ? 'ছোট উপ-শিরোনাম (ধাপ)' : 'Step Label'}
              </label>
              <input
                id="agr-step"
                type="text"
                value={isBnTab ? draft.stepLabelBn : draft.stepLabelEn}
                onChange={(e) => {
                  setIsDirty(true);
                  setDraft((prev) =>
                    isBnTab
                      ? { ...prev, stepLabelBn: e.target.value }
                      : { ...prev, stepLabelEn: e.target.value },
                  );
                }}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <label htmlFor="agr-heading" className="block text-sm font-medium text-[#3D2A29]">
                {isBnTab ? 'মূল শিরোনাম' : 'Main Heading'}
              </label>
              <input
                id="agr-heading"
                type="text"
                value={isBnTab ? draft.headingBn : draft.headingEn}
                onChange={(e) => {
                  setIsDirty(true);
                  setDraft((prev) =>
                    isBnTab
                      ? { ...prev, headingBn: e.target.value }
                      : { ...prev, headingEn: e.target.value },
                  );
                }}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <label htmlFor="agr-intro" className="block text-sm font-medium text-[#3D2A29]">
                {isBnTab ? 'শর্তাবলির উপরের নির্দেশনা' : 'Intro Line Before Rules'}
              </label>
              <input
                id="agr-intro"
                type="text"
                value={isBnTab ? draft.introBn : draft.introEn}
                onChange={(e) => {
                  setIsDirty(true);
                  setDraft((prev) =>
                    isBnTab
                      ? { ...prev, introBn: e.target.value }
                      : { ...prev, introEn: e.target.value },
                  );
                }}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
              />
            </div>
          </section>

          {/* 3. Rules */}
          <section className="rounded-2xl border border-[#E8DEC9] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#2B1B1C]">
                {isBnTab ? '৩. আবেদন ও ভাড়ার শর্তাবলি' : '3. Rules & Terms List'}
              </h3>
              {rules.length < MAX_RULES ? (
                <button
                  type="button"
                  onClick={addRule}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DFD3C1] bg-[#FAF4EA] px-3 py-1.5 text-xs font-semibold text-[#3D2A29] hover:bg-[#EFE7DA]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isBnTab ? 'শর্ত যোগ' : 'Add rule'}</span>
                </button>
              ) : null}
            </div>
            <div className="mt-3.5 space-y-2.5">
              {rules.map((rule, idx) => (
                <div key={`rule-${editLang}-${idx}`} className="flex items-start gap-2">
                  <span className="mt-2 w-6 shrink-0 text-right font-mono text-xs font-semibold text-[#78645B] tabular-nums">
                    {idx + 1}.
                  </span>
                  <textarea
                    rows={2}
                    value={rule}
                    onChange={(e) => updateRule(idx, e.target.value)}
                    aria-label={isBnTab ? `শর্ত ${idx + 1}` : `Rule ${idx + 1}`}
                    placeholder={isBnTab ? `শর্ত ${idx + 1} লিখুন...` : `Enter rule ${idx + 1}...`}
                    className="w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                  />
                  <button
                    type="button"
                    onClick={() => removeRule(idx)}
                    disabled={rules.length <= 1}
                    aria-label={isBnTab ? `শর্ত ${idx + 1} মুছুন` : `Remove rule ${idx + 1}`}
                    className="mt-1 shrink-0 rounded-lg border border-[#E8DEC9] p-2 text-[#78645B] hover:bg-[#FCEAEA] hover:text-[#B4232A] disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Hadith / Sayings Box */}
          <section className="rounded-2xl border border-[#E8DEC9] bg-white p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#2B1B1C]">
                {isBnTab ? '৪. হাদিস / মূল্যবান বাণী বক্স' : '4. Sayings / Hadith Box'}
              </h3>
              {hadiths.length < MAX_HADITH_ITEMS ? (
                <button
                  type="button"
                  onClick={addHadith}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DFD3C1] bg-[#FAF4EA] px-3 py-1.5 text-xs font-semibold text-[#3D2A29] hover:bg-[#EFE7DA]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isBnTab ? 'বাণী যোগ' : 'Add quote'}</span>
                </button>
              ) : null}
            </div>

            <div>
              <label htmlFor="agr-hadith-title" className="block text-sm font-medium text-[#3D2A29]">
                {isBnTab ? 'বক্সের শিরোনাম' : 'Section Title'}
              </label>
              <input
                id="agr-hadith-title"
                type="text"
                value={isBnTab ? draft.hadithTitleBn : draft.hadithTitleEn}
                onChange={(e) => {
                  setIsDirty(true);
                  setDraft((prev) =>
                    isBnTab
                      ? { ...prev, hadithTitleBn: e.target.value }
                      : { ...prev, hadithTitleEn: e.target.value },
                  );
                }}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
              />
            </div>

            <div className="space-y-3">
              {hadiths.map((item, idx) => (
                <div
                  key={`hadith-${editLang}-${idx}`}
                  className="rounded-xl border border-[#EFE6D8] bg-[#FAF4EA] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#6D5B54]">
                      {isBnTab ? `বাণী ${idx + 1}` : `Quote ${idx + 1}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeHadith(idx)}
                      disabled={hadiths.length <= 1}
                      aria-label={isBnTab ? `বাণী ${idx + 1} মুছুন` : `Remove quote ${idx + 1}`}
                      className="rounded-md p-1.5 text-[#78645B] hover:bg-[#FCEAEA] hover:text-[#B4232A] disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={item.quote}
                    onChange={(e) => updateHadith(idx, 'quote', e.target.value)}
                    aria-label={isBnTab ? `বাণী ${idx + 1} এর মূল লেখা` : `Quote ${idx + 1} text`}
                    placeholder={isBnTab ? 'বাণী লিখুন...' : 'Enter quote...'}
                    className="w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                  />
                  <input
                    type="text"
                    value={item.reference}
                    onChange={(e) => updateHadith(idx, 'reference', e.target.value)}
                    aria-label={isBnTab ? `বাণী ${idx + 1} এর রেফারেন্স` : `Quote ${idx + 1} reference`}
                    placeholder={isBnTab ? 'রেফারেন্স (যেমন: — সহিহ বুখারি)' : 'Reference (e.g. — Sahih al-Bukhari)'}
                    className="w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-1.5 text-xs text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* 5. Consent Question & Post-Submit Message */}
          <section className="rounded-2xl border border-[#E8DEC9] bg-white p-5 space-y-3.5">
            <h3 className="text-base font-semibold text-[#2B1B1C]">
              {isBnTab ? '৫. সম্মতির প্রশ্ন ও আবেদন জমার পরের বার্তা' : '5. Consent Question & Submitted Message'}
            </h3>
            <div>
              <label htmlFor="agr-question" className="block text-sm font-medium text-[#3D2A29]">
                {isBnTab ? 'হ্যাঁ / না অপশনের উপরের প্রশ্ন' : 'Yes / No Question'}
              </label>
              <input
                id="agr-question"
                type="text"
                value={isBnTab ? draft.agreeQuestionBn : draft.agreeQuestionEn}
                onChange={(e) => {
                  setIsDirty(true);
                  setDraft((prev) =>
                    isBnTab
                      ? { ...prev, agreeQuestionBn: e.target.value }
                      : { ...prev, agreeQuestionEn: e.target.value },
                  );
                }}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
              />
            </div>
            <div>
              <label htmlFor="agr-pending" className="block text-sm font-medium text-[#3D2A29]">
                {isBnTab ? 'আবেদন জমা দেওয়ার পরের বার্তা' : 'Confirmation Message After Submit'}
              </label>
              <textarea
                id="agr-pending"
                rows={3}
                value={isBnTab ? draft.pendingMessageBn : draft.pendingMessageEn}
                onChange={(e) => {
                  setIsDirty(true);
                  setDraft((prev) =>
                    isBnTab
                      ? { ...prev, pendingMessageBn: e.target.value }
                      : { ...prev, pendingMessageEn: e.target.value },
                  );
                }}
                className="mt-1 w-full rounded-lg border border-[#DFD3C1] bg-white px-3 py-2 text-sm text-[#2B1B1C] outline-none focus:border-[#7D1D23]"
              />
            </div>
          </section>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DFD3C1] bg-white px-4 py-2 text-sm font-medium text-[#4E3A32] transition-colors hover:bg-[#F3EADD]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{isEn ? 'Restore Defaults' : 'ডিফল্ট ফিরিয়ে আনুন'}</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#7D1D23] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#64151B] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>
                {saving
                  ? isEn
                    ? 'Saving...'
                    : 'সংরক্ষণ হচ্ছে...'
                  : isEn
                    ? 'Save Changes'
                    : 'পরিবর্তন সংরক্ষণ করুন'}
              </span>
            </button>
          </div>
        </form>

        {/* Live Preview */}
        <aside className="xl:col-span-5">
          <div className="sticky top-20 rounded-2xl border border-[#E8DEC9] bg-[#FFFDF9] p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between border-b border-[#EFE6D8] pb-2.5">
              <span className="text-xs font-bold uppercase tracking-wide text-[#78645B]">
                {isEn ? 'Live Preview' : 'লাইভ প্রিভিউ'} ({isBnTab ? 'বাংলা' : 'EN'})
              </span>
              <span className="text-[11px] font-medium text-[#78645B]">
                {isEn ? 'Applicant view' : 'দোকানদার যেভাবে দেখবে'}
              </span>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F9ECEC] text-[#7D1D23]">
                  <FileText className="h-4.5 w-4.5" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-[#78645B]">
                    {isBnTab ? draft.stepLabelBn : draft.stepLabelEn}
                  </div>
                  <h4 className="text-base font-bold leading-snug text-[#2B1B1C]">
                    {isBnTab ? draft.headingBn : draft.headingEn}
                  </h4>
                </div>
              </div>

              <div className="ethical-pledge-card space-y-1.5 rounded-2xl border border-[#E8DEC9] bg-[#FFFBF2] p-3 text-[13.5px] leading-snug">
                {previewPledge.map((line, i) => (
                  <p
                    key={`prev-pledge-${i}`}
                    className={`${PLEDGE_BORDER_CLASSES[i % PLEDGE_BORDER_CLASSES.length]} border-l-[3.5px] pl-2.5 font-bold`}
                  >
                    {line}
                  </p>
                ))}
              </div>

              <div className="space-y-2.5 rounded-2xl border border-[#E8DEC9] bg-[#FAF4EA] p-3 text-[13px] leading-relaxed text-[#3D2A29]">
                <p className="font-semibold text-[#7D1D23]">
                  {isBnTab ? draft.introBn : draft.introEn}
                </p>
                <ol className="list-decimal space-y-1.5 pl-5">
                  {previewRules.map((rule, i) => (
                    <li key={`prev-rule-${i}`}>{rule}</li>
                  ))}
                </ol>

                <div className="hadith-box mt-2 rounded-xl border border-[#BBD9C7] bg-[#EDF7F1] p-3 text-[12.5px] leading-relaxed">
                  <div className="hadith-title mb-2 font-bold text-[#145338]">
                    {isBnTab ? draft.hadithTitleBn : draft.hadithTitleEn}
                  </div>
                  <ul className="space-y-2">
                    {previewHadiths.map((h, i) => (
                      <li key={`prev-hadith-${i}`}>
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

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#3D2A29]">
                  {isBnTab ? draft.agreeQuestionBn : draft.agreeQuestionEn}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#1B6B4A] bg-[#EDF7F1] px-2 text-xs font-bold text-[#145338]">
                    <CheckSquare className="h-4 w-4 shrink-0 text-[#1B6B4A]" />
                    <span>{isBnTab ? 'হ্যাঁ, মানি' : 'Yes (Agree)'}</span>
                  </div>
                  <div className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#DFD3C1] bg-white px-2 text-xs font-bold text-[#4E3A32]">
                    <Square className="h-4 w-4 shrink-0 text-[#9E8B7F]" />
                    <span>{isBnTab ? 'না, মানি না' : 'No'}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#BBD9C7] bg-[#EDF7F1] p-3 text-xs leading-relaxed text-[#145338]">
                <div className="mb-0.5 font-bold">
                  {isBnTab ? 'জমার পরের বার্তা:' : 'After Submit:'}
                </div>
                <p>{isBnTab ? draft.pendingMessageBn : draft.pendingMessageEn}</p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
