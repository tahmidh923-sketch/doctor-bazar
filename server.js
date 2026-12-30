// server.ts
import "dotenv/config";
import crypto4 from "node:crypto";
import fs2 from "node:fs";
import path2 from "node:path";
import express from "express";

// src/utils/rentLogic.ts
var BANGLA_DIGITS = ["\u09E6", "\u09E7", "\u09E8", "\u09E9", "\u09EA", "\u09EB", "\u09EC", "\u09ED", "\u09EE", "\u09EF"];
function toAsciiDigits(value) {
  return value.replace(/[০-৯]/g, (ch) => {
    const idx = BANGLA_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}
function normalizePhone(raw) {
  const ascii = toAsciiDigits(raw).replace(/[\s\-()+]/g, "");
  if (ascii.startsWith("8801") && ascii.length === 13) {
    return ascii.slice(2);
  }
  if (ascii.startsWith("880") && ascii.length === 14) {
    return ascii.slice(3);
  }
  return ascii;
}
function isValidBangladeshiPhone(raw) {
  const normalized = normalizePhone(raw);
  return /^01[3-9]\d{8}$/.test(normalized);
}
function getCurrentMonthKey(date = /* @__PURE__ */ new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}
function shiftMonthKey(monthKey, delta) {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return getCurrentMonthKey();
  const date = new Date(Number(match[1]), Number(match[2]) - 1 + delta, 1);
  return getCurrentMonthKey(date);
}
function getLocalTodayIso(now = /* @__PURE__ */ new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function calculateInvoiceTotal(invoice) {
  return Math.max(0, Math.round(invoice.baseRent || 0)) + Math.max(0, Math.round(invoice.electricityBill || 0)) + Math.max(0, Math.round(invoice.waterBill || 0)) + Math.max(0, Math.round(invoice.serviceCharge || 0)) + Math.max(0, Math.round(invoice.otherCharge || 0)) + Math.max(0, Math.round(invoice.previousDue || 0));
}

// server/auth.ts
import crypto2 from "node:crypto";

// server/store.ts
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// src/utils/agreementConfig.ts
var MAX_PLEDGE_LINES = 8;
var MAX_RULES = 20;
var MAX_HADITH_ITEMS = 10;
var DEFAULT_APPLICATION_AGREEMENT = {
  pledgeLinesBn: [
    "\u09AD\u09C7\u099C\u09BE\u09B2 \u09A8\u09AF\u09BC, \u09AC\u09BF\u09B6\u09C1\u09A6\u09CD\u09A7 \u09AA\u09A3\u09CD\u09AF \u09AC\u09BF\u0995\u09CD\u09B0\u09BF \u0995\u09B0\u09C1\u09A8\u0964",
    "\u0993\u099C\u09A8\u09C7 \u0995\u09AE \u09A8\u09AF\u09BC, \u09AA\u09C2\u09B0\u09CD\u09A3 \u0993\u099C\u09A8 \u09A6\u09BF\u09A8\u0964",
    "\u09AA\u09CD\u09B0\u09A4\u09BE\u09B0\u09A3\u09BE \u09A8\u09AF\u09BC, \u09B8\u09A4\u09A4\u09BE\u09B0 \u09B8\u0999\u09CD\u0997\u09C7 \u09AC\u09CD\u09AF\u09AC\u09B8\u09BE \u0995\u09B0\u09C1\u09A8\u0964",
    "\u09B9\u09BE\u09B2\u09BE\u09B2 \u0989\u09AA\u09BE\u09B0\u09CD\u099C\u09A8\u09C7\u0987 \u09AA\u09CD\u09B0\u0995\u09C3\u09A4 \u09AC\u09B0\u0995\u09A4\u0964"
  ],
  pledgeLinesEn: [
    "Do not sell adulterated goods \u2014 sell pure products.",
    "Do not underweigh \u2014 give full weight.",
    "Do not deceive \u2014 do business with honesty.",
    "True blessing lies in halal earnings."
  ],
  stepLabelBn: "\u09A7\u09BE\u09AA \u09E7 / \u09E8 \xB7 \u09A8\u09BF\u09B0\u09CD\u09A6\u09C7\u09B6\u09A8\u09BE \u0993 \u099A\u09C1\u0995\u09CD\u09A4\u09BF\u09A8\u09BE\u09AE\u09BE",
  stepLabelEn: "Step 1 of 2 \xB7 Market Agreement",
  headingBn: "\u09A6\u09CB\u0995\u09BE\u09A8 \u09AD\u09BE\u09DC\u09BE\u09B0 \u09A8\u09BF\u09B0\u09CD\u09A6\u09C7\u09B6\u09A8\u09BE \u0993 \u099A\u09C1\u0995\u09CD\u09A4\u09BF\u09A8\u09BE\u09AE\u09BE",
  headingEn: "Shop Rules & Agreement",
  introBn: "\u09A8\u09A4\u09C1\u09A8 \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09B9\u09BF\u09B8\u09C7\u09AC\u09C7 \u0986\u09AC\u09C7\u09A6\u09A8 \u0995\u09B0\u09BE\u09B0 \u0986\u0997\u09C7 \u09A8\u09BF\u099A\u09C7\u09B0 \u09B6\u09B0\u09CD\u09A4\u0997\u09C1\u09B2\u09CB \u09AE\u09A8\u09CB\u09AF\u09CB\u0997 \u09A6\u09BF\u09DF\u09C7 \u09AA\u09DC\u09C1\u09A8:",
  introEn: "Please read all rules carefully before applying:",
  rulesBn: [
    "\u09AA\u09CD\u09B0\u09A4\u09BF \u09AE\u09BE\u09B8\u09C7\u09B0 \u09EB \u09A4\u09BE\u09B0\u09BF\u0996\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u09A8\u09BF\u09DF\u09AE\u09BF\u09A4 \u09A6\u09CB\u0995\u09BE\u09A8 \u09AD\u09BE\u09DC\u09BE \u09AA\u09B0\u09BF\u09B6\u09CB\u09A7 \u0995\u09B0\u09C7 \u09B0\u09B8\u09BF\u09A6 \u09B8\u0982\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964",
    "\u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u09B6\u09BE\u099F\u09BE\u09B0, \u09A4\u09BE\u09B2\u09BE, \u09B2\u09BE\u0987\u099F, \u09AB\u09CD\u09AF\u09BE\u09A8 \u09AC\u09BE \u09AD\u09C7\u09A4\u09B0\u09C7\u09B0 \u0995\u09CB\u09A8\u09CB \u0985\u0982\u09B6 \u09A8\u09B7\u09CD\u099F \u09B9\u09B2\u09C7 \u09A4\u09BE\u09B0 \u09AE\u09C7\u09B0\u09BE\u09AE\u09A4 \u0993 \u0996\u09B0\u099A \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09A8\u09BF\u099C \u09A6\u09BE\u09DF\u09BF\u09A4\u09CD\u09AC\u09C7 \u09AC\u09B9\u09A8 \u0995\u09B0\u09AC\u09C7\u09A8\u0964",
    "\u09AA\u09CD\u09B0\u09A4\u09BF \u09AE\u09BE\u09B8\u09C7\u09B0 \u09AC\u09CD\u09AF\u09AC\u09B9\u09C3\u09A4 \u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE \u09AC\u09BF\u09B2 (\u0995\u09BE\u09B0\u09C7\u09A8\u09CD\u099F \u09AC\u09BF\u09B2) \u09B8\u0982\u09B6\u09CD\u09B2\u09BF\u09B7\u09CD\u099F \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09A8\u09BF\u099C \u09A6\u09BE\u09DF\u09BF\u09A4\u09CD\u09AC\u09C7 \u09A8\u09BF\u09B0\u09CD\u09A7\u09BE\u09B0\u09BF\u09A4 \u09B8\u09AE\u09DF\u09C7 \u09AA\u09B0\u09BF\u09B6\u09CB\u09A7 \u0995\u09B0\u09AC\u09C7\u09A8\u0964",
    "\u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u09B8\u09BE\u09AE\u09A8\u09C7 \u0993 \u09AD\u09C7\u09A4\u09B0\u09C7 \u09B8\u09B0\u09CD\u09AC\u09A6\u09BE \u09AA\u09B0\u09BF\u09B7\u09CD\u0995\u09BE\u09B0-\u09AA\u09B0\u09BF\u099A\u09CD\u099B\u09A8\u09CD\u09A8 \u09B0\u09BE\u0996\u09A4\u09C7 \u09B9\u09AC\u09C7 \u098F\u09AC\u0982 \u09AC\u09A8\u09CD\u09A7\u09C7\u09B0 \u09B8\u09AE\u09DF \u09B6\u09BE\u099F\u09BE\u09B0, \u09A4\u09BE\u09B2\u09BE \u0993 \u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE \u09B8\u09C1\u0987\u099A \u09AD\u09BE\u09B2\u09CB\u09AD\u09BE\u09AC\u09C7 \u09AC\u09A8\u09CD\u09A7 \u0995\u09B0\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964",
    "\u099B\u09BE\u09A6, \u09A6\u09C7\u09DF\u09BE\u09B2 \u09AC\u09BE \u09AE\u09C2\u09B2 \u0995\u09BE\u09A0\u09BE\u09AE\u09CB\u09A4\u09C7 \u09AC\u09DC \u0995\u09CB\u09A8\u09CB \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09A6\u09C7\u0996\u09BE \u09A6\u09BF\u09B2\u09C7 \u09B8\u09BE\u09A5\u09C7 \u09B8\u09BE\u09A5\u09C7 \u09AC\u09BE\u099C\u09BE\u09B0 \u0995\u09B0\u09CD\u09A4\u09C3\u09AA\u0995\u09CD\u09B7\u0995\u09C7 \u099C\u09BE\u09A8\u09BE\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964",
    "\u09AC\u09BE\u099C\u09BE\u09B0\u09C7 \u09B8\u0995\u09B2\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09AD\u09A6\u09CD\u09B0 \u0993 \u09B8\u09CC\u09B9\u09BE\u09B0\u09CD\u09A6\u09CD\u09AF\u09AA\u09C2\u09B0\u09CD\u09A3 \u0986\u099A\u09B0\u09A3 \u09AC\u099C\u09BE\u09DF \u09B0\u09BE\u0996\u09A4\u09C7 \u09B9\u09AC\u09C7 \u098F\u09AC\u0982 \u099A\u09B2\u09BE\u099A\u09B2\u09C7\u09B0 \u09B0\u09BE\u09B8\u09CD\u09A4\u09BE\u09DF \u09AE\u09BE\u09B2\u09BE\u09AE\u09BE\u09B2 \u09B0\u09BE\u0996\u09BE \u09AF\u09BE\u09AC\u09C7 \u09A8\u09BE\u0964",
    "\u098F\u0987 \u099A\u09C1\u0995\u09CD\u09A4\u09BF\u09A8\u09BE\u09AE\u09BE\u09DF \u09B8\u09AE\u09CD\u09AE\u09A4\u09BF \u09A6\u09BF\u09DF\u09C7 \u09AB\u09B0\u09CD\u09AE \u099C\u09AE\u09BE \u09A6\u09BF\u09B2\u09C7 \u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8 \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09A8\u09C7\u09B0 \u09AA\u09B0\u0987 \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u0993 \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u09A6\u09BF\u09DF\u09C7 \u09B2\u0997\u0987\u09A8 \u099A\u09BE\u09B2\u09C1 \u09B9\u09AC\u09C7\u0964"
  ],
  rulesEn: [
    "Monthly shop rent must be paid by the 5th of every month with a proper receipt.",
    "Any damage to the shutter, lock, light, fan, or interior must be repaired by the shopkeeper at their own cost.",
    "Monthly electricity bills must be paid on time by the shopkeeper.",
    "Keep the shop clean inside and out, and lock shutters, padlocks, and switches securely when closing.",
    "Report any major structural damage (roof, wall, or foundation) to market management immediately.",
    "Maintain mutual respect and discipline; keep walkways clear of goods.",
    "Account activation requires Admin approval after verifying this agreement."
  ],
  hadithTitleBn: "\u09A8\u09AC\u09C0\u099C\u09BF\u09B0 (\uFDFA) \u09AC\u09CD\u09AF\u09AC\u09B8\u09BE \u09AC\u09BF\u09B7\u09DF\u0995 \u09AE\u09C2\u09B2\u09CD\u09AF\u09AC\u09BE\u09A8 \u09AC\u09BE\u09A3\u09C0:",
  hadithTitleEn: "Sayings of Prophet Muhammad (\uFDFA) on Honest Trade:",
  hadithsBn: [
    {
      quote: "\u201C\u09B8\u09A4\u09CD\u09AF\u09AC\u09BE\u09A6\u09C0 \u0993 \u09AC\u09BF\u09B6\u09CD\u09AC\u09B8\u09CD\u09A4 \u09AC\u09CD\u09AF\u09AC\u09B8\u09BE\u09DF\u09C0 \u0995\u09BF\u09DF\u09BE\u09AE\u09A4\u09C7\u09B0 \u09A6\u09BF\u09A8 \u09A8\u09AC\u09C0, \u09B8\u09BF\u09A6\u09CD\u09A6\u09BF\u0995 \u0993 \u09B6\u09B9\u09C0\u09A6\u09A6\u09C7\u09B0 \u09B8\u0999\u09CD\u0997\u09C7 \u09A5\u09BE\u0995\u09AC\u09C7\u0964\u201D",
      reference: "\u2014 \u099C\u09BE\u09AE\u09C7 \u09A4\u09BF\u09B0\u09AE\u09BF\u09AF\u09BF: \u09E7\u09E8\u09E6\u09EF"
    },
    {
      quote: "\u201C\u09AF\u09C7 \u09AC\u09CD\u09AF\u0995\u09CD\u09A4\u09BF \u09AA\u09CD\u09B0\u09A4\u09BE\u09B0\u09A3\u09BE \u0995\u09B0\u09C7, \u09B8\u09C7 \u0986\u09AE\u09BE\u09A6\u09C7\u09B0 \u0985\u09A8\u09CD\u09A4\u09B0\u09CD\u09AD\u09C1\u0995\u09CD\u09A4 \u09A8\u09DF\u0964\u201D",
      reference: "\u2014 \u09B8\u09B9\u09BF\u09B9 \u09AE\u09C1\u09B8\u09B2\u09BF\u09AE: \u09E7\u09E6\u09E7"
    },
    {
      quote: "\u201C\u0986\u09B2\u09CD\u09B2\u09BE\u09B9 \u09B8\u09C7\u0987 \u09AC\u09BE\u09A8\u09CD\u09A6\u09BE\u09B0 \u09AA\u09CD\u09B0\u09A4\u09BF \u09B0\u09B9\u09AE\u09A4 \u0995\u09B0\u09C1\u09A8, \u09AF\u09C7 \u0995\u09CD\u09B0\u09DF-\u09AC\u09BF\u0995\u09CD\u09B0\u09DF \u098F\u09AC\u0982 \u09AA\u09BE\u0993\u09A8\u09BE \u0986\u09A6\u09BE\u09DF\u09C7\u09B0 \u0995\u09CD\u09B7\u09C7\u09A4\u09CD\u09B0\u09C7 \u0989\u09A6\u09BE\u09B0 \u0993 \u09A8\u09AE\u09CD\u09B0 \u0986\u099A\u09B0\u09A3 \u0995\u09B0\u09C7\u0964\u201D",
      reference: "\u2014 \u09B8\u09B9\u09BF\u09B9 \u09AC\u09C1\u0996\u09BE\u09B0\u09BF: \u09E8\u09E6\u09ED\u09EC"
    }
  ],
  hadithsEn: [
    {
      quote: "\u201CThe truthful and trustworthy merchant will be with the prophets, the truthful, and the martyrs.\u201D",
      reference: "\u2014 Jami' at-Tirmidhi: 1209"
    },
    {
      quote: "\u201CWhoever cheats us is not one of us.\u201D",
      reference: "\u2014 Sahih Muslim: 101"
    },
    {
      quote: "\u201CMay Allah have mercy on a person who is lenient when selling, when buying, and when asking for payment.\u201D",
      reference: "\u2014 Sahih al-Bukhari: 2076"
    }
  ],
  agreeQuestionBn: "\u0986\u09AA\u09A8\u09BF \u0995\u09BF \u0989\u09AA\u09B0\u09C7\u09B0 \u09B8\u0995\u09B2 \u09A8\u09BF\u09B0\u09CD\u09A6\u09C7\u09B6\u09A8\u09BE \u0993 \u099A\u09C1\u0995\u09CD\u09A4\u09BF\u09A8\u09BE\u09AE\u09BE \u09AE\u09C7\u09A8\u09C7 \u09A8\u09BF\u099A\u09CD\u099B\u09C7\u09A8?",
  agreeQuestionEn: "Do you accept all the rules and agreement above?",
  pendingMessageBn: "\u0986\u09AA\u09A8\u09BE\u09B0 \u0986\u09AC\u09C7\u09A6\u09A8 \u0993 \u099A\u09C1\u0995\u09CD\u09A4\u09BF\u09A8\u09BE\u09AE\u09BE \u09AC\u09BE\u099C\u09BE\u09B0 \u0995\u09B0\u09CD\u09A4\u09C3\u09AA\u0995\u09CD\u09B7\u09C7\u09B0 \u0995\u09BE\u099B\u09C7 \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8 \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09A8 \u0995\u09B0\u09B2\u09C7 \u0986\u09AA\u09A8\u09BF \u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u0993 \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u09A6\u09BF\u09DF\u09C7 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964",
  pendingMessageEn: "Your signed agreement and application have been sent to market management. Once the Admin approves, you can sign in using your mobile number and password."
};
function cleanString(raw, fallback, maxLen) {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed || fallback;
}
function cleanStringList(raw, fallback, maxItems, maxLen) {
  if (!Array.isArray(raw)) return [...fallback];
  const cleaned = raw.map((item) => typeof item === "string" ? item.trim().slice(0, maxLen) : "").filter((item) => item.length > 0).slice(0, maxItems);
  return cleaned.length > 0 ? cleaned : [...fallback];
}
function cleanHadithList(raw, fallback, maxItems) {
  if (!Array.isArray(raw)) return fallback.map((h) => ({ ...h }));
  const cleaned = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const quote = typeof item.quote === "string" ? item.quote.trim().slice(0, 400) : "";
    const reference = typeof item.reference === "string" ? item.reference.trim().slice(0, 120) : "";
    if (!quote) continue;
    cleaned.push({ quote, reference });
    if (cleaned.length >= maxItems) break;
  }
  return cleaned.length > 0 ? cleaned : fallback.map((h) => ({ ...h }));
}
function normalizeApplicationAgreement(raw) {
  const input = raw && typeof raw === "object" ? raw : {};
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
    pendingMessageEn: cleanString(input.pendingMessageEn, def.pendingMessageEn, 500)
  };
}
function cloneDefaultAgreement() {
  return normalizeApplicationAgreement(DEFAULT_APPLICATION_AGREEMENT);
}

// server/store.ts
var PRIMARY_DATA_DIR = path.resolve(process.cwd(), "data");
var FALLBACK_DATA_DIR = path.resolve(os.tmpdir(), "bhara-khata-data");
var activeDataDir = PRIMARY_DATA_DIR;
function getStorePath(dir) {
  return path.resolve(dir, "store.json");
}
function ensureSafeStorePath(dir, targetPath) {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(dir + path.sep)) {
    throw new Error("Invalid store path boundary");
  }
}
function ensureWritableDir() {
  for (const dir of [activeDataDir, FALLBACK_DATA_DIR]) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.accessSync(dir, fs.constants.W_OK);
      activeDataDir = dir;
      return dir;
    } catch {
    }
  }
  return FALLBACK_DATA_DIR;
}
function createDefaultState() {
  return {
    admin: null,
    settings: {
      marketName: "\u09A1\u09BE\u0995\u09CD\u09A4\u09BE\u09B0 \u09AC\u09BE\u099C\u09BE\u09B0",
      address: "\u09AE\u09C3\u09A7\u09BE\u09B0\u09B9\u09BE\u099F, \u09AE\u09C1\u09B2\u09BE\u09A6\u09C0, \u09AC\u09B0\u09BF\u09B6\u09BE\u09B2",
      ownerName: "Safayet Hossain Tahmid",
      ownerPhone: "",
      ownerAvatar: "/owner-avatar.jpg",
      currencySymbol: "\u09F3",
      defaultDueDay: 5,
      rentReminderStartDay: 4,
      bkashNumber: "01796221450",
      nagadNumber: "01796221450",
      bkashQr: "",
      nagadQr: "",
      applicationAgreement: cloneDefaultAgreement(),
      autoMonthlyBilling: true
    },
    shops: [],
    tenants: [],
    invoices: [],
    payments: [],
    notices: [],
    complaints: [],
    receiptSeq: 26106
  };
}
var cachedState = null;
function getStore() {
  if (cachedState) return cachedState;
  const dir = ensureWritableDir();
  const storePath = getStorePath(dir);
  ensureSafeStorePath(dir, storePath);
  if (fs.existsSync(storePath)) {
    try {
      const raw = fs.readFileSync(storePath, "utf8");
      const parsed = JSON.parse(raw);
      const base = createDefaultState();
      cachedState = {
        ...base,
        ...parsed,
        settings: {
          ...base.settings,
          ...parsed.settings ?? {},
          applicationAgreement: normalizeApplicationAgreement(parsed.settings?.applicationAgreement),
          autoMonthlyBilling: parsed.settings?.autoMonthlyBilling !== false,
          rentReminderStartDay: typeof parsed.settings?.rentReminderStartDay === "number" && parsed.settings.rentReminderStartDay >= 1 && parsed.settings.rentReminderStartDay <= 28 ? Math.round(parsed.settings.rentReminderStartDay) : 4
        },
        shops: Array.isArray(parsed.shops) ? parsed.shops : [],
        tenants: Array.isArray(parsed.tenants) ? parsed.tenants : [],
        invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
        payments: Array.isArray(parsed.payments) ? parsed.payments : [],
        notices: Array.isArray(parsed.notices) ? parsed.notices : [],
        complaints: Array.isArray(parsed.complaints) ? parsed.complaints : [],
        receiptSeq: typeof parsed.receiptSeq === "number" ? parsed.receiptSeq : base.receiptSeq,
        sessionSecret: typeof parsed.sessionSecret === "string" && parsed.sessionSecret.length >= 32 ? parsed.sessionSecret : void 0
      };
      return cachedState;
    } catch (err) {
      try {
        const backupPath = path.resolve(dir, `store.corrupt.${Date.now()}.json`);
        ensureSafeStorePath(dir, backupPath);
        fs.copyFileSync(storePath, backupPath);
        console.error("store.json could not be parsed; backed up to:", backupPath, err);
      } catch (backupErr) {
        console.error("store.json could not be parsed or backed up:", backupErr, err);
      }
      cachedState = createDefaultState();
      return cachedState;
    }
  }
  cachedState = createDefaultState();
  saveStore(cachedState);
  return cachedState;
}
function getOrCreateSessionSecret() {
  const store = getStore();
  if (typeof store.sessionSecret === "string" && store.sessionSecret.length >= 32) {
    return store.sessionSecret;
  }
  const secret = crypto.randomBytes(32).toString("hex");
  store.sessionSecret = secret;
  saveStore(store);
  return secret;
}
function saveStore(state) {
  cachedState = state;
  try {
    const dir = ensureWritableDir();
    const storePath = getStorePath(dir);
    ensureSafeStorePath(dir, storePath);
    const tmpPath = path.resolve(dir, `store.${crypto.randomUUID()}.tmp`);
    ensureSafeStorePath(dir, tmpPath);
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), "utf8");
    fs.renameSync(tmpPath, storePath);
  } catch (err) {
    console.warn("Could not persist store to disk; keeping state in memory:", err);
  }
}
function toSafeTenant(tenant) {
  const { passwordHash, passwordSalt, ...rest } = tenant;
  return {
    ...rest,
    hasPassword: Boolean(passwordHash && passwordSalt)
  };
}
function nextReceiptNo(state) {
  const no = `BK-${state.receiptSeq}`;
  state.receiptSeq += 1;
  return no;
}

// server/auth.ts
function getSessionSecret() {
  return process.env.SESSION_SECRET || getOrCreateSessionSecret();
}
var SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
var SESSION_COOKIE_NAME = "bk_session";
var revokedTokens = /* @__PURE__ */ new Set();
function hashPassword(password) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const hash = crypto2.scryptSync(password, salt, 64).toString("hex");
  return { hash, salt };
}
function verifyPassword(password, hash, salt) {
  if (!password || !hash || !salt) return false;
  try {
    const derived = crypto2.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, "hex");
    if (derived.length !== expected.length) return false;
    return crypto2.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
function verifyEnvSecret(input, expected) {
  if (!input || !expected) return false;
  const a = crypto2.createHash("sha256").update(input).digest();
  const b = crypto2.createHash("sha256").update(expected).digest();
  return crypto2.timingSafeEqual(a, b);
}
function signSessionToken(payload) {
  const fullPayload = {
    ...payload,
    exp: Date.now() + SESSION_TTL_MS,
    jti: crypto2.randomBytes(12).toString("hex")
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto2.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  if (revokedTokens.has(token)) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto2.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto2.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    if (parsed.role !== "admin" && parsed.role !== "tenant") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
function revokeToken(token) {
  if (token) {
    revokedTokens.add(token);
  }
}
function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}
function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
}
function extractCookieToken(req) {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}
function isSecureRequest(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  return req.secure || proto === "https" || process.env.NODE_ENV === "production" || Boolean(process.env.K_SERVICE);
}
function setSessionCookie(req, res, token) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1e3);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "HttpOnly"
  ];
  if (isSecureRequest(req)) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.append("Set-Cookie", parts.join("; "));
}
function clearSessionCookie(req, res) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly"
  ];
  if (isSecureRequest(req)) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.append("Set-Cookie", parts.join("; "));
}
function isValidCookieMutationOrigin(req) {
  const customHeader = req.headers["x-requested-with"];
  if (typeof customHeader === "string" && customHeader === "BharaKhata") {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin || typeof origin !== "string") return false;
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
function requireAuth(req, res, next) {
  const bearer = extractBearerToken(req);
  const cookie = !bearer ? extractCookieToken(req) : null;
  const token = bearer || cookie;
  if (!token) {
    res.status(401).json({ error: "\u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09AA\u09CD\u09B0\u09A5\u09AE\u09C7 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
    return;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: "\u09B8\u09C7\u09B6\u09A8\u09C7\u09B0 \u09AE\u09C7\u09DF\u09BE\u09A6 \u09B6\u09C7\u09B7 \u09B9\u09DF\u09C7 \u0997\u09C7\u099B\u09C7\u0964 \u0986\u09AC\u09BE\u09B0 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
    return;
  }
  const isMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method.toUpperCase());
  if (!bearer && cookie && isMutation && !isValidCookieMutationOrigin(req)) {
    res.status(403).json({ error: "\u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u0985\u09A8\u09C1\u09B0\u09CB\u09A7 \u09A8\u09DF\u0964" });
    return;
  }
  req.sessionUser = session;
  req.authSource = bearer ? "bearer" : "cookie";
  next();
}
function requireAdmin(req, res, next) {
  if (!req.sessionUser || req.sessionUser.role !== "admin") {
    res.status(403).json({ error: "\u098F\u0987 \u0995\u09BE\u099C\u099F\u09BF \u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 \u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8 \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964" });
    return;
  }
  next();
}
function requireTenant(req, res, next) {
  if (!req.sessionUser || req.sessionUser.role !== "tenant" || !req.sessionUser.tenantId) {
    res.status(403).json({ error: "\u098F\u0987 \u09A4\u09A5\u09CD\u09AF \u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF\u0964" });
    return;
  }
  next();
}
var loginAttempts = /* @__PURE__ */ new Map();
var MAX_ATTEMPTS = 10;
var WINDOW_MS = 5 * 60 * 1e3;
function checkLoginThrottle(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    return true;
  }
  return entry.count < MAX_ATTEMPTS;
}
function recordFailedLogin(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}
function clearFailedLogin(key) {
  loginAttempts.delete(key);
}

// server/seed.ts
import crypto3 from "node:crypto";
function buildSampleMarketData() {
  const currentMonth = getCurrentMonthKey();
  const prevMonth = shiftMonthKey(currentMonth, -1);
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const s1Id = "shop_" + crypto3.randomUUID().slice(0, 8);
  const s2Id = "shop_" + crypto3.randomUUID().slice(0, 8);
  const s3Id = "shop_" + crypto3.randomUUID().slice(0, 8);
  const t1Id = "ten_" + crypto3.randomUUID().slice(0, 8);
  const t2Id = "ten_" + crypto3.randomUUID().slice(0, 8);
  const t3Id = "ten_" + crypto3.randomUUID().slice(0, 8);
  const shops = [
    {
      id: s1Id,
      code: "\u09A6\u09CB\u0995\u09BE\u09A8-\u09E7",
      name: "\u09B0\u09B9\u09AE\u09BE\u09A8 \u09AB\u09BE\u09B0\u09CD\u09AE\u09C7\u09B8\u09BF",
      floor: "\u09A8\u09BF\u099A \u09A4\u09B2\u09BE",
      areaSqFt: 280,
      monthlyRent: 8e3,
      defaultServiceCharge: 300,
      status: "occupied",
      tenantId: t1Id,
      createdAt: today
    },
    {
      id: s2Id,
      code: "\u09A6\u09CB\u0995\u09BE\u09A8-\u09E8",
      name: "\u09AE\u09A6\u09BF\u09A8\u09BE \u0995\u09CD\u09B2\u09A5 \u09B8\u09CD\u099F\u09CB\u09B0",
      floor: "\u09A8\u09BF\u099A \u09A4\u09B2\u09BE",
      areaSqFt: 240,
      monthlyRent: 6500,
      defaultServiceCharge: 250,
      status: "occupied",
      tenantId: t2Id,
      createdAt: today
    },
    {
      id: s3Id,
      code: "\u09A6\u09CB\u0995\u09BE\u09A8-\u09E9",
      name: "\u09AD\u09BE\u0987 \u09AD\u09BE\u0987 \u0987\u09B2\u09C7\u0995\u099F\u09CD\u09B0\u09A8\u09BF\u0995\u09CD\u09B8",
      floor: "\u09A8\u09BF\u099A \u09A4\u09B2\u09BE",
      areaSqFt: 220,
      monthlyRent: 5500,
      defaultServiceCharge: 250,
      status: "occupied",
      tenantId: t3Id,
      createdAt: today
    }
  ];
  const tenants = [
    {
      id: t1Id,
      name: "\u0986\u09AC\u09CD\u09A6\u09C1\u09B0 \u09B0\u09B9\u09AE\u09BE\u09A8",
      businessName: "\u09B0\u09B9\u09AE\u09BE\u09A8 \u09AB\u09BE\u09B0\u09CD\u09AE\u09C7\u09B8\u09BF",
      phone: "01711001001",
      nid: "",
      address: "\u09AE\u09C1\u09B2\u09BE\u09A6\u09C0, \u09AC\u09B0\u09BF\u09B6\u09BE\u09B2",
      shopId: s1Id,
      advancePaid: 25e3,
      moveInDate: "2024-03-01",
      hasPassword: false,
      passwordHash: "",
      passwordSalt: "",
      isActive: true,
      createdAt: today
    },
    {
      id: t2Id,
      name: "\u09AE\u09CB\u0983 \u09B8\u09BE\u0987\u09AB\u09C1\u09B2 \u0987\u09B8\u09B2\u09BE\u09AE",
      businessName: "\u09AE\u09A6\u09BF\u09A8\u09BE \u0995\u09CD\u09B2\u09A5 \u09B8\u09CD\u099F\u09CB\u09B0",
      phone: "01812002002",
      nid: "",
      address: "\u09AE\u09C1\u09B2\u09BE\u09A6\u09C0, \u09AC\u09B0\u09BF\u09B6\u09BE\u09B2",
      shopId: s2Id,
      advancePaid: 2e4,
      moveInDate: "2023-11-15",
      hasPassword: false,
      passwordHash: "",
      passwordSalt: "",
      isActive: true,
      createdAt: today
    },
    {
      id: t3Id,
      name: "\u099C\u09BE\u09B9\u09BF\u09A6\u09C1\u09B2 \u09B9\u0995",
      businessName: "\u09AD\u09BE\u0987 \u09AD\u09BE\u0987 \u0987\u09B2\u09C7\u0995\u099F\u09CD\u09B0\u09A8\u09BF\u0995\u09CD\u09B8",
      phone: "01913003003",
      nid: "",
      address: "\u09AE\u09C1\u09B2\u09BE\u09A6\u09C0, \u09AC\u09B0\u09BF\u09B6\u09BE\u09B2",
      shopId: s3Id,
      advancePaid: 15e3,
      moveInDate: "2025-01-01",
      hasPassword: false,
      passwordHash: "",
      passwordSalt: "",
      isActive: true,
      createdAt: today
    }
  ];
  const invPrev1 = "inv_" + crypto3.randomUUID().slice(0, 8);
  const inv1 = "inv_" + crypto3.randomUUID().slice(0, 8);
  const inv2 = "inv_" + crypto3.randomUUID().slice(0, 8);
  const inv3 = "inv_" + crypto3.randomUUID().slice(0, 8);
  const invoices = [
    {
      id: invPrev1,
      shopId: s1Id,
      tenantId: t1Id,
      month: prevMonth,
      baseRent: 8e3,
      electricityBill: 650,
      waterBill: 0,
      serviceCharge: 300,
      otherCharge: 0,
      previousDue: 0,
      note: "\u0997\u09A4 \u09AE\u09BE\u09B8\u09C7\u09B0 \u09A8\u09BF\u09DF\u09AE\u09BF\u09A4 \u09AC\u09BF\u09B2",
      dueDate: `${prevMonth}-05`,
      createdAt: `${prevMonth}-01`
    },
    {
      id: inv1,
      shopId: s1Id,
      tenantId: t1Id,
      month: currentMonth,
      baseRent: 8e3,
      electricityBill: 720,
      waterBill: 0,
      serviceCharge: 300,
      otherCharge: 0,
      previousDue: 0,
      note: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AD\u09BE\u09DC\u09BE \u0993 \u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE \u09AC\u09BF\u09B2",
      dueDate: `${currentMonth}-05`,
      createdAt: `${currentMonth}-01`
    },
    {
      id: inv2,
      shopId: s2Id,
      tenantId: t2Id,
      month: currentMonth,
      baseRent: 6500,
      electricityBill: 540,
      waterBill: 0,
      serviceCharge: 250,
      otherCharge: 0,
      previousDue: 0,
      note: "\u099A\u09B2\u09A4\u09BF \u09AE\u09BE\u09B8\u09C7\u09B0 \u09AD\u09BE\u09DC\u09BE \u0993 \u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE \u09AC\u09BF\u09B2",
      dueDate: `${currentMonth}-05`,
      createdAt: `${currentMonth}-01`
    },
    {
      id: inv3,
      shopId: s3Id,
      tenantId: t3Id,
      month: currentMonth,
      baseRent: 5500,
      electricityBill: 480,
      waterBill: 0,
      serviceCharge: 250,
      otherCharge: 0,
      previousDue: 0,
      note: "\u099A\u09B2\u09A4\u09BF \u09AE\u09BE\u09B8\u09C7\u09B0 \u09AD\u09BE\u09DC\u09BE",
      dueDate: `${currentMonth}-05`,
      createdAt: `${currentMonth}-01`
    }
  ];
  const payments = [
    {
      id: "pay_" + crypto3.randomUUID().slice(0, 8),
      receiptNo: "BK-26101",
      invoiceId: invPrev1,
      shopId: s1Id,
      tenantId: t1Id,
      month: prevMonth,
      amount: 8950,
      method: "cash",
      transactionId: "",
      note: "\u0997\u09A4 \u09AE\u09BE\u09B8\u09C7\u09B0 \u09AD\u09BE\u09DC\u09BE \u09A8\u0997\u09A6 \u099C\u09AE\u09BE",
      status: "approved",
      submittedBy: "admin",
      paidAt: `${prevMonth}-07`,
      reviewedAt: `${prevMonth}-07`,
      reviewedBy: "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8"
    },
    {
      id: "pay_" + crypto3.randomUUID().slice(0, 8),
      receiptNo: "BK-26102",
      invoiceId: inv1,
      shopId: s1Id,
      tenantId: t1Id,
      month: currentMonth,
      amount: 9020,
      method: "bkash",
      transactionId: "BKS84A29L1Q",
      note: "\u09B8\u09AE\u09CD\u09AA\u09C2\u09B0\u09CD\u09A3 \u09AD\u09BE\u09DC\u09BE \u09AA\u09B0\u09BF\u09B6\u09CB\u09A7\u09BF\u09A4",
      status: "approved",
      submittedBy: "admin",
      paidAt: `${currentMonth}-04`,
      reviewedAt: `${currentMonth}-04`,
      reviewedBy: "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8"
    },
    {
      id: "pay_" + crypto3.randomUUID().slice(0, 8),
      receiptNo: "BK-26103",
      invoiceId: inv2,
      shopId: s2Id,
      tenantId: t2Id,
      month: currentMonth,
      amount: 4e3,
      method: "cash",
      transactionId: "",
      note: "\u0986\u0982\u09B6\u09BF\u0995 \u09A8\u0997\u09A6 \u099C\u09AE\u09BE, \u09AC\u09BE\u0995\u09BF \u0986\u0997\u09BE\u09AE\u09C0 \u09B8\u09AA\u09CD\u09A4\u09BE\u09B9\u09C7",
      status: "approved",
      submittedBy: "admin",
      paidAt: `${currentMonth}-05`,
      reviewedAt: `${currentMonth}-05`,
      reviewedBy: "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8"
    },
    {
      id: "pay_" + crypto3.randomUUID().slice(0, 8),
      receiptNo: "BK-26104",
      invoiceId: inv3,
      shopId: s3Id,
      tenantId: t3Id,
      month: currentMonth,
      amount: 6230,
      method: "nagad",
      transactionId: "NGD55210K9P",
      note: "\u09A8\u0997\u09A6 \u0985\u09CD\u09AF\u09BE\u09AA\u09C7 \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB \u09B9\u09DF\u09C7\u099B\u09C7, \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09C1\u09A8",
      status: "pending",
      submittedBy: "tenant",
      paidAt: today
    }
  ];
  const notices = [
    {
      id: "ntc_" + crypto3.randomUUID().slice(0, 8),
      title: "\u09A6\u09CB\u0995\u09BE\u09A8 \u09AA\u09B0\u09BF\u099A\u09BE\u09B2\u09A8\u09BE, \u09B6\u09BE\u099F\u09BE\u09B0 \u09AE\u09C7\u09B0\u09BE\u09AE\u09A4 \u0993 \u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE \u09AC\u09BF\u09B2 \u09B8\u0982\u0995\u09CD\u09B0\u09BE\u09A8\u09CD\u09A4 \u099C\u09B0\u09C1\u09B0\u09BF \u09A8\u09C0\u09A4\u09BF\u09AE\u09BE\u09B2\u09BE",
      body: "\u09A1\u09BE\u0995\u09CD\u09A4\u09BE\u09B0 \u09AC\u09BE\u099C\u09BE\u09B0\u09C7\u09B0 \u09B8\u0995\u09B2 \u09B8\u09AE\u09CD\u09AE\u09BE\u09A8\u09BF\u09A4 \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09AD\u09BE\u0987\u09A6\u09C7\u09B0 \u09B8\u09A6\u09DF \u0985\u09AC\u0997\u09A4\u09BF\u09B0 \u099C\u09A8\u09CD\u09AF \u09A8\u09BF\u099A\u09C7\u09B0 \u09A8\u09BF\u09DF\u09AE\u09BE\u09AC\u09B2\u09BF \u09AE\u09C7\u09A8\u09C7 \u099A\u09B2\u09BE\u09B0 \u0985\u09A8\u09C1\u09B0\u09CB\u09A7 \u0995\u09B0\u09BE \u09B9\u09B2\u09CB:\n\n\u09E7. \u09B6\u09BE\u099F\u09BE\u09B0 \u0993 \u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u09AE\u09C7\u09B0\u09BE\u09AE\u09A4: \u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u09B6\u09BE\u099F\u09BE\u09B0, \u09A4\u09BE\u09B2\u09BE, \u09B2\u09BE\u0987\u099F, \u09AB\u09CD\u09AF\u09BE\u09A8 \u09AC\u09BE \u09AD\u09C7\u09A4\u09B0\u09C7\u09B0 \u0995\u09CB\u09A8\u09CB \u0985\u0982\u09B6 \u09A8\u09B7\u09CD\u099F \u09B9\u09B2\u09C7 \u09A4\u09BE\u09B0 \u09AE\u09C7\u09B0\u09BE\u09AE\u09A4 \u0993 \u0996\u09B0\u099A \u09B8\u0982\u09B6\u09CD\u09B2\u09BF\u09B7\u09CD\u099F \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09A8\u09BF\u099C \u09A6\u09BE\u09DF\u09BF\u09A4\u09CD\u09AC\u09C7 \u09AC\u09B9\u09A8 \u0995\u09B0\u09AC\u09C7\u09A8\u0964\n\u09E8. \u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE \u09AC\u09BF\u09B2 (\u0995\u09BE\u09B0\u09C7\u09A8\u09CD\u099F \u09AC\u09BF\u09B2): \u09AA\u09CD\u09B0\u09A4\u09BF \u09AE\u09BE\u09B8\u09C7\u09B0 \u09AC\u09CD\u09AF\u09AC\u09B9\u09C3\u09A4 \u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE \u09AC\u09BF\u09B2 \u09B8\u0982\u09B6\u09CD\u09B2\u09BF\u09B7\u09CD\u099F \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09A8\u09BF\u099C \u09A6\u09BE\u09DF\u09BF\u09A4\u09CD\u09AC\u09C7 \u09A8\u09BF\u09B0\u09CD\u09A7\u09BE\u09B0\u09BF\u09A4 \u09B8\u09AE\u09DF\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u09AA\u09B0\u09BF\u09B6\u09CB\u09A7 \u0995\u09B0\u09AC\u09C7\u09A8\u0964\n\u09E9. \u09AD\u09BE\u09DC\u09BE \u09AA\u09B0\u09BF\u09B6\u09CB\u09A7\u09C7\u09B0 \u09B8\u09AE\u09DF: \u09AA\u09CD\u09B0\u09A4\u09BF \u09AE\u09BE\u09B8\u09C7\u09B0 \u09EB \u09A4\u09BE\u09B0\u09BF\u0996\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u09A6\u09CB\u0995\u09BE\u09A8 \u09AD\u09BE\u09DC\u09BE \u09AA\u09B0\u09BF\u09B6\u09CB\u09A7 \u0995\u09B0\u09C7 \u09B0\u09B8\u09BF\u09A6 \u09B8\u0982\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09BE\u09B0 \u0985\u09A8\u09C1\u09B0\u09CB\u09A7 \u0995\u09B0\u09BE \u09B9\u09B2\u09CB\u0964\n\u09EA. \u09AA\u09B0\u09BF\u099A\u09CD\u099B\u09A8\u09CD\u09A8\u09A4\u09BE \u0993 \u09A8\u09BF\u09B0\u09BE\u09AA\u09A4\u09CD\u09A4\u09BE: \u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u09B8\u09BE\u09AE\u09A8\u09C7 \u0993 \u09AD\u09C7\u09A4\u09B0\u09C7 \u09B8\u09B0\u09CD\u09AC\u09A6\u09BE \u09AA\u09B0\u09BF\u09B7\u09CD\u0995\u09BE\u09B0-\u09AA\u09B0\u09BF\u099A\u09CD\u099B\u09A8\u09CD\u09A8 \u09B0\u09BE\u0996\u09AC\u09C7\u09A8, \u09AE\u09DF\u09B2\u09BE \u09A8\u09BF\u09B0\u09CD\u09A6\u09BF\u09B7\u09CD\u099F \u09B8\u09CD\u09A5\u09BE\u09A8\u09C7 \u09AB\u09C7\u09B2\u09AC\u09C7\u09A8 \u098F\u09AC\u0982 \u09A6\u09CB\u0995\u09BE\u09A8 \u09AC\u09A8\u09CD\u09A7\u09C7\u09B0 \u09B8\u09AE\u09DF \u09B6\u09BE\u099F\u09BE\u09B0, \u09A4\u09BE\u09B2\u09BE \u0993 \u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE \u09B8\u09C1\u0987\u099A \u09AD\u09BE\u09B2\u09CB\u09AD\u09BE\u09AC\u09C7 \u09AC\u09A8\u09CD\u09A7 \u0995\u09B0\u09C7 \u09AF\u09BE\u09AC\u09C7\u09A8\u0964\n\u09EB. \u09AC\u09DC \u09A7\u09B0\u09A8\u09C7\u09B0 \u0995\u09CD\u09B7\u09A4\u09BF: \u099B\u09BE\u09A6, \u09A6\u09C7\u09DF\u09BE\u09B2 \u09AC\u09BE \u09AE\u09C2\u09B2 \u0995\u09BE\u09A0\u09BE\u09AE\u09CB\u09A4\u09C7 \u09AC\u09DC \u0995\u09CB\u09A8\u09CB \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09A6\u09C7\u0996\u09BE \u09A6\u09BF\u09B2\u09C7 \u09A6\u09C7\u09B0\u09BF \u09A8\u09BE \u0995\u09B0\u09C7 \u09A6\u09CD\u09B0\u09C1\u09A4 \u09AC\u09BE\u099C\u09BE\u09B0 \u0995\u09B0\u09CD\u09A4\u09C3\u09AA\u0995\u09CD\u09B7\u0995\u09C7 \u0985\u09AC\u09B9\u09BF\u09A4 \u0995\u09B0\u09AC\u09C7\u09A8\u0964\n\u09EC. \u09B6\u09C3\u0999\u09CD\u0996\u09B2\u09BE \u0993 \u09B8\u09CC\u09B9\u09BE\u09B0\u09CD\u09A6\u09CD\u09AF: \u09AC\u09BE\u099C\u09BE\u09B0\u09C7 \u09B8\u0995\u09B2\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09AD\u09A6\u09CD\u09B0 \u0993 \u09B8\u09CC\u09B9\u09BE\u09B0\u09CD\u09A6\u09CD\u09AF\u09AA\u09C2\u09B0\u09CD\u09A3 \u0986\u099A\u09B0\u09A3 \u09AC\u099C\u09BE\u09DF \u09B0\u09BE\u0996\u09AC\u09C7\u09A8 \u098F\u09AC\u0982 \u099A\u09B2\u09BE\u099A\u09B2\u09C7\u09B0 \u09B0\u09BE\u09B8\u09CD\u09A4\u09BE\u09DF \u09AE\u09BE\u09B2\u09BE\u09AE\u09BE\u09B2 \u09B0\u09C7\u0996\u09C7 \u09AA\u09A5 \u0986\u099F\u0995\u09BE\u09AC\u09C7\u09A8 \u09A8\u09BE\u0964\n\n\u09B8\u0995\u09B2\u09C7\u09B0 \u09B8\u09B9\u09AF\u09CB\u0997\u09BF\u09A4\u09BE\u09DF \u0986\u09AE\u09BE\u09A6\u09C7\u09B0 \u09A1\u09BE\u0995\u09CD\u09A4\u09BE\u09B0 \u09AC\u09BE\u099C\u09BE\u09B0 \u09A5\u09BE\u0995\u09C1\u0995 \u09A8\u09BF\u09B0\u09BE\u09AA\u09A6, \u09AA\u09B0\u09BF\u099A\u09CD\u099B\u09A8\u09CD\u09A8 \u0993 \u09B8\u09C1\u09A8\u09CD\u09A6\u09B0\u0964 \u2014 \u09AC\u09BE\u099C\u09BE\u09B0 \u0995\u09B0\u09CD\u09A4\u09C3\u09AA\u0995\u09CD\u09B7, \u09AE\u09C3\u09A7\u09BE\u09B0\u09B9\u09BE\u099F, \u09AE\u09C1\u09B2\u09BE\u09A6\u09C0, \u09AC\u09B0\u09BF\u09B6\u09BE\u09B2\u0964",
      priority: "urgent",
      createdAt: today,
      createdBy: "\u09AC\u09BE\u099C\u09BE\u09B0 \u0995\u09B0\u09CD\u09A4\u09C3\u09AA\u0995\u09CD\u09B7"
    },
    {
      id: "ntc_" + crypto3.randomUUID().slice(0, 8),
      title: "\u09AA\u09CD\u09B0\u09A4\u09BF \u09AE\u09BE\u09B8\u09C7\u09B0 \u09EB \u09A4\u09BE\u09B0\u09BF\u0996\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u09AD\u09BE\u09DC\u09BE \u09AA\u09B0\u09BF\u09B6\u09CB\u09A7\u09C7\u09B0 \u0985\u09A8\u09C1\u09B0\u09CB\u09A7",
      body: "\u09A1\u09BE\u0995\u09CD\u09A4\u09BE\u09B0 \u09AC\u09BE\u099C\u09BE\u09B0\u09C7\u09B0 \u09B8\u0995\u09B2 \u09B8\u09AE\u09CD\u09AE\u09BE\u09A8\u09BF\u09A4 \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09AD\u09BE\u0987\u09A6\u09C7\u09B0 \u099C\u09BE\u09A8\u09BE\u09A8\u09CB \u09AF\u09BE\u099A\u09CD\u099B\u09C7 \u09AF\u09C7, \u09AA\u09CD\u09B0\u09A4\u09BF \u09AE\u09BE\u09B8\u09C7\u09B0 \u09EB \u09A4\u09BE\u09B0\u09BF\u0996\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u09A6\u09CB\u0995\u09BE\u09A8 \u09AD\u09BE\u09DC\u09BE \u0993 \u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE \u09AC\u09BF\u09B2 \u09AA\u09B0\u09BF\u09B6\u09CB\u09A7 \u0995\u09B0\u09C7 \u09B0\u09B8\u09BF\u09A6 \u09B8\u0982\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09BE\u09B0 \u0985\u09A8\u09C1\u09B0\u09CB\u09A7 \u0995\u09B0\u09BE \u09B9\u09B2\u09CB\u0964 \u09B8\u09AE\u09DF\u09AE\u09A4\u09CB \u09AD\u09BE\u09DC\u09BE \u09A6\u09BF\u09B2\u09C7 \u09B9\u09BF\u09B8\u09BE\u09AC \u09AA\u09B0\u09BF\u09B7\u09CD\u0995\u09BE\u09B0 \u09A5\u09BE\u0995\u09C7 \u0993 \u09B8\u09AC\u09BE\u09B0 \u099C\u09A8\u09CD\u09AF \u09B8\u09C1\u09AC\u09BF\u09A7\u09BE \u09B9\u09DF\u0964",
      priority: "urgent",
      createdAt: today,
      createdBy: "\u09AC\u09BE\u099C\u09BE\u09B0 \u0995\u09B0\u09CD\u09A4\u09C3\u09AA\u0995\u09CD\u09B7"
    }
  ];
  const complaints = [
    {
      id: "cmp_" + crypto3.randomUUID().slice(0, 8),
      shopId: s3Id,
      tenantId: t3Id,
      subject: "\u09B8\u09BE\u09AE\u09A8\u09C7\u09B0 \u09B2\u09BE\u0987\u099F\u09C7\u09B0 \u09B8\u09C1\u0987\u099A \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE",
      description: "\u09B8\u09A8\u09CD\u09A7\u09CD\u09AF\u09BE\u09B0 \u09B8\u09AE\u09DF \u09B8\u09C1\u0987\u099A \u099A\u09BE\u09AA\u09B2\u09C7 \u09B2\u09BE\u0987\u099F \u099C\u09CD\u09AC\u09B2\u099B\u09C7 \u09A8\u09BE\u0964 \u098F\u0995\u099F\u09C1 \u09A6\u09C7\u0996\u09BF\u09DF\u09C7 \u09A6\u09C7\u09AC\u09C7\u09A8\u0964",
      status: "open",
      adminReply: "",
      createdAt: today,
      updatedAt: today
    }
  ];
  return { shops, tenants, invoices, payments, notices, complaints };
}

// src/utils/monthlyRollover.ts
function getDhakaDateParts(now = /* @__PURE__ */ new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(now);
    const map = {};
    for (const part of parts) {
      map[part.type] = part.value;
    }
    if (map.year && map.month && map.day) {
      return { year: map.year, month: map.month, day: map.day };
    }
  } catch {
  }
  return null;
}
function getBangladeshMonthKey(now = /* @__PURE__ */ new Date()) {
  const parts = getDhakaDateParts(now);
  if (parts) {
    return `${parts.year}-${parts.month}`;
  }
  return getCurrentMonthKey(now);
}
function getBangladeshTodayIso(now = /* @__PURE__ */ new Date()) {
  const parts = getDhakaDateParts(now);
  if (parts) {
    return `${parts.year}-${parts.month}-${parts.day}`;
  }
  return getLocalTodayIso(now);
}
function getOwnMonthlyCharges(inv) {
  return Math.max(0, Math.round(inv.baseRent || 0)) + Math.max(0, Math.round(inv.electricityBill || 0)) + Math.max(0, Math.round(inv.waterBill || 0)) + Math.max(0, Math.round(inv.serviceCharge || 0)) + Math.max(0, Math.round(inv.otherCharge || 0));
}
function calculateShopCarryForwardDue(shopId, targetMonth, invoices, payments) {
  const priorInvoices = invoices.filter((inv) => inv.shopId === shopId && inv.month < targetMonth).sort((a, b) => a.month.localeCompare(b.month) || a.createdAt.localeCompare(b.createdAt));
  if (priorInvoices.length === 0) return 0;
  const priorInvoiceIds = new Set(priorInvoices.map((inv) => inv.id));
  const openingBalance = Math.max(0, Math.round(priorInvoices[0].previousDue || 0));
  const totalCharges = openingBalance + priorInvoices.reduce((sum, inv) => sum + getOwnMonthlyCharges(inv), 0);
  const totalApprovedPaid = payments.filter((p) => p.status === "approved" && priorInvoiceIds.has(p.invoiceId)).reduce((sum, p) => sum + Math.max(0, Math.round(p.amount || 0)), 0);
  return Math.max(0, totalCharges - totalApprovedPaid);
}
function planMonthlyInvoices(params) {
  const safeDueDay = Math.min(28, Math.max(1, Math.round(Number(params.defaultDueDay) || 5)));
  const dueDayStr = String(safeDueDay).padStart(2, "0");
  const today = params.todayIso || getBangladeshTodayIso();
  const existingByShopMonth = new Set(
    params.invoices.filter((inv) => inv.month === params.targetMonth).map((inv) => inv.shopId)
  );
  const created = [];
  for (const shop of params.shops) {
    if (shop.status !== "occupied" || !shop.tenantId) continue;
    if (existingByShopMonth.has(shop.id)) continue;
    const priorDue = calculateShopCarryForwardDue(
      shop.id,
      params.targetMonth,
      params.invoices,
      params.payments
    );
    created.push({
      id: params.makeId(),
      shopId: shop.id,
      tenantId: shop.tenantId,
      month: params.targetMonth,
      baseRent: Math.max(0, Math.round(shop.monthlyRent || 0)),
      electricityBill: 0,
      waterBill: 0,
      serviceCharge: Math.max(0, Math.round(shop.defaultServiceCharge || 0)),
      otherCharge: 0,
      previousDue: priorDue,
      note: "",
      dueDate: `${params.targetMonth}-${dueDayStr}`,
      createdAt: today
    });
  }
  return {
    targetMonth: params.targetMonth,
    created
  };
}

// src/utils/emailSettings.ts
var EMAIL_NOTIFICATION_CATEGORIES = [
  {
    id: "rent_reminder",
    labelBn: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AD\u09BE\u09DC\u09BE\u09B0 \u09AC\u09BF\u09B2 \u0993 \u09B0\u09BF\u09AE\u09BE\u0987\u09A8\u09CD\u09A1\u09BE\u09B0",
    labelEn: "Monthly rent bills & reminders"
  },
  {
    id: "payments",
    labelBn: "\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u0985\u09A8\u09C1\u09B0\u09CB\u09A7 \u0993 \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09A8",
    labelEn: "Payment requests & approvals"
  },
  {
    id: "notices",
    labelBn: "\u09AC\u09BE\u099C\u09BE\u09B0\u09C7\u09B0 \u099C\u09B0\u09C1\u09B0\u09BF \u09A8\u09CB\u099F\u09BF\u09B6",
    labelEn: "Market urgent notices"
  },
  {
    id: "complaints",
    labelBn: "\u0985\u09AD\u09BF\u09AF\u09CB\u0997 \u0993 \u09AE\u09C7\u09B0\u09BE\u09AE\u09A4 \u0986\u09AA\u09A1\u09C7\u099F",
    labelEn: "Complaints & repair updates"
  }
];
var VALID_CATEGORY_IDS = new Set(
  EMAIL_NOTIFICATION_CATEGORIES.map((c) => c.id)
);
function createDefaultEmailPrefs() {
  return {
    email: "",
    enabled: false,
    mode: "all",
    selected: ["rent_reminder", "payments"]
  };
}
function normalizeEmailString(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase().slice(0, 120);
}
function isValidEmailAddress(raw) {
  const email = normalizeEmailString(raw);
  if (!email) return false;
  if (email.length > 120) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}
function normalizeEmailPrefs(raw) {
  const defaults = createDefaultEmailPrefs();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return defaults;
  }
  const candidate = raw;
  const email = normalizeEmailString(candidate.email);
  const mode = candidate.mode === "selected" ? "selected" : "all";
  const rawSelected = Array.isArray(candidate.selected) ? candidate.selected : defaults.selected;
  const deduped = [];
  for (const item of rawSelected) {
    if (VALID_CATEGORY_IDS.has(item) && !deduped.includes(item)) {
      deduped.push(item);
    }
  }
  const enabled = Boolean(candidate.enabled) && isValidEmailAddress(email);
  return {
    email,
    enabled,
    mode,
    selected: deduped.length > 0 ? deduped : defaults.selected
  };
}

// server.ts
function runAutomaticMonthlyUpdate() {
  const store = getStore();
  if (store.settings.autoMonthlyBilling === false) return 0;
  const targetMonth = getBangladeshMonthKey();
  const occupiedCount = store.shops.filter((s) => s.status === "occupied" && Boolean(s.tenantId)).length;
  if (occupiedCount === 0) return 0;
  const plan = planMonthlyInvoices({
    shops: store.shops,
    invoices: store.invoices,
    payments: store.payments,
    targetMonth,
    defaultDueDay: store.settings.defaultDueDay || 5,
    todayIso: getBangladeshTodayIso(),
    makeId: () => "inv_" + crypto4.randomUUID().slice(0, 8)
  });
  if (plan.created.length > 0) {
    store.invoices.push(...plan.created);
    store.settings.lastAutoBillingMonth = targetMonth;
    store.settings.lastAutoBillingAt = (/* @__PURE__ */ new Date()).toISOString();
    store.settings.lastAutoBillingCreated = plan.created.length;
    saveStore(store);
    return plan.created.length;
  }
  if (store.settings.lastAutoBillingMonth !== targetMonth) {
    store.settings.lastAutoBillingMonth = targetMonth;
    store.settings.lastAutoBillingAt = (/* @__PURE__ */ new Date()).toISOString();
    store.settings.lastAutoBillingCreated = 0;
    saveStore(store);
  }
  return 0;
}
var PORT = Number(process.env.PORT) || 3e3;
var ALLOWED_METHODS = ["cash", "bkash", "nagad", "rocket", "bank"];
var ALLOWED_COMPLAINT_STATUSES = ["open", "in_progress", "resolved"];
function cleanText(raw, maxLen) {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, maxLen);
}
function cleanAmount(raw, max = 1e7) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, Math.round(n));
}
function isMonthKey(raw) {
  return typeof raw === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw);
}
function getEnvAdmin() {
  const rawPhone = (process.env.ADMIN_PHONE || "").trim();
  const password = process.env.ADMIN_PASSWORD || "";
  if (!rawPhone || !password) return null;
  const phone = normalizePhone(rawPhone);
  if (!isValidBangladeshiPhone(phone)) return null;
  return { phone, password };
}
function isSetupRequired() {
  const envAdmin = getEnvAdmin();
  if (envAdmin) return false;
  return !getStore().admin;
}
var app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "512kb" }));
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});
app.get("/api/auth/status", (req, res) => {
  const store = getStore();
  let user = null;
  const cookieToken = extractCookieToken(req);
  if (cookieToken) {
    const session = verifySessionToken(cookieToken);
    if (session?.role === "admin") {
      user = {
        id: session.userId,
        role: "admin",
        name: session.name,
        phone: session.phone,
        marketName: store.settings.marketName
      };
    } else if (session?.role === "tenant" && session.tenantId) {
      const tenant = store.tenants.find((t) => t.id === session.tenantId && t.isActive);
      if (tenant) {
        user = {
          id: tenant.id,
          role: "tenant",
          name: tenant.name,
          phone: tenant.phone,
          tenantId: tenant.id,
          shopId: tenant.shopId ?? void 0,
          marketName: store.settings.marketName
        };
      }
    }
  }
  res.json({
    setupRequired: isSetupRequired(),
    marketName: store.settings.marketName,
    address: store.settings.address,
    usingEnvAdmin: Boolean(getEnvAdmin()),
    applicationAgreement: normalizeApplicationAgreement(store.settings.applicationAgreement),
    settingsUpdatedAt: store.settings.updatedAt,
    agreementUpdatedAt: store.settings.agreementUpdatedAt,
    user
  });
});
app.post("/api/auth/setup-admin", (req, res) => {
  if (!isSetupRequired()) {
    res.status(409).json({ error: "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u0986\u0997\u09C7\u0987 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
    return;
  }
  const name = cleanText(req.body?.name, 80);
  const marketName = cleanText(req.body?.marketName, 100);
  const marketAddress = cleanText(req.body?.address, 160);
  const rawPhone = cleanText(req.body?.phone, 24);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const includeSample = Boolean(req.body?.includeSample);
  const phone = normalizePhone(rawPhone);
  if (!name) {
    res.status(400).json({ error: "\u09AE\u09BE\u09B2\u09BF\u0995/\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8\u09C7\u09B0 \u09A8\u09BE\u09AE \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  if (!isValidBangladeshiPhone(phone)) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09E7\u09E7 \u09A1\u09BF\u099C\u09BF\u099F\u09C7\u09B0 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09BF\u09A8 (\u09AF\u09C7\u09AE\u09A8: 017XXXXXXXX)\u0964" });
    return;
  }
  if (password.length < 6 || password.length > 72) {
    res.status(400).json({ error: "\u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09EC \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964" });
    return;
  }
  const store = getStore();
  const { hash, salt } = hashPassword(password);
  const adminId = "admin_" + crypto4.randomUUID().slice(0, 8);
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  store.admin = {
    id: adminId,
    name,
    phone,
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: today
  };
  store.settings.ownerName = name;
  store.settings.ownerPhone = phone;
  if (marketName) store.settings.marketName = marketName;
  if (marketAddress) store.settings.address = marketAddress;
  if (includeSample && store.shops.length === 0) {
    const sample = buildSampleMarketData();
    store.shops = sample.shops;
    store.tenants = sample.tenants;
    store.invoices = sample.invoices;
    store.payments = sample.payments;
    store.notices = sample.notices;
    store.complaints = sample.complaints;
  }
  saveStore(store);
  const token = signSessionToken({
    userId: adminId,
    role: "admin",
    name,
    phone
  });
  const user = {
    id: adminId,
    role: "admin",
    name,
    phone,
    marketName: store.settings.marketName
  };
  setSessionCookie(req, res, token);
  res.status(201).json({ token, user });
});
app.post("/api/auth/login", (req, res) => {
  const rawPhone = cleanText(req.body?.phone, 24);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const requestedRole = req.body?.role === "admin" || req.body?.role === "tenant" ? req.body.role : null;
  const phone = normalizePhone(rawPhone);
  if (!isValidBangladeshiPhone(phone)) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09E7\u09E7 \u09A1\u09BF\u099C\u09BF\u099F\u09C7\u09B0 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09BF\u09A8\u0964" });
    return;
  }
  if (!password) {
    res.status(400).json({ error: "\u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  const throttleKey = `${req.ip || "ip"}:${phone}`;
  if (!checkLoginThrottle(throttleKey)) {
    res.status(429).json({ error: "\u0985\u09A8\u09C7\u0995\u09AC\u09BE\u09B0 \u09AD\u09C1\u09B2 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u09EB \u09AE\u09BF\u09A8\u09BF\u099F \u09AA\u09B0 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" });
    return;
  }
  const store = getStore();
  const envAdmin = getEnvAdmin();
  if (!requestedRole || requestedRole === "admin") {
    if (envAdmin && phone === envAdmin.phone && verifyEnvSecret(password, envAdmin.password)) {
      clearFailedLogin(throttleKey);
      const adminName = store.settings.ownerName || "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8";
      const token = signSessionToken({
        userId: "env_admin",
        role: "admin",
        name: adminName,
        phone: envAdmin.phone
      });
      setSessionCookie(req, res, token);
      res.json({
        token,
        user: {
          id: "env_admin",
          role: "admin",
          name: adminName,
          phone: envAdmin.phone,
          marketName: store.settings.marketName
        }
      });
      return;
    }
    if (!envAdmin && store.admin && phone === store.admin.phone && verifyPassword(password, store.admin.passwordHash, store.admin.passwordSalt)) {
      clearFailedLogin(throttleKey);
      const token = signSessionToken({
        userId: store.admin.id,
        role: "admin",
        name: store.admin.name,
        phone: store.admin.phone
      });
      setSessionCookie(req, res, token);
      res.json({
        token,
        user: {
          id: store.admin.id,
          role: "admin",
          name: store.admin.name,
          phone: store.admin.phone,
          marketName: store.settings.marketName
        }
      });
      return;
    }
  }
  if (!requestedRole || requestedRole === "tenant") {
    const matchedTenant = store.tenants.find((t) => t.phone === phone);
    if (matchedTenant && matchedTenant.passwordHash && matchedTenant.passwordSalt) {
      if (verifyPassword(password, matchedTenant.passwordHash, matchedTenant.passwordSalt)) {
        if (matchedTenant.approvalStatus === "pending") {
          clearFailedLogin(throttleKey);
          res.status(403).json({
            error: "\u0986\u09AA\u09A8\u09BE\u09B0 \u0986\u09AC\u09C7\u09A6\u09A8 \u0993 \u099A\u09C1\u0995\u09CD\u09A4\u09BF\u09A8\u09BE\u09AE\u09BE \u098F\u0996\u09A8\u09CB \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09A8\u09C7\u09B0 \u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09BE\u09DF \u0986\u099B\u09C7\u0964 \u09AC\u09BE\u099C\u09BE\u09B0 \u0995\u09B0\u09CD\u09A4\u09C3\u09AA\u0995\u09CD\u09B7 (\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8) \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09A8 \u0995\u09B0\u09B2\u09C7 \u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u0993 \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u09A6\u09BF\u09DF\u09C7 \u09A2\u09C1\u0995\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964"
          });
          return;
        }
        if (matchedTenant.approvalStatus === "rejected") {
          clearFailedLogin(throttleKey);
          res.status(403).json({
            error: "\u0986\u09AA\u09A8\u09BE\u09B0 \u0986\u09AC\u09C7\u09A6\u09A8\u099F\u09BF \u09AC\u09BE\u09A4\u09BF\u09B2 \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u09AC\u09BF\u09B8\u09CD\u09A4\u09BE\u09B0\u09BF\u09A4 \u099C\u09BE\u09A8\u09A4\u09C7 \u09AC\u09BE\u099C\u09BE\u09B0 \u0995\u09B0\u09CD\u09A4\u09C3\u09AA\u0995\u09CD\u09B7\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09AF\u09CB\u0997\u09BE\u09AF\u09CB\u0997 \u0995\u09B0\u09C1\u09A8\u0964"
          });
          return;
        }
        if (!matchedTenant.isActive) {
          clearFailedLogin(throttleKey);
          res.status(403).json({
            error: "\u098F\u0987 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F\u099F\u09BF \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8\u09C7 \u09A8\u09BF\u09B7\u09CD\u0995\u09CD\u09B0\u09BF\u09DF \u0986\u099B\u09C7\u0964 \u09AC\u09BE\u099C\u09BE\u09B0 \u0995\u09B0\u09CD\u09A4\u09C3\u09AA\u0995\u09CD\u09B7\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09AF\u09CB\u0997\u09BE\u09AF\u09CB\u0997 \u0995\u09B0\u09C1\u09A8\u0964"
          });
          return;
        }
        clearFailedLogin(throttleKey);
        const token = signSessionToken({
          userId: matchedTenant.id,
          role: "tenant",
          name: matchedTenant.name,
          phone: matchedTenant.phone,
          tenantId: matchedTenant.id
        });
        setSessionCookie(req, res, token);
        res.json({
          token,
          user: {
            id: matchedTenant.id,
            role: "tenant",
            name: matchedTenant.name,
            phone: matchedTenant.phone,
            tenantId: matchedTenant.id,
            shopId: matchedTenant.shopId ?? void 0,
            marketName: store.settings.marketName
          }
        });
        return;
      }
    }
  }
  recordFailedLogin(throttleKey);
  res.status(401).json({ error: "\u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u0985\u09A5\u09AC\u09BE \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u09B8\u09A0\u09BF\u0995 \u09A8\u09DF\u0964" });
});
app.post("/api/auth/register-tenant", (req, res) => {
  const name = cleanText(req.body?.name, 80);
  const businessName = cleanText(req.body?.businessName, 80);
  const address = cleanText(req.body?.address, 160);
  const rawPhone = cleanText(req.body?.phone, 24);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const agreedToTerms = req.body?.agreedToTerms === true;
  const phone = normalizePhone(rawPhone);
  if (!agreedToTerms) {
    res.status(400).json({
      error: '\u0986\u09AC\u09C7\u09A6\u09A8 \u099C\u09AE\u09BE \u09A6\u09BF\u09A4\u09C7 \u09AA\u09CD\u09B0\u09A5\u09AE\u09C7 \u09A8\u09BF\u09B0\u09CD\u09A6\u09C7\u09B6\u09A8\u09BE \u0993 \u099A\u09C1\u0995\u09CD\u09A4\u09BF\u09A8\u09BE\u09AE\u09BE\u09DF "\u09B9\u09CD\u09AF\u09BE\u0981" \u099F\u09BF\u0995 \u09A6\u09BF\u09DF\u09C7 \u09B8\u09AE\u09CD\u09AE\u09A4\u09BF \u09A6\u09BF\u09A8\u0964'
    });
    return;
  }
  if (!name) {
    res.status(400).json({ error: "\u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09BE\u09AE \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  if (!isValidBangladeshiPhone(phone)) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09E7\u09E7 \u09A1\u09BF\u099C\u09BF\u099F\u09C7\u09B0 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09BF\u09A8 (\u09AF\u09C7\u09AE\u09A8: 017XXXXXXXX)\u0964" });
    return;
  }
  if (password.length < 6 || password.length > 72) {
    res.status(400).json({ error: "\u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09EC \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964" });
    return;
  }
  const store = getStore();
  const envAdmin = getEnvAdmin();
  if (envAdmin && envAdmin.phone === phone || store.admin && store.admin.phone === phone) {
    res.status(409).json({ error: "\u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0\u099F\u09BF \u0986\u0997\u09C7\u0987 \u09A8\u09BF\u09AC\u09A8\u09CD\u09A7\u09BF\u09A4 \u0986\u099B\u09C7\u0964 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
    return;
  }
  const existing = store.tenants.find((t) => t.phone === phone && t.approvalStatus !== "rejected");
  if (existing) {
    if (existing.approvalStatus === "pending") {
      res.status(409).json({
        error: "\u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09BF\u09DF\u09C7 \u0986\u0997\u09C7\u0987 \u0986\u09AC\u09C7\u09A6\u09A8 \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u2014\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8 \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09A8\u09C7\u09B0 \u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09BE\u09DF \u0986\u099B\u09C7\u0964"
      });
      return;
    }
    res.status(409).json({
      error: "\u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0\u099F\u09BF \u0986\u0997\u09C7\u0987 \u09AF\u09C1\u0995\u09CD\u09A4 \u0986\u099B\u09C7\u0964 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8 \u0985\u09A5\u09AC\u09BE \u09AC\u09BE\u099C\u09BE\u09B0 \u0995\u09B0\u09CD\u09A4\u09C3\u09AA\u0995\u09CD\u09B7\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09AF\u09CB\u0997\u09BE\u09AF\u09CB\u0997 \u0995\u09B0\u09C1\u09A8\u0964"
    });
    return;
  }
  const { hash, salt } = hashPassword(password);
  const tenantId = "ten_" + crypto4.randomUUID().slice(0, 8);
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  store.tenants = store.tenants.filter((t) => !(t.phone === phone && t.approvalStatus === "rejected"));
  store.tenants.push({
    id: tenantId,
    name,
    businessName,
    phone,
    nid: "",
    address: address || store.settings.address || "",
    shopId: null,
    advancePaid: 0,
    moveInDate: today,
    hasPassword: true,
    passwordHash: hash,
    passwordSalt: salt,
    isActive: false,
    approvalStatus: "pending",
    agreedToTerms: true,
    agreedAt: today,
    createdAt: today
  });
  saveStore(store);
  const agreement = normalizeApplicationAgreement(store.settings.applicationAgreement);
  res.status(201).json({
    pendingApproval: true,
    message: agreement.pendingMessageBn
  });
});
app.get("/api/auth/me", requireAuth, (req, res) => {
  const session = req.sessionUser;
  const store = getStore();
  if (session.role === "admin") {
    res.json({
      user: {
        id: session.userId,
        role: "admin",
        name: session.name,
        phone: session.phone,
        marketName: store.settings.marketName
      }
    });
    return;
  }
  const tenant = store.tenants.find((t) => t.id === session.tenantId && t.isActive);
  if (!tenant) {
    res.status(401).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F\u099F\u09BF \u09B8\u0995\u09CD\u09B0\u09BF\u09DF \u09A8\u09DF\u0964" });
    return;
  }
  res.json({
    user: {
      id: tenant.id,
      role: "tenant",
      name: tenant.name,
      phone: tenant.phone,
      tenantId: tenant.id,
      shopId: tenant.shopId ?? void 0,
      marketName: store.settings.marketName
    }
  });
});
app.post("/api/auth/logout", (req, res) => {
  const bearer = extractBearerToken(req);
  const cookie = extractCookieToken(req);
  if (bearer) revokeToken(bearer);
  if (cookie) revokeToken(cookie);
  clearSessionCookie(req, res);
  res.json({ ok: true });
});
app.post("/api/auth/change-password", requireAuth, (req, res) => {
  const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  if (newPassword.length < 6 || newPassword.length > 72) {
    res.status(400).json({ error: "\u09A8\u09A4\u09C1\u09A8 \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09EC \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964" });
    return;
  }
  const store = getStore();
  const session = req.sessionUser;
  if (session.role === "admin") {
    if (getEnvAdmin()) {
      res.status(400).json({ error: "\u09AA\u09B0\u09BF\u09AC\u09C7\u09B6 \u09B8\u09C7\u099F\u09BF\u0982\u09B8 (ADMIN_PASSWORD) \u09A5\u09C7\u0995\u09C7 \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u09AA\u09B0\u09BF\u09AC\u09B0\u09CD\u09A4\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
      return;
    }
    if (!store.admin || !verifyPassword(currentPassword, store.admin.passwordHash, store.admin.passwordSalt)) {
      res.status(400).json({ error: "\u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8 \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u09B8\u09A0\u09BF\u0995 \u09A8\u09DF\u0964" });
      return;
    }
    const { hash: hash2, salt: salt2 } = hashPassword(newPassword);
    store.admin.passwordHash = hash2;
    store.admin.passwordSalt = salt2;
    saveStore(store);
    res.json({ ok: true });
    return;
  }
  const tenant = store.tenants.find((t) => t.id === session.tenantId);
  if (!tenant || !verifyPassword(currentPassword, tenant.passwordHash, tenant.passwordSalt)) {
    res.status(400).json({ error: "\u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8 \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u09B8\u09A0\u09BF\u0995 \u09A8\u09DF\u0964" });
    return;
  }
  const { hash, salt } = hashPassword(newPassword);
  tenant.passwordHash = hash;
  tenant.passwordSalt = salt;
  tenant.hasPassword = true;
  saveStore(store);
  res.json({ ok: true });
});
app.post("/api/profile/avatar", requireAuth, (req, res) => {
  const raw = typeof req.body?.avatarData === "string" ? req.body.avatarData.trim() : "";
  const isValidDataUrl = raw === "" || raw.length <= 2e5 && /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw);
  if (!isValidDataUrl) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 JPG, PNG \u0985\u09A5\u09AC\u09BE WebP \u099B\u09AC\u09BF \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09C1\u09A8 (\u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A \u09E8\u09E6\u09E6 \u0995\u09C7\u09AC\u09BF)\u0964" });
    return;
  }
  const store = getStore();
  const session = req.sessionUser;
  if (session.role === "admin") {
    store.settings.ownerAvatar = raw || "/owner-avatar.jpg";
    store.settings.ownerAvatarUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
    saveStore(store);
    res.json({
      ok: true,
      avatarUrl: store.settings.ownerAvatar,
      updatedAt: store.settings.ownerAvatarUpdatedAt
    });
    return;
  }
  const tenant = store.tenants.find((t) => t.id === session.tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  tenant.avatarUrl = raw;
  tenant.avatarUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveStore(store);
  res.json({ ok: true, avatarUrl: tenant.avatarUrl, updatedAt: tenant.avatarUpdatedAt });
});
app.get("/api/profile/email-prefs", requireAuth, (req, res) => {
  const store = getStore();
  const session = req.sessionUser;
  if (session.role === "admin") {
    res.json({ prefs: normalizeEmailPrefs(store.admin?.emailPrefs) });
    return;
  }
  const tenant = store.tenants.find((t) => t.id === session.tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  res.json({ prefs: normalizeEmailPrefs(tenant.emailPrefs) });
});
app.put("/api/profile/email-prefs", requireAuth, (req, res) => {
  const store = getStore();
  const session = req.sessionUser;
  const rawEmail = normalizeEmailString(req.body?.email);
  const rawEnabled = Boolean(req.body?.enabled);
  if (rawEmail && !isValidEmailAddress(rawEmail)) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u0987\u09AE\u09C7\u0987\u09B2 \u09A0\u09BF\u0995\u09BE\u09A8\u09BE \u09B2\u09BF\u0996\u09C1\u09A8 (\u09AF\u09C7\u09AE\u09A8: name@gmail.com)\u0964" });
    return;
  }
  if (rawEnabled && !isValidEmailAddress(rawEmail)) {
    res.status(400).json({ error: "\u0987\u09AE\u09C7\u0987\u09B2 \u09A8\u09CB\u099F\u09BF\u09AB\u09BF\u0995\u09C7\u09B6\u09A8 \u099A\u09BE\u09B2\u09C1 \u0995\u09B0\u09A4\u09C7 \u0986\u0997\u09C7 \u098F\u0995\u099F\u09BF \u09B8\u09A0\u09BF\u0995 \u0987\u09AE\u09C7\u0987\u09B2 \u09A0\u09BF\u0995\u09BE\u09A8\u09BE \u09A6\u09BF\u09A8\u0964" });
    return;
  }
  const prefs = normalizeEmailPrefs({
    email: rawEmail,
    enabled: rawEnabled,
    mode: req.body?.mode,
    selected: req.body?.selected
  });
  if (session.role === "admin") {
    if (!store.admin) {
      res.status(404).json({ error: "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    store.admin.emailPrefs = prefs;
    saveStore(store);
    res.json({ ok: true, prefs });
    return;
  }
  const tenant = store.tenants.find((t) => t.id === session.tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  tenant.emailPrefs = prefs;
  tenant.emailPrefsUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveStore(store);
  res.json({ ok: true, prefs, updatedAt: tenant.emailPrefsUpdatedAt });
});
app.get("/api/admin/dashboard", requireAuth, requireAdmin, (_req, res) => {
  runAutomaticMonthlyUpdate();
  const store = getStore();
  res.json({
    settings: store.settings,
    shops: store.shops,
    tenants: store.tenants.map(toSafeTenant),
    invoices: store.invoices,
    payments: store.payments,
    notices: [...store.notices].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    complaints: [...store.complaints].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    adminEmailPrefs: normalizeEmailPrefs(store.admin?.emailPrefs)
  });
});
app.post("/api/admin/seed-sample", requireAuth, requireAdmin, (_req, res) => {
  const store = getStore();
  if (store.shops.length > 0) {
    res.status(409).json({ error: "\u0987\u09A4\u09BF\u09AE\u09A7\u09CD\u09AF\u09C7\u0987 \u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u09A4\u09A5\u09CD\u09AF \u09AF\u09C1\u0995\u09CD\u09A4 \u0986\u099B\u09C7\u0964" });
    return;
  }
  const sample = buildSampleMarketData();
  store.shops = sample.shops;
  store.tenants = sample.tenants;
  store.invoices = sample.invoices;
  store.payments = sample.payments;
  store.notices = sample.notices;
  store.complaints = sample.complaints;
  saveStore(store);
  res.status(201).json({ ok: true, count: store.shops.length });
});
app.put("/api/admin/settings", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const marketName = cleanText(req.body?.marketName, 100);
  const address = cleanText(req.body?.address, 180);
  const ownerName = cleanText(req.body?.ownerName, 80);
  const bkashNumber = cleanText(req.body?.bkashNumber, 20);
  const nagadNumber = cleanText(req.body?.nagadNumber, 20);
  const defaultDueDay = Math.min(28, Math.max(1, Math.round(Number(req.body?.defaultDueDay) || 5)));
  const rawReminderDay = req.body?.rentReminderStartDay;
  const rentReminderStartDay = rawReminderDay !== void 0 && rawReminderDay !== "" ? Math.min(28, Math.max(1, Math.round(Number(rawReminderDay) || 4))) : store.settings.rentReminderStartDay || 4;
  if (marketName) store.settings.marketName = marketName;
  store.settings.address = address;
  if (ownerName) store.settings.ownerName = ownerName;
  store.settings.bkashNumber = bkashNumber ? normalizePhone(bkashNumber) : "";
  store.settings.nagadNumber = nagadNumber ? normalizePhone(nagadNumber) : "";
  store.settings.defaultDueDay = defaultDueDay;
  store.settings.rentReminderStartDay = rentReminderStartDay;
  if (typeof req.body?.autoMonthlyBilling === "boolean") {
    store.settings.autoMonthlyBilling = req.body.autoMonthlyBilling;
  }
  store.settings.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveStore(store);
  res.json({ settings: store.settings });
});
app.put("/api/admin/agreement", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const normalized = normalizeApplicationAgreement(req.body?.agreement);
  store.settings.applicationAgreement = normalized;
  store.settings.agreementUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveStore(store);
  res.json({ applicationAgreement: normalized, settings: store.settings });
});
app.post("/api/admin/payment-qr", requireAuth, requireAdmin, (req, res) => {
  const method = req.body?.method === "bkash" ? "bkash" : req.body?.method === "nagad" ? "nagad" : null;
  if (!method) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09AE\u09BE\u09A7\u09CD\u09AF\u09AE \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09C1\u09A8 (\u09AC\u09BF\u0995\u09BE\u09B6 \u09AC\u09BE \u09A8\u0997\u09A6)\u0964" });
    return;
  }
  const raw = typeof req.body?.qrData === "string" ? req.body.qrData.trim() : "";
  const isValidDataUrl = raw === "" || raw.length <= 3e5 && /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw);
  if (!isValidDataUrl) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 JPG, PNG \u0985\u09A5\u09AC\u09BE WebP QR \u099B\u09AC\u09BF \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09C1\u09A8 (\u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A \u09E9\u09E6\u09E6 \u0995\u09C7\u09AC\u09BF)\u0964" });
    return;
  }
  const store = getStore();
  if (method === "bkash") {
    store.settings.bkashQr = raw;
  } else {
    store.settings.nagadQr = raw;
  }
  saveStore(store);
  res.json({ ok: true, method, qrUrl: raw, settings: store.settings });
});
app.post("/api/admin/shops", requireAuth, requireAdmin, (req, res) => {
  const code = cleanText(req.body?.code, 20);
  const name = cleanText(req.body?.name, 80);
  const floor = cleanText(req.body?.floor, 40) || "\u09A8\u09BF\u099A \u09A4\u09B2\u09BE";
  const areaSqFt = cleanAmount(req.body?.areaSqFt, 1e5);
  const monthlyRent = cleanAmount(req.body?.monthlyRent);
  const defaultServiceCharge = cleanAmount(req.body?.defaultServiceCharge);
  if (!code || !name) {
    res.status(400).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u0993 \u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u09A8\u09BE\u09AE \u0986\u09AC\u09B6\u09CD\u09AF\u0995\u0964" });
    return;
  }
  const store = getStore();
  if (store.shops.some((s) => s.code.toLowerCase() === code.toLowerCase())) {
    res.status(409).json({ error: "\u098F\u0987 \u09A6\u09CB\u0995\u09BE\u09A8 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0\u099F\u09BF \u0986\u0997\u09C7\u0987 \u09AF\u09C1\u0995\u09CD\u09A4 \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
    return;
  }
  const shopId = "shop_" + crypto4.randomUUID().slice(0, 8);
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  let createdTenantId = null;
  const tenantPayload = req.body?.tenant;
  if (tenantPayload && cleanText(tenantPayload.name, 80)) {
    const tName = cleanText(tenantPayload.name, 80);
    const tPhone = normalizePhone(cleanText(tenantPayload.phone, 24));
    const tPassword = typeof tenantPayload.password === "string" ? tenantPayload.password : "";
    if (!isValidBangladeshiPhone(tPhone)) {
      res.status(400).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09B8\u09A0\u09BF\u0995 \u09E7\u09E7 \u09A1\u09BF\u099C\u09BF\u099F\u09C7\u09B0 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09BF\u09A8\u0964" });
      return;
    }
    if (store.tenants.some((t) => t.phone === tPhone && t.isActive)) {
      res.status(409).json({ error: "\u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0\u099F\u09BF \u0985\u09A8\u09CD\u09AF \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09AF\u09C1\u0995\u09CD\u09A4 \u0986\u099B\u09C7\u0964" });
      return;
    }
    if (store.admin && store.admin.phone === tPhone) {
      res.status(409).json({ error: "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8\u09C7\u09B0 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09B9\u09BF\u09B8\u09C7\u09AC\u09C7 \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09BE \u09AF\u09BE\u09AC\u09C7 \u09A8\u09BE\u0964" });
      return;
    }
    if (tPassword && (tPassword.length < 4 || tPassword.length > 72)) {
      res.status(400).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09EA \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964" });
      return;
    }
    const { hash, salt } = tPassword ? hashPassword(tPassword) : { hash: "", salt: "" };
    createdTenantId = "ten_" + crypto4.randomUUID().slice(0, 8);
    store.tenants.push({
      id: createdTenantId,
      name: tName,
      businessName: cleanText(tenantPayload.businessName, 80) || name,
      phone: tPhone,
      nid: cleanText(tenantPayload.nid, 30),
      address: cleanText(tenantPayload.address, 160),
      shopId,
      advancePaid: cleanAmount(tenantPayload.advancePaid),
      moveInDate: cleanText(tenantPayload.moveInDate, 10) || today,
      hasPassword: Boolean(hash),
      passwordHash: hash,
      passwordSalt: salt,
      isActive: true,
      createdAt: today
    });
  }
  const newShop = {
    id: shopId,
    code,
    name,
    floor,
    areaSqFt,
    monthlyRent,
    defaultServiceCharge,
    status: createdTenantId ? "occupied" : "vacant",
    tenantId: createdTenantId,
    createdAt: today
  };
  store.shops.push(newShop);
  saveStore(store);
  res.status(201).json({
    shop: newShop,
    tenant: createdTenantId ? toSafeTenant(store.tenants.find((t) => t.id === createdTenantId)) : null
  });
});
app.put("/api/admin/shops/:id", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const shop = store.shops.find((s) => s.id === req.params.id);
  if (!shop) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const code = cleanText(req.body?.code, 20);
  const name = cleanText(req.body?.name, 80);
  const floor = cleanText(req.body?.floor, 40);
  if (code && code.toLowerCase() !== shop.code.toLowerCase()) {
    if (store.shops.some((s) => s.id !== shop.id && s.code.toLowerCase() === code.toLowerCase())) {
      res.status(409).json({ error: "\u098F\u0987 \u09A6\u09CB\u0995\u09BE\u09A8 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0\u099F\u09BF \u0986\u0997\u09C7\u0987 \u09AC\u09CD\u09AF\u09AC\u09B9\u09C3\u09A4 \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
      return;
    }
    shop.code = code;
  }
  if (name) shop.name = name;
  if (floor) shop.floor = floor;
  if (req.body?.areaSqFt !== void 0) shop.areaSqFt = cleanAmount(req.body.areaSqFt, 1e5);
  if (req.body?.monthlyRent !== void 0) shop.monthlyRent = cleanAmount(req.body.monthlyRent);
  if (req.body?.defaultServiceCharge !== void 0) {
    shop.defaultServiceCharge = cleanAmount(req.body.defaultServiceCharge);
  }
  let updatedTenant = shop.tenantId ? store.tenants.find((t) => t.id === shop.tenantId) ?? null : null;
  if (req.body?.tenant && typeof req.body.tenant === "object") {
    const tName = cleanText(req.body.tenant.name, 80);
    const tBiz = cleanText(req.body.tenant.businessName, 80);
    const tAddress = cleanText(req.body.tenant.address, 160);
    const tPhoneRaw = cleanText(req.body.tenant.phone, 24);
    const tPhone = tPhoneRaw ? normalizePhone(tPhoneRaw) : "";
    const tAdvance = req.body.tenant.advancePaid !== void 0 ? cleanAmount(req.body.tenant.advancePaid) : void 0;
    const tPassword = typeof req.body.tenant.password === "string" ? req.body.tenant.password : "";
    if (tPhone && !isValidBangladeshiPhone(tPhone)) {
      res.status(400).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09B8\u09A0\u09BF\u0995 \u09E7\u09E7 \u09A1\u09BF\u099C\u09BF\u099F\u09C7\u09B0 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09BF\u09A8\u0964" });
      return;
    }
    if (tPassword && (tPassword.length < 4 || tPassword.length > 72)) {
      res.status(400).json({ error: "\u09B2\u0997\u0987\u09A8 \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09EA \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964" });
      return;
    }
    if (updatedTenant) {
      if (tPhone && tPhone !== updatedTenant.phone) {
        if (store.tenants.some((t) => t.id !== updatedTenant.id && t.phone === tPhone && t.isActive)) {
          res.status(409).json({ error: "\u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0\u099F\u09BF \u0985\u09A8\u09CD\u09AF \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09AF\u09C1\u0995\u09CD\u09A4\u0964" });
          return;
        }
        if (store.admin && store.admin.phone === tPhone) {
          res.status(409).json({ error: "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8\u09C7\u09B0 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09B9\u09BF\u09B8\u09C7\u09AC\u09C7 \u09A6\u09C7\u0993\u09DF\u09BE \u09AF\u09BE\u09AC\u09C7 \u09A8\u09BE\u0964" });
          return;
        }
        updatedTenant.phone = tPhone;
      }
      if (tName) updatedTenant.name = tName;
      if (req.body.tenant.businessName !== void 0) updatedTenant.businessName = tBiz;
      if (req.body.tenant.address !== void 0) updatedTenant.address = tAddress;
      if (tAdvance !== void 0) updatedTenant.advancePaid = tAdvance;
      if (tPassword) {
        const { hash, salt } = hashPassword(tPassword);
        updatedTenant.passwordHash = hash;
        updatedTenant.passwordSalt = salt;
        updatedTenant.hasPassword = true;
      }
    } else if (tName || tPhone) {
      if (!tName || !tPhone) {
        res.status(400).json({ error: "\u09A8\u09A4\u09C1\u09A8 \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09AF\u09C1\u0995\u09CD\u09A4 \u0995\u09B0\u09A4\u09C7 \u09A8\u09BE\u09AE \u0993 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09C1\u099F\u09CB\u0987 \u09A6\u09BF\u09A8\u0964" });
        return;
      }
      if (store.tenants.some((t) => t.phone === tPhone && t.isActive)) {
        res.status(409).json({ error: "\u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0\u099F\u09BF \u0986\u0997\u09C7\u0987 \u09A8\u09BF\u09AC\u09A8\u09CD\u09A7\u09BF\u09A4\u0964" });
        return;
      }
      if (store.admin && store.admin.phone === tPhone) {
        res.status(409).json({ error: "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8\u09C7\u09B0 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09B9\u09BF\u09B8\u09C7\u09AC\u09C7 \u09A6\u09C7\u0993\u09DF\u09BE \u09AF\u09BE\u09AC\u09C7 \u09A8\u09BE\u0964" });
        return;
      }
      const { hash, salt } = tPassword ? hashPassword(tPassword) : { hash: "", salt: "" };
      const tenantId = "ten_" + crypto4.randomUUID().slice(0, 8);
      updatedTenant = {
        id: tenantId,
        name: tName,
        businessName: tBiz || shop.name,
        phone: tPhone,
        nid: "",
        address: tAddress,
        shopId: shop.id,
        advancePaid: tAdvance ?? 0,
        moveInDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
        hasPassword: Boolean(tPassword),
        passwordHash: hash,
        passwordSalt: salt,
        isActive: true,
        createdAt: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
      };
      store.tenants.push(updatedTenant);
      shop.tenantId = tenantId;
      shop.status = "occupied";
    }
  }
  saveStore(store);
  res.json({ shop, tenant: updatedTenant ? toSafeTenant(updatedTenant) : null });
});
app.delete("/api/admin/shops/:id", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const idx = store.shops.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const shop = store.shops[idx];
  const shopId = shop.id;
  if (shop.tenantId) {
    const tenant = store.tenants.find((t) => t.id === shop.tenantId);
    if (tenant) tenant.shopId = null;
  }
  store.shops.splice(idx, 1);
  store.invoices = store.invoices.filter((inv) => inv.shopId !== shopId);
  store.payments = store.payments.filter((p) => p.shopId !== shopId);
  store.complaints = store.complaints.filter((c) => c.shopId !== shopId);
  saveStore(store);
  res.json({ ok: true });
});
app.post("/api/admin/tenants", requireAuth, requireAdmin, (req, res) => {
  const name = cleanText(req.body?.name, 80);
  const businessName = cleanText(req.body?.businessName, 80);
  const phone = normalizePhone(cleanText(req.body?.phone, 24));
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const shopId = cleanText(req.body?.shopId, 40) || null;
  const nid = cleanText(req.body?.nid, 30);
  const address = cleanText(req.body?.address, 160);
  const advancePaid = cleanAmount(req.body?.advancePaid);
  const moveInDate = cleanText(req.body?.moveInDate, 10) || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  if (!name) {
    res.status(400).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09A8\u09BE\u09AE \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  if (!isValidBangladeshiPhone(phone)) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09E7\u09E7 \u09A1\u09BF\u099C\u09BF\u099F\u09C7\u09B0 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09BF\u09A8\u0964" });
    return;
  }
  if (password.length < 4 || password.length > 72) {
    res.status(400).json({ error: "\u09B2\u0997\u0987\u09A8 \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09EA \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964" });
    return;
  }
  const store = getStore();
  if (store.tenants.some((t) => t.phone === phone && t.isActive)) {
    res.status(409).json({ error: "\u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0\u099F\u09BF \u0986\u0997\u09C7\u0987 \u09A8\u09BF\u09AC\u09A8\u09CD\u09A7\u09BF\u09A4\u0964" });
    return;
  }
  if (store.admin && store.admin.phone === phone) {
    res.status(409).json({ error: "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8\u09C7\u09B0 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09B9\u09BF\u09B8\u09C7\u09AC\u09C7 \u09A6\u09C7\u0993\u09DF\u09BE \u09AF\u09BE\u09AC\u09C7 \u09A8\u09BE\u0964" });
    return;
  }
  if (shopId) {
    const shop = store.shops.find((s) => s.id === shopId);
    if (!shop) {
      res.status(404).json({ error: "\u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09A6\u09CB\u0995\u09BE\u09A8\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    if (shop.tenantId) {
      const oldTenant = store.tenants.find((t) => t.id === shop.tenantId);
      if (oldTenant) oldTenant.shopId = null;
    }
  }
  const { hash, salt } = hashPassword(password);
  const tenantId = "ten_" + crypto4.randomUUID().slice(0, 8);
  const tenantRecord = {
    id: tenantId,
    name,
    businessName,
    phone,
    nid,
    address,
    shopId,
    advancePaid,
    moveInDate,
    hasPassword: true,
    passwordHash: hash,
    passwordSalt: salt,
    isActive: true,
    createdAt: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
  };
  store.tenants.push(tenantRecord);
  if (shopId) {
    const shop = store.shops.find((s) => s.id === shopId);
    if (shop) {
      shop.tenantId = tenantId;
      shop.status = "occupied";
    }
  }
  saveStore(store);
  res.status(201).json({ tenant: toSafeTenant(tenantRecord) });
});
app.put("/api/admin/tenants/:id", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const tenant = store.tenants.find((t) => t.id === req.params.id);
  if (!tenant) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const name = cleanText(req.body?.name, 80);
  const businessName = cleanText(req.body?.businessName, 80);
  const phoneRaw = cleanText(req.body?.phone, 24);
  if (phoneRaw) {
    const phone = normalizePhone(phoneRaw);
    if (!isValidBangladeshiPhone(phone)) {
      res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09E7\u09E7 \u09A1\u09BF\u099C\u09BF\u099F\u09C7\u09B0 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09BF\u09A8\u0964" });
      return;
    }
    if (store.tenants.some((t) => t.id !== tenant.id && t.phone === phone && t.isActive)) {
      res.status(409).json({ error: "\u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0\u099F\u09BF \u0985\u09A8\u09CD\u09AF \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09AF\u09C1\u0995\u09CD\u09A4\u0964" });
      return;
    }
    tenant.phone = phone;
  }
  if (name) tenant.name = name;
  if (req.body?.businessName !== void 0) tenant.businessName = businessName;
  if (req.body?.nid !== void 0) tenant.nid = cleanText(req.body.nid, 30);
  if (req.body?.address !== void 0) tenant.address = cleanText(req.body.address, 160);
  if (req.body?.advancePaid !== void 0) tenant.advancePaid = cleanAmount(req.body.advancePaid);
  if (req.body?.isActive !== void 0) tenant.isActive = Boolean(req.body.isActive);
  if (req.body?.shopId !== void 0) {
    const newShopId = cleanText(req.body.shopId, 40) || null;
    if (tenant.shopId && tenant.shopId !== newShopId) {
      const oldShop = store.shops.find((s) => s.id === tenant.shopId);
      if (oldShop && oldShop.tenantId === tenant.id) {
        oldShop.tenantId = null;
        oldShop.status = "vacant";
      }
    }
    if (newShopId) {
      const newShop = store.shops.find((s) => s.id === newShopId);
      if (newShop) {
        if (newShop.tenantId && newShop.tenantId !== tenant.id) {
          const prevTenant = store.tenants.find((t) => t.id === newShop.tenantId);
          if (prevTenant) prevTenant.shopId = null;
        }
        newShop.tenantId = tenant.id;
        newShop.status = "occupied";
      }
    }
    tenant.shopId = newShopId;
  }
  saveStore(store);
  res.json({ tenant: toSafeTenant(tenant) });
});
app.post("/api/admin/tenants/:id/reset-password", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const tenant = store.tenants.find((t) => t.id === req.params.id);
  if (!tenant) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const newPassword = typeof req.body?.password === "string" ? req.body.password : "";
  if (newPassword.length < 4 || newPassword.length > 72) {
    res.status(400).json({ error: "\u09A8\u09A4\u09C1\u09A8 \u09AA\u09BE\u09B8\u0993\u09DF\u09BE\u09B0\u09CD\u09A1 \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09EA \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964" });
    return;
  }
  const { hash, salt } = hashPassword(newPassword);
  tenant.passwordHash = hash;
  tenant.passwordSalt = salt;
  tenant.hasPassword = true;
  saveStore(store);
  res.json({ ok: true, tenant: toSafeTenant(tenant) });
});
app.put("/api/admin/tenants/:id/application", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const tenant = store.tenants.find((t) => t.id === req.params.id);
  if (!tenant) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u0986\u09AC\u09C7\u09A6\u09A8 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const name = cleanText(req.body?.name, 80);
  const businessName = cleanText(req.body?.businessName, 100);
  const rawPhone = cleanText(req.body?.phone, 24);
  const address = cleanText(req.body?.address, 180);
  const nid = cleanText(req.body?.nid, 40);
  if (!name) {
    res.status(400).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09A8\u09BE\u09AE \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  const phone = normalizePhone(rawPhone);
  if (!isValidBangladeshiPhone(phone)) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09E7\u09E7 \u09A1\u09BF\u099C\u09BF\u099F\u09C7\u09B0 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A6\u09BF\u09A8 (\u09AF\u09C7\u09AE\u09A8: 017XXXXXXXX)\u0964" });
    return;
  }
  const envAdmin = getEnvAdmin();
  if (envAdmin && envAdmin.phone === phone || store.admin && store.admin.phone === phone) {
    res.status(409).json({ error: "\u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0\u099F\u09BF \u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u09AC\u09CD\u09AF\u09AC\u09B9\u09C3\u09A4 \u09B9\u099A\u09CD\u099B\u09C7\u0964" });
    return;
  }
  const duplicate = store.tenants.find(
    (t) => t.id !== tenant.id && t.phone === phone && t.approvalStatus !== "rejected"
  );
  if (duplicate) {
    res.status(409).json({ error: "\u098F\u0987 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0\u099F\u09BF \u0985\u09A8\u09CD\u09AF \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u0986\u0997\u09C7\u0987 \u09AC\u09CD\u09AF\u09AC\u09B9\u09C3\u09A4 \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
    return;
  }
  tenant.name = name;
  tenant.businessName = businessName;
  tenant.phone = phone;
  tenant.address = address;
  tenant.nid = nid;
  saveStore(store);
  res.json({ ok: true, tenant: toSafeTenant(tenant) });
});
app.post("/api/admin/tenants/:id/review", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const tenant = store.tenants.find((t) => t.id === req.params.id);
  if (!tenant) {
    res.status(404).json({ error: "\u0986\u09AC\u09C7\u09A6\u09A8\u0995\u09BE\u09B0\u09C0 \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const decision = req.body?.decision === "approve" ? "approve" : req.body?.decision === "reject" ? "reject" : null;
  if (!decision) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09B8\u09BF\u09A6\u09CD\u09A7\u09BE\u09A8\u09CD\u09A4 (approve/reject) \u09A6\u09BF\u09A8\u0964" });
    return;
  }
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  if (decision === "approve") {
    const requestedShopId = cleanText(req.body?.shopId, 60);
    let targetShop = null;
    if (requestedShopId) {
      const shop = store.shops.find((s) => s.id === requestedShopId);
      if (!shop) {
        res.status(404).json({ error: "\u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09A6\u09CB\u0995\u09BE\u09A8\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
        return;
      }
      if (shop.tenantId && shop.tenantId !== tenant.id) {
        res.status(409).json({ error: "\u098F\u0987 \u09A6\u09CB\u0995\u09BE\u09A8\u09C7 \u0986\u0997\u09C7\u0987 \u0985\u09A8\u09CD\u09AF \u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09AC\u09B0\u09BE\u09A6\u09CD\u09A6 \u0986\u099B\u09C7\u09A8\u0964" });
        return;
      }
      targetShop = shop;
    }
    tenant.reviewedAt = today;
    tenant.approvalStatus = "approved";
    tenant.isActive = true;
    if (targetShop) {
      targetShop.tenantId = tenant.id;
      targetShop.status = "occupied";
      tenant.shopId = targetShop.id;
    }
  } else {
    tenant.reviewedAt = today;
    tenant.approvalStatus = "rejected";
    tenant.isActive = false;
    if (tenant.shopId) {
      const linkedShop = store.shops.find((s) => s.id === tenant.shopId && s.tenantId === tenant.id);
      if (linkedShop) {
        linkedShop.tenantId = null;
        linkedShop.status = "vacant";
      }
      tenant.shopId = null;
    }
  }
  saveStore(store);
  res.json({ ok: true, tenant: toSafeTenant(tenant) });
});
app.delete("/api/admin/tenants/:id", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const idx = store.tenants.findIndex((t) => t.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const tenant = store.tenants[idx];
  const tenantId = tenant.id;
  if (tenant.shopId) {
    const linkedShop = store.shops.find((s) => s.id === tenant.shopId && s.tenantId === tenantId);
    if (linkedShop) {
      linkedShop.tenantId = null;
      linkedShop.status = "vacant";
    }
  }
  store.tenants.splice(idx, 1);
  saveStore(store);
  res.json({ ok: true });
});
app.post("/api/admin/cloud-restore", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const body = req.body ?? {};
  if (body.settings && typeof body.settings === "object") {
    const s = body.settings;
    const marketName = cleanText(s.marketName, 100);
    if (marketName) store.settings.marketName = marketName;
    if (s.address !== void 0) store.settings.address = cleanText(s.address, 180);
    const ownerName = cleanText(s.ownerName, 80);
    if (ownerName) store.settings.ownerName = ownerName;
    if (s.bkashNumber !== void 0) {
      const b = cleanText(s.bkashNumber, 20);
      store.settings.bkashNumber = b ? normalizePhone(b) : "";
    }
    if (s.nagadNumber !== void 0) {
      const n = cleanText(s.nagadNumber, 20);
      store.settings.nagadNumber = n ? normalizePhone(n) : "";
    }
    if (s.defaultDueDay !== void 0) {
      store.settings.defaultDueDay = Math.min(28, Math.max(1, Math.round(Number(s.defaultDueDay) || 5)));
    }
    if (s.rentReminderStartDay !== void 0) {
      store.settings.rentReminderStartDay = Math.min(
        28,
        Math.max(1, Math.round(Number(s.rentReminderStartDay) || 4))
      );
    }
    if (typeof s.autoMonthlyBilling === "boolean") {
      store.settings.autoMonthlyBilling = s.autoMonthlyBilling;
    }
    store.settings.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  }
  if (body.applicationAgreement && typeof body.applicationAgreement === "object") {
    store.settings.applicationAgreement = normalizeApplicationAgreement(body.applicationAgreement);
    store.settings.agreementUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
  }
  if (Array.isArray(body.shops)) {
    store.shops = body.shops.slice(0, 500).map((raw) => ({
      id: cleanText(raw.id, 60) || "shop_" + crypto4.randomUUID().slice(0, 8),
      code: cleanText(raw.code, 40) || "S-1",
      name: cleanText(raw.name, 120) || "\u09A6\u09CB\u0995\u09BE\u09A8",
      floor: cleanText(raw.floor, 60) || "\u09A8\u09BF\u099A \u09A4\u09B2\u09BE",
      areaSqFt: cleanAmount(raw.areaSqFt, 1e6),
      monthlyRent: cleanAmount(raw.monthlyRent),
      defaultServiceCharge: cleanAmount(raw.defaultServiceCharge),
      status: raw.status === "occupied" ? "occupied" : "vacant",
      tenantId: raw.tenantId ? cleanText(raw.tenantId, 60) : null,
      createdAt: cleanText(raw.createdAt, 32) || getBangladeshTodayIso()
    }));
  }
  if (Array.isArray(body.tenants)) {
    const existingById = new Map(store.tenants.map((t) => [t.id, t]));
    const existingByPhone = new Map(store.tenants.map((t) => [t.phone, t]));
    store.tenants = body.tenants.slice(0, 500).map((raw) => {
      const id = cleanText(raw.id, 60) || "ten_" + crypto4.randomUUID().slice(0, 8);
      const phone = normalizePhone(cleanText(raw.phone, 24));
      const prev = existingById.get(id) ?? (phone ? existingByPhone.get(phone) : void 0);
      return {
        id,
        name: cleanText(raw.name, 120) || "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0",
        businessName: cleanText(raw.businessName, 120),
        phone,
        nid: cleanText(raw.nid, 40),
        address: cleanText(raw.address, 200),
        avatarUrl: prev?.avatarUrl,
        avatarUpdatedAt: prev?.avatarUpdatedAt,
        shopId: raw.shopId ? cleanText(raw.shopId, 60) : null,
        advancePaid: cleanAmount(raw.advancePaid),
        moveInDate: cleanText(raw.moveInDate, 32) || getBangladeshTodayIso(),
        hasPassword: Boolean(prev?.passwordHash && prev?.passwordSalt),
        passwordHash: prev?.passwordHash ?? "",
        passwordSalt: prev?.passwordSalt ?? "",
        isActive: raw.isActive !== false,
        approvalStatus: raw.approvalStatus === "pending" || raw.approvalStatus === "rejected" ? raw.approvalStatus : "approved",
        agreedToTerms: Boolean(raw.agreedToTerms),
        emailPrefs: prev?.emailPrefs,
        createdAt: cleanText(raw.createdAt, 32) || getBangladeshTodayIso()
      };
    });
  }
  if (Array.isArray(body.invoices)) {
    store.invoices = body.invoices.slice(0, 500).map((raw) => ({
      id: cleanText(raw.id, 60) || "inv_" + crypto4.randomUUID().slice(0, 8),
      shopId: cleanText(raw.shopId, 60),
      tenantId: cleanText(raw.tenantId, 60),
      month: cleanText(raw.month, 10) || getBangladeshMonthKey(),
      baseRent: cleanAmount(raw.baseRent),
      electricityBill: cleanAmount(raw.electricityBill),
      waterBill: cleanAmount(raw.waterBill),
      serviceCharge: cleanAmount(raw.serviceCharge),
      otherCharge: cleanAmount(raw.otherCharge),
      previousDue: cleanAmount(raw.previousDue),
      note: cleanText(raw.note, 300),
      dueDate: cleanText(raw.dueDate, 32) || getBangladeshTodayIso(),
      createdAt: cleanText(raw.createdAt, 32) || getBangladeshTodayIso()
    }));
  }
  if (Array.isArray(body.payments)) {
    let maxSeq = store.receiptSeq;
    store.payments = body.payments.slice(0, 500).map((raw) => {
      const receiptNo = cleanText(raw.receiptNo, 40);
      const m = /^BK-(\d+)$/.exec(receiptNo);
      if (m) maxSeq = Math.max(maxSeq, Number(m[1]) + 1);
      return {
        id: cleanText(raw.id, 60) || "pay_" + crypto4.randomUUID().slice(0, 8),
        receiptNo,
        invoiceId: cleanText(raw.invoiceId, 60),
        shopId: cleanText(raw.shopId, 60),
        tenantId: cleanText(raw.tenantId, 60),
        month: cleanText(raw.month, 10) || getBangladeshMonthKey(),
        amount: cleanAmount(raw.amount),
        method: ALLOWED_METHODS.includes(raw.method) ? raw.method : "cash",
        transactionId: cleanText(raw.transactionId, 80),
        note: cleanText(raw.note, 300),
        status: raw.status === "pending" || raw.status === "rejected" ? raw.status : "approved",
        submittedBy: raw.submittedBy === "tenant" ? "tenant" : "admin",
        paidAt: cleanText(raw.paidAt, 40) || getBangladeshTodayIso(),
        rejectReason: raw.rejectReason ? cleanText(raw.rejectReason, 200) : void 0
      };
    });
    store.receiptSeq = maxSeq;
  }
  if (Array.isArray(body.notices)) {
    store.notices = body.notices.slice(0, 500).map((raw) => ({
      id: cleanText(raw.id, 60) || "not_" + crypto4.randomUUID().slice(0, 8),
      title: cleanText(raw.title, 160) || "\u09A8\u09CB\u099F\u09BF\u09B6",
      body: cleanText(raw.body, 2e3),
      priority: raw.priority === "urgent" ? "urgent" : "normal",
      createdAt: cleanText(raw.createdAt, 40) || getBangladeshTodayIso(),
      createdBy: cleanText(raw.createdBy, 100)
    }));
  }
  if (Array.isArray(body.complaints)) {
    store.complaints = body.complaints.slice(0, 500).map((raw) => ({
      id: cleanText(raw.id, 60) || "cmp_" + crypto4.randomUUID().slice(0, 8),
      shopId: cleanText(raw.shopId, 60),
      tenantId: cleanText(raw.tenantId, 60),
      subject: cleanText(raw.subject, 160) || "\u0985\u09AD\u09BF\u09AF\u09CB\u0997",
      description: cleanText(raw.description, 2e3),
      status: raw.status === "in_progress" || raw.status === "resolved" ? raw.status : "open",
      adminReply: cleanText(raw.adminReply, 1e3),
      createdAt: cleanText(raw.createdAt, 40) || getBangladeshTodayIso(),
      updatedAt: cleanText(raw.updatedAt, 40) || getBangladeshTodayIso()
    }));
  }
  saveStore(store);
  res.json({
    ok: true,
    counts: {
      shops: store.shops.length,
      tenants: store.tenants.length,
      invoices: store.invoices.length,
      payments: store.payments.length,
      notices: store.notices.length,
      complaints: store.complaints.length
    }
  });
});
app.post("/api/admin/invoices/generate", requireAuth, requireAdmin, (req, res) => {
  const month = isMonthKey(req.body?.month) ? req.body.month : getBangladeshMonthKey();
  const store = getStore();
  const plan = planMonthlyInvoices({
    shops: store.shops,
    invoices: store.invoices,
    payments: store.payments,
    targetMonth: month,
    defaultDueDay: store.settings.defaultDueDay || 5,
    todayIso: getBangladeshTodayIso(),
    makeId: () => "inv_" + crypto4.randomUUID().slice(0, 8)
  });
  if (plan.created.length > 0) {
    store.invoices.push(...plan.created);
    if (month === getBangladeshMonthKey()) {
      store.settings.lastAutoBillingMonth = month;
      store.settings.lastAutoBillingAt = (/* @__PURE__ */ new Date()).toISOString();
      store.settings.lastAutoBillingCreated = plan.created.length;
    }
    saveStore(store);
  }
  res.json({ createdCount: plan.created.length, month });
});
app.post("/api/admin/invoices", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const shopId = cleanText(req.body?.shopId, 40);
  const month = isMonthKey(req.body?.month) ? req.body.month : getCurrentMonthKey();
  const shop = store.shops.find((s) => s.id === shopId);
  if (!shop || !shop.tenantId) {
    res.status(400).json({ error: "\u09AD\u09BE\u09DC\u09BE \u09A6\u09C7\u0993\u09DF\u09BE \u098F\u0995\u099F\u09BF \u09A6\u09CB\u0995\u09BE\u09A8 \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
    return;
  }
  const existing = store.invoices.find((inv) => inv.shopId === shopId && inv.month === month);
  if (existing) {
    res.status(409).json({ error: "\u098F\u0987 \u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09AE\u09BE\u09B8\u09C7\u09B0 \u09AC\u09BF\u09B2 \u0986\u0997\u09C7\u0987 \u09A4\u09C8\u09B0\u09BF \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
    return;
  }
  const dueDay = String(store.settings.defaultDueDay || 5).padStart(2, "0");
  const invoice = {
    id: "inv_" + crypto4.randomUUID().slice(0, 8),
    shopId: shop.id,
    tenantId: shop.tenantId,
    month,
    baseRent: cleanAmount(req.body?.baseRent ?? shop.monthlyRent),
    electricityBill: cleanAmount(req.body?.electricityBill),
    waterBill: cleanAmount(req.body?.waterBill),
    serviceCharge: cleanAmount(req.body?.serviceCharge ?? shop.defaultServiceCharge),
    otherCharge: cleanAmount(req.body?.otherCharge),
    previousDue: cleanAmount(req.body?.previousDue),
    note: cleanText(req.body?.note, 200),
    dueDate: cleanText(req.body?.dueDate, 10) || `${month}-${dueDay}`,
    createdAt: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
  };
  store.invoices.push(invoice);
  saveStore(store);
  res.status(201).json({ invoice });
});
app.put("/api/admin/invoices/:id", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const invoice = store.invoices.find((inv) => inv.id === req.params.id);
  if (!invoice) {
    res.status(404).json({ error: "\u09AC\u09BF\u09B2\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  if (req.body?.baseRent !== void 0) invoice.baseRent = cleanAmount(req.body.baseRent);
  if (req.body?.electricityBill !== void 0) invoice.electricityBill = cleanAmount(req.body.electricityBill);
  if (req.body?.waterBill !== void 0) invoice.waterBill = cleanAmount(req.body.waterBill);
  if (req.body?.serviceCharge !== void 0) invoice.serviceCharge = cleanAmount(req.body.serviceCharge);
  if (req.body?.otherCharge !== void 0) invoice.otherCharge = cleanAmount(req.body.otherCharge);
  if (req.body?.previousDue !== void 0) invoice.previousDue = cleanAmount(req.body.previousDue);
  if (req.body?.note !== void 0) invoice.note = cleanText(req.body.note, 200);
  if (req.body?.dueDate !== void 0) invoice.dueDate = cleanText(req.body.dueDate, 10);
  saveStore(store);
  res.json({ invoice });
});
app.post("/api/admin/payments", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const invoiceId = cleanText(req.body?.invoiceId, 40);
  const amount = cleanAmount(req.body?.amount);
  const method = ALLOWED_METHODS.includes(req.body?.method) ? req.body.method : "cash";
  const transactionId = cleanText(req.body?.transactionId, 60);
  const note = cleanText(req.body?.note, 200);
  const paidAt = cleanText(req.body?.paidAt, 10) || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const invoice = store.invoices.find((inv) => inv.id === invoiceId);
  if (!invoice) {
    res.status(404).json({ error: "\u09AC\u09BF\u09B2\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  if (amount <= 0) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u099F\u09BE\u0995\u09BE\u09B0 \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3 \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  const payment = {
    id: "pay_" + crypto4.randomUUID().slice(0, 8),
    receiptNo: nextReceiptNo(store),
    invoiceId: invoice.id,
    shopId: invoice.shopId,
    tenantId: invoice.tenantId,
    month: invoice.month,
    amount,
    method,
    transactionId,
    note,
    status: "approved",
    submittedBy: "admin",
    paidAt,
    reviewedAt: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    reviewedBy: req.sessionUser.name
  };
  store.payments.push(payment);
  saveStore(store);
  res.status(201).json({ payment });
});
app.post("/api/admin/payments/:id/review", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const payment = store.payments.find((p) => p.id === req.params.id);
  if (!payment) {
    res.status(404).json({ error: "\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u0985\u09A8\u09C1\u09B0\u09CB\u09A7 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const decision = req.body?.decision;
  if (decision !== "approve" && decision !== "reject") {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09B8\u09BF\u09A6\u09CD\u09A7\u09BE\u09A8\u09CD\u09A4 \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
    return;
  }
  payment.status = decision === "approve" ? "approved" : "rejected";
  payment.reviewedAt = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  payment.reviewedBy = req.sessionUser.name;
  payment.rejectReason = decision === "reject" ? cleanText(req.body?.reason, 180) : void 0;
  saveStore(store);
  res.json({ payment });
});
app.post("/api/admin/notices", requireAuth, requireAdmin, (req, res) => {
  const title = cleanText(req.body?.title, 120);
  const body = cleanText(req.body?.body, 800);
  const priority = req.body?.priority === "urgent" ? "urgent" : "normal";
  if (!title || !body) {
    res.status(400).json({ error: "\u09A8\u09CB\u099F\u09BF\u09B6\u09C7\u09B0 \u09B6\u09BF\u09B0\u09CB\u09A8\u09BE\u09AE \u0993 \u09AC\u09BF\u09AC\u09B0\u09A3 \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  const store = getStore();
  const notice = {
    id: "ntc_" + crypto4.randomUUID().slice(0, 8),
    title,
    body,
    priority,
    createdAt: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    createdBy: req.sessionUser.name
  };
  store.notices.unshift({ ...notice });
  saveStore(store);
  res.status(201).json({ notice });
});
app.delete("/api/admin/notices/:id", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  store.notices = store.notices.filter((n) => n.id !== req.params.id);
  saveStore(store);
  res.json({ ok: true });
});
app.put("/api/admin/complaints/:id", requireAuth, requireAdmin, (req, res) => {
  const store = getStore();
  const complaint = store.complaints.find((c) => c.id === req.params.id);
  if (!complaint) {
    res.status(404).json({ error: "\u0985\u09AD\u09BF\u09AF\u09CB\u0997\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  if (ALLOWED_COMPLAINT_STATUSES.includes(req.body?.status)) {
    complaint.status = req.body.status;
  }
  if (req.body?.adminReply !== void 0) {
    complaint.adminReply = cleanText(req.body.adminReply, 500);
  }
  complaint.updatedAt = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  saveStore(store);
  res.json({ complaint });
});
app.get("/api/tenant/dashboard", requireAuth, requireTenant, (req, res) => {
  runAutomaticMonthlyUpdate();
  const store = getStore();
  const tenantId = req.sessionUser.tenantId;
  const tenant = store.tenants.find((t) => t.id === tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09A4\u09A5\u09CD\u09AF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const shop = tenant.shopId ? store.shops.find((s) => s.id === tenant.shopId) ?? null : null;
  const invoices = store.invoices.filter((inv) => inv.tenantId === tenant.id);
  const payments = store.payments.filter((p) => p.tenantId === tenant.id).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const notices = [...store.notices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const complaints = store.complaints.filter((c) => c.tenantId === tenant.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({
    settings: store.settings,
    tenant: toSafeTenant(tenant),
    shop,
    invoices,
    payments,
    notices,
    complaints
  });
});
app.put("/api/tenant/profile", requireAuth, requireTenant, (req, res) => {
  const store = getStore();
  const tenantId = req.sessionUser.tenantId;
  const tenant = store.tenants.find((t) => t.id === tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09A4\u09A5\u09CD\u09AF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const name = cleanText(req.body?.name, 80);
  if (!name) {
    res.status(400).json({ error: "\u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09BE\u09AE \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  tenant.name = name;
  if (req.body?.businessName !== void 0) {
    tenant.businessName = cleanText(req.body.businessName, 80);
  }
  if (req.body?.address !== void 0) {
    tenant.address = cleanText(req.body.address, 160);
  }
  tenant.profileUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveStore(store);
  res.json({ tenant: toSafeTenant(tenant) });
});
app.post("/api/tenant/payments", requireAuth, requireTenant, (req, res) => {
  const store = getStore();
  const tenantId = req.sessionUser.tenantId;
  const invoiceId = cleanText(req.body?.invoiceId, 40);
  const amount = cleanAmount(req.body?.amount);
  const method = ALLOWED_METHODS.includes(req.body?.method) ? req.body.method : "bkash";
  const transactionId = cleanText(req.body?.transactionId, 60);
  const note = cleanText(req.body?.note, 200);
  const invoice = store.invoices.find((inv) => inv.id === invoiceId && inv.tenantId === tenantId);
  if (!invoice) {
    res.status(404).json({ error: "\u0986\u09AA\u09A8\u09BE\u09B0 \u09AC\u09BF\u09B2\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  if (amount <= 0) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u099F\u09BE\u0995\u09BE\u09B0 \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3 \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  if ((method === "bkash" || method === "nagad" || method === "rocket" || method === "bank") && !transactionId) {
    res.status(400).json({ error: "\u099F\u09CD\u09B0\u09BE\u09A8\u099C\u09C7\u0995\u09B6\u09A8 \u0986\u0987\u09A1\u09BF (TrxID) \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  const payment = {
    id: "pay_" + crypto4.randomUUID().slice(0, 8),
    receiptNo: nextReceiptNo(store),
    invoiceId: invoice.id,
    shopId: invoice.shopId,
    tenantId,
    month: invoice.month,
    amount,
    method,
    transactionId,
    note,
    status: "pending",
    submittedBy: "tenant",
    paidAt: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
  };
  store.payments.push(payment);
  saveStore(store);
  res.status(201).json({ payment });
});
app.post("/api/tenant/payment-message", requireAuth, requireTenant, (req, res) => {
  const store = getStore();
  const tenantId = req.sessionUser.tenantId;
  const tenant = store.tenants.find((t) => t.id === tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09A4\u09A5\u09CD\u09AF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const senderPhone = normalizePhone(cleanText(req.body?.senderPhone, 24));
  const amount = cleanAmount(req.body?.amount);
  const method = ALLOWED_METHODS.includes(req.body?.method) ? req.body.method : "bkash";
  const transactionId = cleanText(req.body?.transactionId, 60);
  const extraNote = cleanText(req.body?.note, 150);
  if (senderPhone.length < 6) {
    res.status(400).json({ error: "\u09AF\u09C7 \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0 \u09A5\u09C7\u0995\u09C7 \u099F\u09BE\u0995\u09BE \u09AA\u09BE\u09A0\u09BF\u09DF\u09C7\u099B\u09C7\u09A8 \u09A4\u09BE \u09B8\u09A0\u09BF\u0995\u09AD\u09BE\u09AC\u09C7 \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  if (amount <= 0) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u099F\u09BE\u0995\u09BE\u09B0 \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3 \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  const candidateInvoices = store.invoices.filter((inv) => inv.tenantId === tenantId).sort((a, b) => a.month.localeCompare(b.month));
  const openInvoice = candidateInvoices.find((inv) => {
    const approvedPaid = store.payments.filter((p) => p.invoiceId === inv.id && p.status === "approved").reduce((sum, p) => sum + p.amount, 0);
    const total = calculateInvoiceTotal(inv);
    return approvedPaid < total;
  });
  const noteParts = [`\u09AA\u09BE\u09A0\u09BE\u09A8\u09CB \u09A8\u09BE\u09AE\u09CD\u09AC\u09BE\u09B0: ${senderPhone}`];
  if (extraNote) {
    noteParts.push(extraNote);
  }
  const payment = {
    id: "pay_" + crypto4.randomUUID().slice(0, 8),
    receiptNo: nextReceiptNo(store),
    invoiceId: openInvoice?.id || "",
    shopId: openInvoice?.shopId || tenant.shopId || "",
    tenantId,
    month: openInvoice?.month || getBangladeshMonthKey(),
    amount,
    method,
    transactionId,
    note: noteParts.join(" \xB7 ").slice(0, 200),
    status: "pending",
    submittedBy: "tenant",
    paidAt: getBangladeshTodayIso()
  };
  store.payments.push(payment);
  saveStore(store);
  res.status(201).json({ payment });
});
app.post("/api/tenant/complaints", requireAuth, requireTenant, (req, res) => {
  const store = getStore();
  const tenantId = req.sessionUser.tenantId;
  const tenant = store.tenants.find((t) => t.id === tenantId && t.isActive);
  if (!tenant) {
    res.status(404).json({ error: "\u09A6\u09CB\u0995\u09BE\u09A8\u09A6\u09BE\u09B0\u09C7\u09B0 \u09A4\u09A5\u09CD\u09AF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const subject = cleanText(req.body?.subject, 120);
  const description = cleanText(req.body?.description, 600);
  if (!subject || !description) {
    res.status(400).json({ error: "\u0985\u09AD\u09BF\u09AF\u09CB\u0997\u09C7\u09B0 \u09AC\u09BF\u09B7\u09DF \u0993 \u09AC\u09BF\u09B8\u09CD\u09A4\u09BE\u09B0\u09BF\u09A4 \u09B2\u09BF\u0996\u09C1\u09A8\u0964" });
    return;
  }
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const complaint = {
    id: "cmp_" + crypto4.randomUUID().slice(0, 8),
    shopId: tenant.shopId || "",
    tenantId: tenant.id,
    subject,
    description,
    status: "open",
    adminReply: "",
    createdAt: today,
    updatedAt: today
  };
  store.complaints.unshift(complaint);
  saveStore(store);
  res.status(201).json({ complaint });
});
async function startServer() {
  const isProd = process.env.NODE_ENV === "production" || Boolean(process.env.K_SERVICE);
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path2.resolve(process.cwd(), "dist");
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith("index.html") || filePath.endsWith("sw.js") || filePath.endsWith("manifest.webmanifest")) {
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          }
        }
      })
    );
    app.get("*", (_req, res) => {
      const indexHtml = path2.resolve(distDir, "index.html");
      if (fs2.existsSync(indexHtml)) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }
  runAutomaticMonthlyUpdate();
  const monthlyTimer = setInterval(() => {
    runAutomaticMonthlyUpdate();
  }, 60 * 60 * 1e3);
  monthlyTimer.unref();
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Bhara Khata server listening on http://0.0.0.0:${PORT} (${isProd ? "prod" : "dev"})`);
  });
  process.on("SIGTERM", () => {
    clearInterval(monthlyTimer);
    server.close(() => process.exit(0));
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
