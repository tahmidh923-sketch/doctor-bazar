import type { ApplicationAgreement, HadithItem } from '../types/domain';

export const MAX_PLEDGE_LINES = 8;
export const MAX_RULES = 20;
export const MAX_HADITH_ITEMS = 10;

export const DEFAULT_APPLICATION_AGREEMENT: ApplicationAgreement = {
  pledgeLinesBn: [
    'ভেজাল নয়, বিশুদ্ধ পণ্য বিক্রি করুন।',
    'ওজনে কম নয়, পূর্ণ ওজন দিন।',
    'প্রতারণা নয়, সততার সঙ্গে ব্যবসা করুন।',
    'হালাল উপার্জনেই প্রকৃত বরকত।',
  ],
  pledgeLinesEn: [
    'Do not sell adulterated goods — sell pure products.',
    'Do not underweigh — give full weight.',
    'Do not deceive — do business with honesty.',
    'True blessing lies in halal earnings.',
  ],
  stepLabelBn: 'ধাপ ১ / ২ · নির্দেশনা ও চুক্তিনামা',
  stepLabelEn: 'Step 1 of 2 · Market Agreement',
  headingBn: 'দোকান ভাড়ার নির্দেশনা ও চুক্তিনামা',
  headingEn: 'Shop Rules & Agreement',
  introBn: 'নতুন দোকানদার হিসেবে আবেদন করার আগে নিচের শর্তগুলো মনোযোগ দিয়ে পড়ুন:',
  introEn: 'Please read all rules carefully before applying:',
  rulesBn: [
    'প্রতি মাসের ৫ তারিখের মধ্যে নিয়মিত দোকান ভাড়া পরিশোধ করে রসিদ সংগ্রহ করতে হবে।',
    'দোকানের শাটার, তালা, লাইট, ফ্যান বা ভেতরের কোনো অংশ নষ্ট হলে তার মেরামত ও খরচ দোকানদার নিজ দায়িত্বে বহন করবেন।',
    'প্রতি মাসের ব্যবহৃত বিদ্যুৎ বিল (কারেন্ট বিল) সংশ্লিষ্ট দোকানদার নিজ দায়িত্বে নির্ধারিত সময়ে পরিশোধ করবেন।',
    'দোকানের সামনে ও ভেতরে সর্বদা পরিষ্কার-পরিচ্ছন্ন রাখতে হবে এবং বন্ধের সময় শাটার, তালা ও বিদ্যুৎ সুইচ ভালোভাবে বন্ধ করতে হবে।',
    'ছাদ, দেয়াল বা মূল কাঠামোতে বড় কোনো সমস্যা দেখা দিলে সাথে সাথে বাজার কর্তৃপক্ষকে জানাতে হবে।',
    'বাজারে সকলের সাথে ভদ্র ও সৌহার্দ্যপূর্ণ আচরণ বজায় রাখতে হবে এবং চলাচলের রাস্তায় মালামাল রাখা যাবে না।',
    'এই চুক্তিনামায় সম্মতি দিয়ে ফর্ম জমা দিলে অ্যাডমিন অনুমোদনের পরই আপনার নাম্বার ও পাসওয়ার্ড দিয়ে লগইন চালু হবে।',
  ],
  rulesEn: [
    'Monthly shop rent must be paid by the 5th of every month with a proper receipt.',
    'Any damage to the shutter, lock, light, fan, or interior must be repaired by the shopkeeper at their own cost.',
    'Monthly electricity bills must be paid on time by the shopkeeper.',
    'Keep the shop clean inside and out, and lock shutters, padlocks, and switches securely when closing.',
    'Report any major structural damage (roof, wall, or foundation) to market management immediately.',
    'Maintain mutual respect and discipline; keep walkways clear of goods.',
    'Account activation requires Admin approval after verifying this agreement.',
  ],
  hadithTitleBn: 'নবীজির (ﷺ) ব্যবসা বিষয়ক মূল্যবান বাণী:',
  hadithTitleEn: 'Sayings of Prophet Muhammad (ﷺ) on Honest Trade:',
  hadithsBn: [
    {
      quote: '“সত্যবাদী ও বিশ্বস্ত ব্যবসায়ী কিয়ামতের দিন নবী, সিদ্দিক ও শহীদদের সঙ্গে থাকবে।”',
      reference: '— জামে তিরমিযি: ১২০৯',
    },
    {
      quote: '“যে ব্যক্তি প্রতারণা করে, সে আমাদের অন্তর্ভুক্ত নয়।”',
      reference: '— সহিহ মুসলিম: ১০১',
    },
    {
      quote: '“আল্লাহ সেই বান্দার প্রতি রহমত করুন, যে ক্রয়-বিক্রয় এবং পাওনা আদায়ের ক্ষেত্রে উদার ও নম্র আচরণ করে।”',
      reference: '— সহিহ বুখারি: ২০৭৬',
    },
  ],
  hadithsEn: [
    {
      quote: '“The truthful and trustworthy merchant will be with the prophets, the truthful, and the martyrs.”',
      reference: "— Jami' at-Tirmidhi: 1209",
    },
    {
      quote: '“Whoever cheats us is not one of us.”',
      reference: '— Sahih Muslim: 101',
    },
    {
      quote: '“May Allah have mercy on a person who is lenient when selling, when buying, and when asking for payment.”',
      reference: '— Sahih al-Bukhari: 2076',
    },
  ],
  agreeQuestionBn: 'আপনি কি উপরের সকল নির্দেশনা ও চুক্তিনামা মেনে নিচ্ছেন?',
  agreeQuestionEn: 'Do you accept all the rules and agreement above?',
  pendingMessageBn:
    'আপনার আবেদন ও চুক্তিনামা বাজার কর্তৃপক্ষের কাছে পাঠানো হয়েছে। অ্যাডমিন অনুমোদন করলে আপনি এই মোবাইল নাম্বার ও পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।',
  pendingMessageEn:
    'Your signed agreement and application have been sent to market management. Once the Admin approves, you can sign in using your mobile number and password.',
};

function cleanString(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed || fallback;
}

function cleanStringList(raw: unknown, fallback: string[], maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const cleaned = raw
    .map((item) => (typeof item === 'string' ? item.trim().slice(0, maxLen) : ''))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
  return cleaned.length > 0 ? cleaned : [...fallback];
}

function cleanHadithList(raw: unknown, fallback: HadithItem[], maxItems: number): HadithItem[] {
  if (!Array.isArray(raw)) return fallback.map((h) => ({ ...h }));
  const cleaned: HadithItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const quote = typeof (item as HadithItem).quote === 'string'
      ? (item as HadithItem).quote.trim().slice(0, 400)
      : '';
    const reference = typeof (item as HadithItem).reference === 'string'
      ? (item as HadithItem).reference.trim().slice(0, 120)
      : '';
    if (!quote) continue;
    cleaned.push({ quote, reference });
    if (cleaned.length >= maxItems) break;
  }
  return cleaned.length > 0 ? cleaned : fallback.map((h) => ({ ...h }));
}

export function normalizeApplicationAgreement(raw: unknown): ApplicationAgreement {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<ApplicationAgreement>;
  const def = DEFAULT_APPLICATION_AGREEMENT;

  return {
    pledgeLinesBn: cleanStringList(input.pledgeLinesBn, def.pledgeLinesBn, MAX_PLEDGE_LINES, 200),
    pledgeLinesEn: cleanStringList(input.pledgeLinesEn, def.pledgeLinesEn, MAX_PLEDGE_LINES, 200),
    stepLabelBn: cleanString(input.stepLabelBn, def.stepLabelBn, 120),
    stepLabelEn: cleanString(input.stepLabelEn, def.stepLabelEn, 120),
    headingBn: cleanString(input.headingBn, def.headingBn, 160),
    headingEn: cleanString(input.headingEn, def.headingEn, 160),
    introBn: cleanString(input.introBn, def.introBn, 300),
    introEn: cleanString(input.introEn, def.introEn, 300),
    rulesBn: cleanStringList(input.rulesBn, def.rulesBn, MAX_RULES, 400),
    rulesEn: cleanStringList(input.rulesEn, def.rulesEn, MAX_RULES, 400),
    hadithTitleBn: cleanString(input.hadithTitleBn, def.hadithTitleBn, 180),
    hadithTitleEn: cleanString(input.hadithTitleEn, def.hadithTitleEn, 180),
    hadithsBn: cleanHadithList(input.hadithsBn, def.hadithsBn, MAX_HADITH_ITEMS),
    hadithsEn: cleanHadithList(input.hadithsEn, def.hadithsEn, MAX_HADITH_ITEMS),
    agreeQuestionBn: cleanString(input.agreeQuestionBn, def.agreeQuestionBn, 240),
    agreeQuestionEn: cleanString(input.agreeQuestionEn, def.agreeQuestionEn, 240),
    pendingMessageBn: cleanString(input.pendingMessageBn, def.pendingMessageBn, 500),
    pendingMessageEn: cleanString(input.pendingMessageEn, def.pendingMessageEn, 500),
  };
}

export function cloneDefaultAgreement(): ApplicationAgreement {
  return normalizeApplicationAgreement(DEFAULT_APPLICATION_AGREEMENT);
}
