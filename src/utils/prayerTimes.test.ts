import assert from 'node:assert/strict';
import test from 'node:test';
import { computeDailyPrayerTimes } from './prayerTimes';

test('computes accurate Dhaka prayer times for 27 Dec 2026 (Hanafi)', () => {
  const s = computeDailyPrayerTimes({
    year: 2026,
    month: 12,
    day: 27,
    lat: 23.8103,
    lng: 90.4125,
    tzOffsetHours: 6,
    asrSchool: 'hanafi',
    nowMinutes: 16 * 60 + 10, // 4:10 PM -> Asr
  });

  // Fajr ~5:18 AM (within 3 minutes)
  assert.ok(Math.abs(s.fajr.startMinutes - (5 * 60 + 18)) <= 3, `Fajr was ${s.fajr.timeText}`);
  // Sunrise ~6:39 AM (within 3 minutes)
  assert.ok(Math.abs(s.sunriseMinutes - (6 * 60 + 39)) <= 3, `Sunrise was ${s.forbiddenSunrise.timeText}`);
  // Solar noon / Zawal ~11:59 AM (within 3 minutes)
  assert.ok(Math.abs(s.solarNoonMinutes - (11 * 60 + 59)) <= 3, `Zawal was ${s.zawalStart.timeText}`);
  // Asr Hanafi ~3:43 PM (within 4 minutes)
  assert.ok(Math.abs(s.asr.startMinutes - (15 * 60 + 43)) <= 4, `Asr was ${s.asr.timeText}`);
  // Maghrib ~5:20 PM (within 3 minutes)
  assert.ok(Math.abs(s.maghrib.startMinutes - (17 * 60 + 20)) <= 3, `Maghrib was ${s.maghrib.timeText}`);
  // Isha ~6:40 PM (within 4 minutes)
  assert.ok(Math.abs(s.isha.startMinutes - (18 * 60 + 40)) <= 4, `Isha was ${s.isha.timeText}`);
  assert.equal(s.activeFardId, 'asr');
  // Ishraq starts 15 min after sunrise
  assert.equal(s.ishraq.startMinutes, s.sunriseMinutes + 15);
  // Awwabin starts 5 min after Maghrib
  assert.equal(s.awwabin.startMinutes, s.maghrib.startMinutes + 5);
});

test('standard Asr school is earlier than Hanafi Asr school', () => {
  const hanafi = computeDailyPrayerTimes({
    year: 2026,
    month: 12,
    day: 27,
    lat: 23.8103,
    lng: 90.4125,
    asrSchool: 'hanafi',
  });
  const standard = computeDailyPrayerTimes({
    year: 2026,
    month: 12,
    day: 27,
    lat: 23.8103,
    lng: 90.4125,
    asrSchool: 'standard',
  });
  assert.ok(standard.asr.startMinutes < hanafi.asr.startMinutes);
});

test('reports live morning periods accurately (Fajr, Sunrise forbidden, Ishraq)', () => {
  const base = { year: 2026, month: 12, day: 28, lat: 23.8103, lng: 90.4125, tzOffsetHours: 6, asrSchool: 'hanafi' as const };
  const fajr = computeDailyPrayerTimes({ ...base, nowMinutes: 5 * 60 + 45 });
  assert.equal(fajr.currentPeriod?.id, 'fajr');
  assert.equal(fajr.currentPeriod?.labelBn, 'ফজর');

  const sunriseForbidden = computeDailyPrayerTimes({ ...base, nowMinutes: fajr.sunriseMinutes + 5 });
  assert.equal(sunriseForbidden.currentPeriod?.id, 'forbiddenSunrise');
  assert.equal(sunriseForbidden.currentPeriod?.category, 'forbidden');

  const ishraq = computeDailyPrayerTimes({ ...base, nowMinutes: fajr.ishraq.startMinutes + 2 });
  assert.equal(ishraq.currentPeriod?.id, 'ishraq');
  assert.equal(ishraq.currentPeriod?.labelBn, 'ইশরাক');
  assert.equal(ishraq.currentPeriod?.nextFardLabelBn, 'যোহর');
});
