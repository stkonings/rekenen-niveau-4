import { describe, expect, test } from 'vitest';
import { q, toFraction } from '../core/q';
import type { TableQuestion } from '../content/tables';
import { check, fieldsOf, finish, hint, hintFills, isDone, newDraft, next, resultOf, solution, stepOf, type Draft, type Values } from './exercise';

const base: TableQuestion = {
  templateId: 'vh-tabel', templateVersion: 1, seed: 0, skillId: 'VH-01', level: 3, contextId: 'broodjes', endless: false, text: 't', ask: 'v',
  rows: ['broodjes', 'prijs in €'], one: 'broodje', many: 'broodjes', unit: 'euro', money: true, a: toFraction(q(6)), b: toFraction(q(9, 2)), c: toFraction(q(10)),
};
const four: Partial<TableQuestion> = { level: 4, spare: { value: toFraction(q(12)), label: 'minuten lopen' } };
const T = '2027-01-05T10:00:00.000Z';
const start = (more: Partial<TableQuestion> = {}) => newDraft({ ...base, ...more }, 's', 'id', T);
const put = (d: Draft, values: Values) => ({ ...d, values: { ...d.values, ...values } });
/** Fills in the model answers up to the end, starting at the current step. */
const solve = (d: Draft): Draft => {
  while (!isDone(d)) { const f = fieldsOf(d.question, stepOf(d)); d = f.length ? check(put(d, Object.fromEntries(f.map(k => [k, solution(d.question)[k]]))), T).draft : next(d); }
  return d;
};

describe('one exercise', () => {
  test.each([1, 2, 3] as const)('level %i with model answers is right', level => expect(resultOf(solve(start({ level, hide: 'eind' })).responses)).toBe('goed'));
  test('level 4 with model answers is right', () => expect(resultOf(solve(start(four)).responses)).toBe('goed'));
  test('level 2 with the middle cell hidden', () => expect(resultOf(solve(start({ level: 2, hide: 'tussen' })).responses)).toBe('goed'));

  test('a slip that she corrects makes it partly right, and nothing right has to be typed again', () => {
    let d = check(put(start(), { schatting: 'meer' }), T).draft;
    const r = check(put(d, { op1t: ': 6', op1b: ': 6', m: '0,57' }), T);
    expect(r.wrong).toEqual(['m']); expect(r.feedback?.type).toBe('fout'); expect(r.draft.values.op1t).toBe(': 6'); expect(stepOf(r.draft)).toBe('naar-1');
    d = check(put(r.draft, { m: '0,75' }), T).draft;
    expect(resultOf(solve(d).responses)).toBe('deels');
  });
  test('an accepted short middle step is written out in the table, and the record keeps what she typed', () => {
    let d = check(put(start({ a: toFraction(q(7)), b: toFraction(q(45)), c: toFraction(q(10)), endless: true }), { schatting: 'meer' }), T).draft;
    const r = check(put(d, { op1t: ': 7', op1b: ': 7', m: '6,43' }), T);
    expect(r.feedback?.type).toBe('goed'); expect(r.draft.values.m).toBe('6,4285...'); expect(r.draft.responses.at(-1)?.tries[0].raw.m).toBe('6,43');
    d = check(put(r.draft, { op2t: 'x 10', op2b: 'x 10', x: '64,3' }), T).draft;
    expect(d.responses.at(-1)?.tries[0].code).toBe('te-vroeg-afgerond');
  });
  test('the second mistake in a step shows the solution next to her own and moves on', () => {
    let d = check(put(start(), { schatting: 'meer' }), T).draft;
    d = check(put(d, { op1t: ': 6', op1b: ': 6', m: '0,57' }), T).draft;
    const r = check(put(d, { m: '0,58' }), T);
    expect(r.feedback).toMatchObject({ type: 'voorgedaan' }); expect(r.feedback?.text).toContain('4,50 : 6 = 0,75'); expect(r.feedback?.text).toContain('0,58');
    expect(r.draft.values.m).toBe('0,75'); expect(stepOf(r.draft)).toBe('verder');
    expect(r.draft.responses.find(x => x.stepId === 'naar-1')?.tries.map(t => t.wrong)).toEqual([['m'], ['m']]);
    expect(resultOf(solve(r.draft).responses)).toBe('fout');
  });
  test('a wrong approach counts as wrong, even after correcting', () => {
    let d = check(put(start(), { schatting: 'meer' }), T).draft;
    d = check(put(d, { op1t: ': 6', op1b: ': 4', m: '0,75' }), T).draft;
    d = check(put(d, { op1b: ': 6' }), T).draft;
    expect(resultOf(solve(d).responses)).toBe('fout');
  });
  test('empty cells are not a try; a decimal point is a slip but never leads to the solution', () => {
    let d = check(put(start(), { schatting: 'meer' }), T).draft;
    for (let i = 0; i < 4; i++) d = check(d, T).draft;
    expect(d.responses.find(r => r.stepId === 'naar-1')).toBeUndefined();
    for (let i = 0; i < 4; i++) d = check(put(d, { op1t: ': 6', op1b: ': 6', m: '0.75' }), T).draft;
    expect(stepOf(d)).toBe('naar-1');
    d = check(put(d, { m: '0,75' }), T).draft;
    expect(resultOf(solve(d).responses)).toBe('deels');
  });
  test('hints: the first is free, the second is not, the last fills in the step', () => {
    let d = check(put(start(), { schatting: 'meer' }), T).draft;
    d = hint(d).draft; expect(resultOf(solve(d).responses)).toBe('goed');
    d = hint(d).draft; expect(hintFills(d)).toBe(true); expect(resultOf(solve(d).responses)).toBe('deels');
    d = hint(d).draft; expect(d.values).toMatchObject({ op1t: ': 6', m: '0,75' }); expect(resultOf(solve(d).responses)).toBe('deels');
  });
  test('answers follow her own rounded middle step when it does not end', () => {
    let d = check(put(start({ a: toFraction(q(3)), b: toFraction(q(4)), c: toFraction(q(5)), endless: true }), { schatting: 'meer' }), T).draft;
    d = check(put(d, { op1t: ': 3', op1b: ': 3', m: '1,33' }), T).draft;
    expect(stepOf(d)).toBe('verder');
    expect(check(put(d, { op2t: 'x 5', op2b: 'x 5', x: '6,65' }), T).feedback?.text).toContain('afronden van de tussenstap');
    expect(resultOf(solve(d).responses)).toBe('goed');
  });
  describe('from text to table', () => {
    const to = (step: string) => { let d = start(four); while (stepOf(d) !== step) d = check(put(d, Object.fromEntries(fieldsOf(d.question, stepOf(d)).map(k => [k, solution(d.question)[k]]))), T).draft; return d; };
    test('the arrows may stay empty, but what is on them must be right', () => {
      let d = check(put(to('naar-1'), { op1t: '', op1b: '', m: '0,75' }), T).draft; expect(stepOf(d)).toBe('verder');
      const r = check(put(d, { op2t: 'x 6', op2b: '', x: '7,50' }), T); expect(r.wrong).toEqual(['op2t']);
      d = check(put(d, { op2t: 'x 10', op2b: '', x: '7,50' }), T).draft; expect(stepOf(d)).toBe('opschrijven');
      expect(resultOf(solve(d).responses)).toBe('goed');
    });
    test('an empty arrow is still asked for at level 3', () => { const d = check(put(start(), { schatting: 'meer' }), T).draft; expect(check(put(d, { m: '0,75' }), T).wrong).toEqual(['op1t', 'op1b']); });
    test('the wrong rows make it partly right, the wrong pair makes it wrong', () => {
      const d = check(put(start(four), { rijen: 'onder-overbodig' }), T); expect(d.feedback?.type).toBe('fout'); expect(resultOf(solve(d.draft).responses)).toBe('deels');
      const e = check(put(to('opzetten'), { a: '10', b: '4,50', c: '6' }), T); expect(e.wrong).toEqual(['a', 'c']); expect(resultOf(solve(e.draft).responses)).toBe('fout');
    });
    test('a second mistake shows the solution and finishes', () => {
      let d = check(put(to('opschrijven'), { werk: '4,50 x 10 = 45' }), T).draft; expect(isDone(d)).toBe(false);
      const r = check(put(d, { werk: '4,50 x 10 = 45' }), T); d = r.draft;
      expect(isDone(d)).toBe(true); expect(r.feedback).toMatchObject({ type: 'voorgedaan' }); expect(r.feedback?.text).toContain('4,50 : 6 = 0,75'); expect(resultOf(d.responses)).toBe('fout');
    });
    test('a calculation the app does not recognise is never called wrong: a second look, then she compares it herself', () => {
      const odd = { werk: '4,50 : 7 = 0,64' }, one = check(put(to('opschrijven'), odd), T);
      expect(one.feedback).toMatchObject({ type: 'hint' }); expect(one.feedback?.text).toContain('niet dat je berekening fout is'); expect(isDone(one.draft)).toBe(false);
      const two = check(put(one.draft, odd), T); expect(isDone(two.draft)).toBe(true); expect(two.feedback).toBeNull(); expect(resultOf(two.draft.responses)).toBe('deels');
      expect(resultOf(solve(one.draft).responses)).toBe('deels');
    });
    test('the last hint writes the whole calculation', () => {
      let d = to('opschrijven'); for (const _ of [1, 2, 3]) d = hint(d).draft;
      expect(d.values.werk).toBe('6 broodjes = 4,50 euro\n1 broodje = 4,50 : 6 = 0,75 euro\n10 broodjes = 0,75 x 10 = 7,50 euro\nAntwoord: 7,50 euro'); expect(resultOf(solve(d).responses)).toBe('deels');
    });
    test('the choice of rows has one hint, which never fills anything in', () => { let d = start(four); for (const _ of [1, 2, 3]) d = hint(d).draft; expect(d.values.rijen).toBeUndefined(); expect(hintFills(d)).toBe(false); expect(resultOf(solve(d).responses)).toBe('goed'); });
  });
  test('the finished record is a complete copy', () => {
    const r = finish(solve(start()), 'apparaat', T);
    expect(r).toMatchObject({ id: 'id', schema: 1, type: 'attempt', result: 'goed', sessionId: 's' });
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
  });
});
