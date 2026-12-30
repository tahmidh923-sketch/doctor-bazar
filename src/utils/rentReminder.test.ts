import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRentReminderState,
  loadLastNotifDay,
  loadRentNotifEnabled,
  saveLastNotifDay,
  saveRentNotifEnabled,
  shouldFireDailyNotification,
} from './rentReminder';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

test('buildRentReminderState returns null before 4th or when rent is paid/pending in full', () => {
  assert.equal(
    buildRentReminderState({
      totalDue: 6000,
      pendingAmount: 0,
      dueDay: 5,
      reminderStartDay: 4,
      todayIso: '2026-12-03',
      latestDueMonth: '2026-12',
    }),
    null,
  );
  assert.equal(
    buildRentReminderState({
      totalDue: 0,
      pendingAmount: 0,
      dueDay: 5,
      reminderStartDay: 4,
      todayIso: '2026-12-04',
      latestDueMonth: '2026-12',
    }),
    null,
  );
  assert.equal(
    buildRentReminderState({
      totalDue: 6000,
      pendingAmount: 6000,
      dueDay: 5,
      reminderStartDay: 4,
      todayIso: '2026-12-04',
      latestDueMonth: '2026-12',
    }),
    null,
  );
});

test('buildRentReminderState produces upcoming on 4th, due_today on 5th, and overdue after 5th', () => {
  const fourth = buildRentReminderState({
    totalDue: 6000,
    pendingAmount: 0,
    dueDay: 5,
    reminderStartDay: 4,
    todayIso: '2026-12-04',
    latestDueMonth: '2026-12',
    marketName: 'ডাক্তার বাজার',
  });
  assert.ok(fourth);
  assert.equal(fourth.phase, 'upcoming');
  assert.equal(fourth.daysUntilDue, 1);
  assert.ok(fourth.titleBn.includes('আগামীকাল'));
  assert.ok(fourth.bodyBn.includes('ডিসেম্বর ২০২৬'));

  const fifth = buildRentReminderState({
    totalDue: 6000,
    pendingAmount: 2000,
    dueDay: 5,
    reminderStartDay: 4,
    todayIso: '2026-12-05',
    latestDueMonth: '2026-12',
  });
  assert.ok(fifth);
  assert.equal(fifth.phase, 'due_today');
  assert.equal(fifth.unpaidAmount, 4000);
  assert.ok(fifth.titleBn.includes('আজ ভাড়া'));

  const eighth = buildRentReminderState({
    totalDue: 6000,
    pendingAmount: 0,
    dueDay: 5,
    reminderStartDay: 4,
    todayIso: '2026-12-08',
    latestDueMonth: '2026-12',
  });
  assert.ok(eighth);
  assert.equal(eighth.phase, 'overdue');
  assert.equal(eighth.daysLate, 3);
});

test('shouldFireDailyNotification throttles to once per Bangladesh day and respects preferences', () => {
  assert.equal(
    shouldFireDailyNotification({
      enabled: true,
      permission: 'granted',
      lastSentDay: '2026-12-03',
      todayIso: '2026-12-04',
      hasReminder: true,
    }),
    true,
  );
  assert.equal(
    shouldFireDailyNotification({
      enabled: true,
      permission: 'granted',
      lastSentDay: '2026-12-04',
      todayIso: '2026-12-04',
      hasReminder: true,
    }),
    false,
  );
  assert.equal(
    shouldFireDailyNotification({
      enabled: false,
      permission: 'granted',
      lastSentDay: '',
      todayIso: '2026-12-04',
      hasReminder: true,
    }),
    false,
  );
  assert.equal(
    shouldFireDailyNotification({
      enabled: true,
      permission: 'default',
      lastSentDay: '',
      todayIso: '2026-12-04',
      hasReminder: true,
    }),
    false,
  );

  const storage = createMemoryStorage();
  assert.equal(loadRentNotifEnabled(storage), true);
  saveRentNotifEnabled(false, storage);
  assert.equal(loadRentNotifEnabled(storage), false);
  saveLastNotifDay('2026-12-04', storage);
  assert.equal(loadLastNotifDay(storage), '2026-12-04');
});
