import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BD_DISTRICTS,
  buildSavedLocation,
  filterDistricts,
  findNearestDistrict,
  loadSavedLocation,
  saveSavedLocation,
} from './bdLocations';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

test('contains all 64 unique districts of Bangladesh', () => {
  assert.equal(BD_DISTRICTS.length, 64);
  const ids = new Set(BD_DISTRICTS.map((d) => d.id));
  assert.equal(ids.size, 64);
});

test('findNearestDistrict resolves coordinates accurately offline', () => {
  assert.equal(findNearestDistrict(22.7, 90.35).id, 'barishal');
  assert.equal(findNearestDistrict(23.81, 90.41).id, 'dhaka');
  assert.equal(findNearestDistrict(22.36, 91.78).id, 'chattogram');
  assert.equal(findNearestDistrict(24.9, 91.87).id, 'sylhet');
});

test('filterDistricts matches both Bengali and English queries', () => {
  assert.ok(filterDistricts('বরিশাল').some((d) => d.id === 'barishal'));
  assert.ok(filterDistricts('dhaka').some((d) => d.id === 'dhaka'));
  assert.equal(filterDistricts('').length, 64);
  assert.equal(filterDistricts('zzzz-no-match').length, 0);
});

test('saveSavedLocation and loadSavedLocation persist cleanly', () => {
  const storage = createMemoryStorage();
  const barishal = findNearestDistrict(22.7, 90.35);
  const saved = buildSavedLocation(barishal, 'gps', { lat: 22.701, lng: 90.353 });
  assert.equal(saveSavedLocation(saved, storage), true);
  const loaded = loadSavedLocation(storage);
  assert.equal(loaded?.districtId, 'barishal');
  assert.equal(loaded?.source, 'gps');
  assert.equal(loaded?.labelBn, 'বরিশাল, বাংলাদেশ');
});
