import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeNext } from './safeNext.ts';

test('paths on this site are kept', () => {
  assert.equal(safeNext('/dashboard'), '/dashboard');
  assert.equal(safeNext('/checkout'), '/checkout');
  assert.equal(safeNext('/results/4?tab=review#q3'), '/results/4?tab=review#q3');
  assert.equal(safeNext('/admin/examinations/5'), '/admin/examinations/5');
});

test('missing or empty falls back', () => {
  assert.equal(safeNext(null), null);
  assert.equal(safeNext(undefined), null);
  assert.equal(safeNext(''), null);
});

test('other sites are refused', () => {
  for (const bad of [
    'https://example.com/open-redirect-test',
    'http://evil.com',
    '//evil.com',
    '//evil.com/dashboard',
    '/\\evil.com',
    '/\t/evil.com',
    '/\n/evil.com',
    'evil.com',
    'dashboard',
  ]) {
    assert.equal(safeNext(bad), null, bad);
  }
});

test('script addresses are refused', () => {
  for (const bad of [
    "javascript:document.title='XSS-ran'",
    'JavaScript:alert(1)',
    ' javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
  ]) {
    assert.equal(safeNext(bad), null, bad);
  }
});
