import assert from 'node:assert/strict';
import test from 'node:test';

import { getStrings } from './i18n.ts';

function collectKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') {
      keys.push(...collectKeys(v, path));
    } else {
      keys.push({ path, value: v });
    }
  }
  return keys;
}

test('English, Tamil, and Telugu translations have identical keys and non-empty strings', () => {
  const en = collectKeys(getStrings('en'));
  const ta = collectKeys(getStrings('ta'));
  const te = collectKeys(getStrings('te'));

  assert.equal(ta.length, en.length);
  assert.equal(te.length, en.length);

  for (let i = 0; i < en.length; i += 1) {
    assert.equal(ta[i].path, en[i].path);
    assert.equal(te[i].path, en[i].path);
    assert.ok(typeof te[i].value === 'string' && te[i].value.trim().length > 0, `Empty te key: ${te[i].path}`);
  }
});

test('Telugu translations use Telugu script for key UI labels', () => {
  const te = getStrings('te');
  assert.match(te.tabs.home, /[\u0C00-\u0C7F]/);
  assert.match(te.health.title, /[\u0C00-\u0C7F]/);
  assert.match(te.sos.medical, /[\u0C00-\u0C7F]/);
});
