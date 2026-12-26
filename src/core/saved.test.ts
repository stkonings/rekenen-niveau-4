import { expect, test } from 'vitest';
import { check, fieldsOf, finish, isDone, next, solution, stepOf, type Draft } from '../learning/exercise';
import { progress } from '../learning/progress';
import { unseal } from '../storage/seal';
import { isQuestion, isResponses, readRecords } from './records';
import saved from './saved-v1.json';

/** Progress as the first published version saved it. Never change that file: every later version must be able to read it. Add a file when the format gets something new. */
const T = '2027-01-05T10:00:00.000Z';

test('all exercises of the first version still count', () => {
  const read = readRecords(saved.records);
  expect(read).toMatchObject({ newer: 0, unreadable: 0 }); expect(read.records).toEqual(saved.records);
  const p = progress(read.records);
  expect(p.attempts.map(a => a.result)).toEqual(saved.results); expect(p.level).toBe(4);
});

test('an exercise left halfway in the first version can be finished', () => {
  for (const { at, draft } of saved.drafts) {
    let d = draft as unknown as Draft;
    expect(isQuestion(d.question) && isResponses(d.responses) && !isDone(d)).toBe(true); expect(stepOf(d)).toBe(at);
    while (!isDone(d)) { const f = fieldsOf(d.question, stepOf(d)); d = f.length ? check({ ...d, values: { ...d.values, ...Object.fromEntries(f.map(k => [k, solution(d.question)[k]])) } }, T).draft : next(d); }
    expect(finish(d, 'a', T).result).toBe('goed');
  }
});

test('a shared file of the first version still opens', async () => {
  const { key, name, file } = saved.shared, content = await unseal(Uint8Array.from(atob(file), c => c.charCodeAt(0)), key, name) as { schema: number; records: unknown[] };
  expect(content.schema).toBe(1); expect(readRecords(content.records).records).toEqual(saved.records.slice(0, 4));
});

test('what a later version adds is kept for later, not called unreadable', () => {
  const one = saved.records[1] as Record<string, unknown>, z = one.question as object;
  const later = [{ ...one, question: { ...z, level: 5 } }, { ...one, question: { ...z, templateId: 'taxi' } }, { ...one, result: 'half' }, { ...one, schema: 2 }, { ...one, type: 'reset' }];
  expect(readRecords(later)).toEqual({ records: [], newer: 5, unreadable: 0 });
  expect(readRecords([{ ...one, question: { ...z, level: 4 } }, { ...one, question: { ...z, a: null } }])).toEqual({ records: [], newer: 0, unreadable: 2 });
});
