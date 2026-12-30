import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APPLICATION_AGREEMENT,
  MAX_RULES,
  cloneDefaultAgreement,
  normalizeApplicationAgreement,
} from './agreementConfig';

test('normalizeApplicationAgreement returns defaults for empty or invalid input', () => {
  const result = normalizeApplicationAgreement(undefined);
  assert.deepEqual(result, DEFAULT_APPLICATION_AGREEMENT);

  const fromNull = normalizeApplicationAgreement(null);
  assert.deepEqual(fromNull, DEFAULT_APPLICATION_AGREEMENT);
});

test('normalizeApplicationAgreement trims, filters empty entries, and falls back on blank lists', () => {
  const result = normalizeApplicationAgreement({
    headingBn: '  নতুন চুক্তিনামা  ',
    headingEn: '   ',
    rulesBn: ['  শর্ত ১  ', '', '   ', 'শর্ত ২'],
    rulesEn: [],
    hadithsBn: [
      { quote: '  সত্য বলো  ', reference: '  উৎস ১  ' },
      { quote: '', reference: 'বাদ' },
    ],
  });

  assert.equal(result.headingBn, 'নতুন চুক্তিনামা');
  assert.equal(result.headingEn, DEFAULT_APPLICATION_AGREEMENT.headingEn);
  assert.deepEqual(result.rulesBn, ['শর্ত ১', 'শর্ত ২']);
  assert.deepEqual(result.rulesEn, DEFAULT_APPLICATION_AGREEMENT.rulesEn);
  assert.deepEqual(result.hadithsBn, [{ quote: 'সত্য বলো', reference: 'উৎস ১' }]);
});

test('normalizeApplicationAgreement enforces max rule count and returns detached clones', () => {
  const manyRules = Array.from({ length: MAX_RULES + 5 }, (_, i) => `নিয়ম ${i + 1}`);
  const result = normalizeApplicationAgreement({ rulesBn: manyRules });
  assert.equal(result.rulesBn.length, MAX_RULES);

  const cloned = cloneDefaultAgreement();
  cloned.rulesBn.push('extra');
  assert.equal(DEFAULT_APPLICATION_AGREEMENT.rulesBn.includes('extra'), false);
});
