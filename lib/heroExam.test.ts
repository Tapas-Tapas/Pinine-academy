// Run with: node --test lib/heroExam.test.ts   (Node 23+ runs TypeScript directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickHeroExam } from './heroExam.ts';

type E = { id: number; current_status: 'ONGOING' | 'UPCOMING' | 'COMPLETED'; start_datetime: string; end_datetime: string };
const at = (h: number) => new Date(Date.UTC(2026, 11, 13, h)).toISOString();
const exam = (id: number, status: E['current_status'], opens: number, closes: number): E => ({
  id,
  current_status: status,
  start_datetime: at(opens),
  end_datetime: at(closes),
});

const live05 = exam(5, 'ONGOING', 3, 6);
const next06 = exam(6, 'UPCOMING', 10, 13);
const later07 = exam(7, 'UPCOMING', 30, 33);
const none = () => false;
const registeredFor = (...ids: number[]) => (e: E) => ids.includes(e.id);

test('a registered student sees the test that is live now', () => {
  assert.equal(pickHeroExam([next06, live05], registeredFor(5))?.id, 5);
});

test('a student who did not register sees the next test they can still register for', () => {
  assert.equal(pickHeroExam([live05, next06], none)?.id, 6);
});

test('nothing live: the soonest upcoming test, whatever order the list is in', () => {
  assert.equal(pickHeroExam([later07, next06], none)?.id, 6);
});

test('only a live test and the student did not register: still show it', () => {
  assert.equal(pickHeroExam([live05], none)?.id, 5);
});

test('two live tests: the joinable one, or the one closing soonest', () => {
  const liveA = exam(8, 'ONGOING', 1, 9);
  const liveB = exam(9, 'ONGOING', 2, 5);
  assert.equal(pickHeroExam([liveA, liveB], registeredFor(8))?.id, 8);
  assert.equal(pickHeroExam([liveA, liveB], registeredFor(8, 9))?.id, 9);
  assert.equal(pickHeroExam([liveA, liveB], none)?.id, 9);
});

test('while sign-in or registrations are loading, wait if a test is live (no swap a moment later)', () => {
  assert.equal(pickHeroExam([live05, next06], none, true), undefined);
  assert.equal(pickHeroExam([live05, next06], registeredFor(5), false)?.id, 5);
});

test('while loading with nothing live, the upcoming test shows straight away', () => {
  assert.equal(pickHeroExam([next06, later07], none, true)?.id, 6);
});

test('finished tests never show, and an empty list shows nothing', () => {
  assert.equal(pickHeroExam([exam(1, 'COMPLETED', 0, 1)], none), undefined);
  assert.equal(pickHeroExam([], none), undefined);
});
