import { describe, expect, test } from 'vitest';
import { readRecords, type AppRecord, type AttemptRecord, type Result } from '../core/records';
import { makeQuestion, type Level } from '../content/tables';
import { inSession, LEVEL_SETTING, nextQuestion, progress, sessionFact, START_SETTING, thisWeek } from './progress';

let n = 0;
const at = (i: number) => new Date(Date.UTC(2027, 0, 5, 10, i)).toISOString();
const attempt = (level: Level, result: Result, more: Partial<AttemptRecord> = {}, endless = false): AttemptRecord => {
  n++;
  return { id: `a${n}`, schema: 1, deviceId: 'd', at: at(n), type: 'attempt', sessionId: 's', mode: 'practice', startedAt: at(n), question: makeQuestion({ seed: n, level, endless }), responses: [], result, scorerVersion: 1, ...more };
};
const choice = (value: string): AppRecord => { n++; return { id: `k${n}`, schema: 1, deviceId: 'd', at: at(n), type: 'setting', key: START_SETTING, value }; };

describe('help level', () => {
  test('nothing yet: she still has to choose', () => expect(progress([]).level).toBeNull());
  test('the choice sets the start', () => { expect(progress([choice('1')]).level).toBe(1); expect(progress([choice('3')]).level).toBe(3); });
  test('one example, one cell, whole table, from the text', () => {
    const r = [choice('1'), attempt(1, 'goed')]; expect(progress(r).level).toBe(2);
    r.push(attempt(2, 'deels')); expect(progress(r).level).toBe(2);
    r.push(attempt(2, 'goed')); expect(progress(r).level).toBe(3);
    r.push(attempt(3, 'deels')); expect(progress(r).level).toBe(3);
    r.push(attempt(3, 'fout')); expect(progress(r).level).toBe(2);
    r.push(attempt(2, 'goed'), attempt(3, 'goed')); expect(progress(r).level).toBe(4);
    r.push(attempt(4, 'goed')); expect(progress(r).level).toBe(4);
    r.push(attempt(4, 'deels')); expect(progress(r).level).toBe(4);
    r.push(attempt(4, 'fout')); expect(progress(r).level).toBe(3);
    r.push(attempt(3, 'fout')); expect(progress(r).level).toBe(2);
    r.push(attempt(2, 'fout')); expect(progress(r).level).toBe(2);
  });
  test('she can choose the level at any time, and the results go on from there', () => {
    const own = (value: string): AppRecord => ({ ...choice(value), key: LEVEL_SETTING }) as AppRecord;
    const r = [choice('1'), attempt(1, 'goed'), attempt(2, 'goed'), attempt(3, 'goed')]; expect(progress(r).level).toBe(4);
    for (const level of [1, 2, 3, 4] as Level[]) { const p = progress([...r, own(String(level))]); expect(p.level).toBe(level); expect(nextQuestion(p, 7).level).toBe(level); expect(p.attempts).toHaveLength(3); }
    r.push(own('2')); expect(progress([...r, attempt(2, 'fout')]).level).toBe(2); expect(progress([...r, attempt(2, 'goed')]).level).toBe(3);
    r.push(own('4')); expect(progress([...r, attempt(4, 'goed')]).level).toBe(4); expect(progress([...r, attempt(4, 'fout')]).level).toBe(3);
    expect(progress([...r].reverse())).toEqual(progress(r));                       // the order of arrival from another device does not matter
    for (const odd of ['', '0', '5', '12', 'x']) expect(progress([...r, own(odd)]).level).toBe(4);
    expect(progress([...r, own('1'), choice('3')]).level).toBe(1);                 // the starting choice counts only once
    expect(readRecords(JSON.parse(JSON.stringify(r)))).toMatchObject({ newer: 0, unreadable: 0 });
  });
  test('an extra example does not lower the level', () => { expect(progress([choice('3'), attempt(3, 'deels'), attempt(1, 'goed')]).level).toBe(3); expect(progress([choice('3'), attempt(3, 'goed'), attempt(1, 'goed')]).level).toBe(4); });
  test('the empty cell alternates: first the last cell, then the middle one', () => {
    const r = [choice('1'), attempt(1, 'goed')]; expect(progress(r).next.hide).toBe('eind');
    r.push(attempt(2, 'fout')); expect(progress(r).next.hide).toBe('tussen');
  });
  test('middle steps that do not end come after two whole tables, and never twice in a row', () => {
    const r = [choice('3'), attempt(3, 'goed')]; expect(progress(r).next.endless).toBe(false);
    r.push(attempt(3, 'goed')); expect(progress(r).next.endless).toBe(true);
    r.push(attempt(3, 'goed', {}, true)); expect(progress(r).next.endless).toBe(false);
    r.push(attempt(4, 'goed')); expect(progress(r).next.endless).toBe(true);
    r.push(attempt(4, 'goed', {}, true)); expect(progress(r).next.endless).toBe(false);
  });
});

test('order and duplicates do not matter: 300 random merges of three devices', () => {
  const all: AppRecord[] = [choice('1')];
  for (let i = 0; i < 25; i++) all.push(attempt(([1, 2, 3, 4] as const)[i % 4], (['goed', 'deels', 'fout'] as const)[(i * 7) % 3], { deviceId: `d${i % 3}`, sessionId: `s${i % 6}` }));
  const want = JSON.stringify(progress(all));
  let s = 11; const r = (k: number) => { s = (s * 48271) % 2147483647; return s % k; };
  for (let i = 0; i < 300; i++) {
    const copy = [...all, ...all.filter(() => r(3) === 0)];
    for (let j = copy.length - 1; j > 0; j--) { const k = r(j + 1); [copy[j], copy[k]] = [copy[k], copy[j]]; }
    expect(JSON.stringify(progress(copy))).toBe(want);
  }
});

test('the next question is repeatable and avoids the last five situations', () => {
  const r: AppRecord[] = [choice('3')];
  for (let i = 0; i < 60; i++) {
    const p = progress(r), z = nextQuestion(p, 1000 + i);
    expect(nextQuestion(p, 1000 + i)).toEqual(z);
    if (!z.endless) expect(p.attempts.slice(-5).map(a => a.question.contextId)).not.toContain(z.contextId);
    expect(z.level).toBe(i ? 4 : 3);
    r.push(attempt(z.level, 'goed', { question: z }));
  }
});

test('stored data: usable, from a newer version, or unreadable', () => {
  const good = attempt(3, 'goed'), read = readRecords([good, choice('1'), { ...good, id: 'x', schema: 2 }, { ...good, id: 'y', type: 'reset' }, { ...good, id: 'z', question: null }, null, 'kapot', { id: 'q' }]);
  expect(read.records).toHaveLength(2); expect(read.newer).toBe(2); expect(read.unreadable).toBe(4);
  expect(readRecords(JSON.parse(JSON.stringify([good]))).records[0]).toEqual(good);
});

test('week and session facts', () => {
  const now = new Date(2027, 0, 7, 12), r = [attempt(3, 'goed', { sessionId: 'a' }), attempt(3, 'goed', { sessionId: 'b' }), attempt(2, 'goed', { sessionId: 'b', at: '2026-12-31T10:00:00.000Z' })], p = progress(r);
  expect(thisWeek(p, now)).toEqual({ sessions: 2, exercises: 2 });
  expect(inSession(p, 'b')).toHaveLength(2);
  expect(sessionFact(progress([r[0]]), 'a')).toContain('voor het eerst');
  expect(sessionFact(progress([...r, attempt(4, 'goed', { sessionId: 'c' })]), 'c')).toContain('bij een tekst');
  expect(sessionFact(p, 'b')).toBe('Bij 2 van de 2 oefeningen was elke stap in één keer goed.');
  for (const s of ['a', 'b', 'leeg']) expect(sessionFact(p, s)).not.toMatch(/undefined|NaN|!/);
});
