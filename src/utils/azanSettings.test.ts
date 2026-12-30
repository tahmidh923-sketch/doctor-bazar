import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkAzanTrigger,
  defaultAzanPrefs,
  formatPrayerDateKey,
  normalizeAzanPrefs,
} from './azanSettings';
import { computeDailyPrayerTimes } from './prayerTimes';

test('checkAzanTrigger fires once at exact prayer start minute and respects toggles', () => {
  const sched = computeDailyPrayerTimes({
    year: 2026,
    month: 12,
    day: 28,
    lat: 23.8103,
    lng: 90.4125,
    tzOffsetHours: 6,
    asrSchool: 'hanafi',
  });
  const dateKey = formatPrayerDateKey(2026, 12, 28);

  // Disabled by default -> never fires
  const offPrefs = defaultAzanPrefs();
  assert.equal(checkAzanTrigger(sched, dateKey, sched.dhuhr.startMinutes, offPrefs), null);

  // Enabled -> fires on exact Dhuhr minute
  const onPrefs = { ...offPrefs, enabled: true };
  const match = checkAzanTrigger(sched, dateKey, sched.dhuhr.startMinutes, onPrefs);
  assert.ok(match);
  assert.equal(match.id, 'dhuhr');
  assert.equal(match.labelBn, 'যোহর');
  assert.equal(match.key, '2026-12-28:dhuhr');

  // Same minute with lastPlayedKey set -> never double-plays
  const alreadyPlayed = { ...onPrefs, lastPlayedKey: match.key };
  assert.equal(checkAzanTrigger(sched, dateKey, sched.dhuhr.startMinutes, alreadyPlayed), null);

  // Different minute -> does not fire
  assert.equal(checkAzanTrigger(sched, dateKey, sched.dhuhr.startMinutes + 1, onPrefs), null);

  // Disabled specific waqt -> skipped
  const skipAsr = { ...onPrefs, waqts: { ...onPrefs.waqts, asr: false } };
  assert.equal(checkAzanTrigger(sched, dateKey, sched.asr.startMinutes, skipAsr), null);
});

test('normalizeAzanPrefs handles missing or corrupted values safely', () => {
  const fallback = normalizeAzanPrefs(null);
  assert.equal(fallback.enabled, false);
  assert.equal(fallback.voice, 'madinah');
  assert.equal(fallback.playDuaAfter, true);
  assert.equal(fallback.waqts.fajr, true);

  const partial = normalizeAzanPrefs({
    enabled: true,
    voice: 'classic',
    playDuaAfter: false,
    waqts: { maghrib: false },
  });
  assert.equal(partial.enabled, true);
  assert.equal(partial.voice, 'classic');
  assert.equal(partial.playDuaAfter, false);
  assert.equal(partial.waqts.maghrib, false);
  assert.equal(partial.waqts.isha, true);

  const badVoice = normalizeAzanPrefs({ voice: 'unknown' as 'madinah' });
  assert.equal(badVoice.voice, 'madinah');
  assert.equal(badVoice.playDuaAfter, true);
});
