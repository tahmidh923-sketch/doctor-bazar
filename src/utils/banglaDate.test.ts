import test from 'node:test';
import assert from 'node:assert/strict';
import { formatClockParts, gregorianToBanglaDate, gregorianToHijriDate } from './banglaDate';

test('converts 24 December 2026 to 9 Poush 1433 BS', () => {
  const result = gregorianToBanglaDate(2026, 12, 24);
  assert.equal(result.day, 9);
  assert.equal(result.monthNameBn, 'পৌষ');
  assert.equal(result.year, 1433);
  assert.equal(result.labelBn, '৯ পৌষ, ১৪৩৩ বাংলা');
  assert.equal(result.labelEn, '9 Poush, 1433 BS');
});

test('handles Pohela Boishakh and 30 Chaitra boundary', () => {
  const lastDay = gregorianToBanglaDate(2026, 4, 13);
  assert.equal(lastDay.day, 30);
  assert.equal(lastDay.monthNameBn, 'চৈত্র');
  assert.equal(lastDay.year, 1432);

  const newYear = gregorianToBanglaDate(2026, 4, 14);
  assert.equal(newYear.day, 1);
  assert.equal(newYear.monthNameBn, 'বৈশাখ');
  assert.equal(newYear.year, 1433);
});

test('handles Falgun length for leap and non-leap years', () => {
  // 2024 is leap year: Falgun has 30 days, starts Feb 14, ends Mar 14
  const leapLast = gregorianToBanglaDate(2024, 3, 14);
  assert.equal(leapLast.day, 30);
  assert.equal(leapLast.monthNameBn, 'ফাল্গুন');
  const leapChaitra = gregorianToBanglaDate(2024, 3, 15);
  assert.equal(leapChaitra.day, 1);
  assert.equal(leapChaitra.monthNameBn, 'চৈত্র');

  // 2026 is non-leap year: Falgun has 29 days, ends Mar 14
  const nonLeapLast = gregorianToBanglaDate(2026, 3, 14);
  assert.equal(nonLeapLast.day, 29);
  assert.equal(nonLeapLast.monthNameBn, 'ফাল্গুন');
  const nonLeapChaitra = gregorianToBanglaDate(2026, 3, 15);
  assert.equal(nonLeapChaitra.day, 1);
  assert.equal(nonLeapChaitra.monthNameBn, 'চৈত্র');
});

test('handles January dates in Poush and Magh', () => {
  const poush30 = gregorianToBanglaDate(2027, 1, 14);
  assert.equal(poush30.day, 30);
  assert.equal(poush30.monthNameBn, 'পৌষ');
  assert.equal(poush30.year, 1433);

  const magh1 = gregorianToBanglaDate(2027, 1, 15);
  assert.equal(magh1.day, 1);
  assert.equal(magh1.monthNameBn, 'মাঘ');
  assert.equal(magh1.year, 1433);
});

test('formats 12-hour clock parts in Bangla and English', () => {
  assert.deepEqual(formatClockParts(0, 5, 9, 'en'), { timeText: '12:05:09', period: 'AM' });
  assert.deepEqual(formatClockParts(13, 47, 27, 'bn'), { timeText: '১:৪৭:২৭', period: 'PM' });
});

test('converts 24 December 2026 to 14 Rajab 1448 AH', () => {
  const result = gregorianToHijriDate(2026, 12, 24);
  assert.equal(result.day, 14);
  assert.equal(result.monthIndex, 6);
  assert.equal(result.monthNameBn, 'রজব');
  assert.equal(result.year, 1448);
  assert.equal(result.labelBn, '১৪ রজব, ১৪৪৮ হিজরি');
  assert.equal(result.labelEn, '14 Rajab, 1448 AH');
});
