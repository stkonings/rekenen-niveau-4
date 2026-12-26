import { describe, expect, test } from 'vitest';
import { q, toFraction } from '../core/q';
import type { TableQuestion } from '../content/tables';
import { checkAnswer, checkArrows, checkGap, checkLine, checkMiddle, checkMoreOrLess, checkWhy, whyOptions } from './table';

const question = (a: number, b: [number, number], c: number, more: Partial<TableQuestion> = {}): TableQuestion => ({
  templateId: 'vh-tabel', templateVersion: 1, seed: 0, skillId: 'VH-01', level: 3, contextId: 'broodjes', endless: false, text: '', ask: '',
  rows: ['broodjes', 'prijs in €'], one: 'broodje', many: 'broodjes', unit: 'euro', money: true,
  a: toFraction(q(a)), b: toFraction(q(...b)), c: toFraction(q(c)), ...more,
});
const rolls = question(6, [450, 100], 10);                               // the example of design document 02
const apples = question(3, [4, 1], 5, { endless: true, one: 'kilo', many: 'kilo' });
const code = (r: { faults: { code: string }[] }) => r.faults[0]?.code ?? 'goed';

describe('table cells, error catalogue of design document 02', () => {
  test('1.333 is a decimal point, not a thousand', () => { expect(checkMiddle(apples, '1.333').faults[0]).toMatchObject({ code: 'punt', kind: 'komma' }); expect(code(checkLine(apples, '1', '4 : 3 = 1.333', 'regel1'))).toBe('punt'); });
  test('an answer that is cut off is not rounded', () => { expect(code(checkLine(apples, 'c', '1,3333... x 5 = 6,66', 'regel2'))).toBe('antwoord-afronden'); expect(code(checkLine(apples, 'c', '1,3333... x 5 = 6,6666...', 'regel2'))).toBe('goed'); });
  test.each([['0,75', 'goed'], [',75', 'goed'], ['€ 0,75', 'goed'], ['4,50', 'een-rij-gedeeld'], ['1,33', 'omgedraaid'], ['1,3333...', 'omgedraaid'], ['27', 'keer-in-plaats-van-delen'],
    ['7,5', 'komma-verschoven'], ['0,8', 'te-vroeg-afgerond'], ['0.75', 'punt'], ['', 'leeg'], ['0,', 'niet-af'], ['0,57', 'rekenfout']])('middle step %s: %s', (raw, want) => expect(code(checkMiddle(rolls, raw))).toBe(want));
  test.each([['7,50', 'goed'], ['7,5', 'goed'], ['0,75', 'gestopt-bij-1'], ['45', 'verkeerde-kolom'], ['8,50', 'opgeteld'], ['3', 'alleen-erbij'], ['4,50', 'niet-veranderd'], ['13,33', 'omgedraaid'],
    ['75', 'komma-verschoven'], ['8', 'te-vroeg-afgerond'], ['7.50', 'punt'], ['7,40', 'rekenfout'], ['', 'leeg']])('answer %s: %s', (raw, want) => expect(code(checkAnswer(rolls, raw))).toBe(want));
  test.each([['1,3333...', 'goed'], ['1,3333', 'goed'], ['1,33', 'goed'], ['1,3', 'te-vroeg-afgerond'], ['1', 'te-vroeg-afgerond'], ['0,75', 'omgedraaid']])('endless middle step %s: %s', (raw, want) => expect(code(checkMiddle(apples, raw))).toBe(want));
  test('a short middle step gets a tip, dots do not', () => {
    expect(checkMiddle(apples, '1,33').tip).toContain('minstens vier cijfers');
    expect(checkMiddle(apples, '1,3333…').tip).toBeUndefined(); expect(checkMiddle(apples, '1,3333').tip).toBeUndefined();
  });
  test.each([['6,67', 'goed'], ['6,65', 'te-vroeg-afgerond'], ['6,66', 'antwoord-afronden'], ['6,7', 'antwoord-afronden'], ['1,33', 'gestopt-bij-1']])('endless answer %s: %s', (raw, want) => expect(code(checkAnswer(apples, raw))).toBe(want));
  // 7 metres for 45 euro, so 10 metres cost 64,2857...
  const cloth = question(7, [45, 1], 10, { endless: true, one: 'meter', many: 'meter' });
  test.each([['64,29', '', 'goed'], ['64,30', '', 'te-vroeg-afgerond'], ['64,3', '', 'antwoord-afronden'], ['64,3', '6,43', 'te-vroeg-afgerond'], ['64,28', '6,43', 'antwoord-afronden'], ['64,28', '', 'antwoord-afronden']])('answer %s after middle step "%s": %s', (raw, middle, want) => expect(code(checkAnswer(cloth, raw, middle))).toBe(want));
});

describe('arrows', () => {
  const back = (t: string, l: string) => checkArrows(rolls, '1', t, l, ['op1t', 'op1b']).faults.map(f => f.code);
  const on = (t: string, l: string) => checkArrows(rolls, 'c', t, l, ['op2t', 'op2b']).faults.map(f => f.code);
  test('right', () => { expect(back(': 6', ':6')).toEqual([]); expect(on('x 10', 'x 10')).toEqual([]); });
  test('faults', () => {
    expect(back(': 6', ': 4')).toEqual(['rijen-verschillen']);
    expect(back(': 6', '')).toEqual(['leeg']);
    expect(back('x 6', 'x 6')).toEqual(['teken-omgedraaid', 'teken-omgedraaid']);
    expect(back('- 5', ': 6')).toEqual(['opgeteld']);
    expect(back(': 4', ': 6')).toEqual(['verkeerd-getal']);
    expect(back('6', ': 6')).toEqual(['teken-vergeten']);
    expect(on('+ 9', 'x 10')).toEqual(['opgeteld']);
    expect(on(': 10', 'x 10')).toEqual(['teken-omgedraaid']);
  });
});

describe('typed lines', () => {
  test.each([['4,50 : 6 = 0,75', 'goed'], ['4,5/6=0,75 euro', 'goed'], ['€ 4,50 : 6 = € 0,75', 'goed'], ['= 4,50 : 6 = 0,75', 'goed'], ['1 broodje = 4,50 : 6 = 0,75', 'goed'],
    ['0,75', 'geen-som'], ['0,75 euro', 'geen-som'], ['4,50 : 6', 'geen-uitkomst'], ['4.50 : 6 = 0.75', 'punt'], ['4,50 : 6 = 0,57', 'rekenfout'], ['6 : 4,50 = 1,33', 'omgedraaid'], ['4,50 x 6 = 27', 'keer-in-plaats-van-delen'],
    ['4,50 : 10 = 0,45', 'andere-som'], ['4,50 - 6 = 1,50', 'opgeteld'], ['', 'leeg'], ['weet ik niet', 'niet-gelezen'], ['0,75 x 1 = 0,75', 'andere-som']])('to 1: %s: %s', (raw, want) => expect(code(checkLine(rolls, '1', raw, 'regel1'))).toBe(want));
  test.each([['0,75 x 10 = 7,50', 'goed'], ['10 x 0,75 = 7,5', 'goed'], ['4,50 : 6 x 10 = 7,50', 'goed'], ['4,50 x 10 : 6 = 7,50 euro', 'goed'], ['0,75 * 10 = 7,50', 'goed'], ['10 broodjes = 0,75 x 10 = 7,50', 'goed'],
    ['0,75 x 10 = 75', 'rekenfout'], ['4,50 x 10 = 45', 'verkeerde-kolom'], ['4,50 : 6 = 0,75', 'gestopt-bij-1'], ['4,50 + 4 = 8,50', 'opgeteld'], ['0,8 x 10 = 8', 'andere-som']])('to 10: %s: %s', (raw, want) => expect(code(checkLine(rolls, 'c', raw, 'regel2'))).toBe(want));
  test('two sums on one line are right, with a tip', () => {
    const r = checkLine(rolls, 'c', '4,50 : 6 = 0,75 x 10 = 7,50', 'regel2');
    expect(code(r)).toBe('goed'); expect(r.tip).toContain('eigen regel');
  });
  test.each([['1,3333... x 5 = 6,67', 'goed'], ['1,3333… x 5 = 6,67', 'goed'], ['1,33 x 5 = 6,67', 'goed'], ['4 : 3 x 5 = 6,67', 'goed'], ['1,33 x 5 = 6,65', 'te-vroeg-afgerond'], ['1,3333... x 5 = 6,6666...', 'goed']])('endless: %s: %s', (raw, want) => expect(code(checkLine(apples, 'c', raw, 'regel2'))).toBe(want));
});

test('choices', () => {
  expect(code(checkMoreOrLess(rolls, 'meer'))).toBe('goed');
  expect(code(checkMoreOrLess(rolls, 'minder'))).toBe('schatting');
  expect(whyOptions(rolls).map(o => code(checkWhy(rolls, o.id)))).toEqual(['goed', 'waarom-bij-1', 'waarom-optellen']);
  expect(code(checkGap({ ...rolls, hide: 'eind' }, '10'))).toBe('goed');
  expect(code(checkGap({ ...rolls, hide: 'tussen' }, '10'))).toBe('verkeerd-getal');
});

test('random input never crashes and is never right by accident', () => {
  const signs = ['1', '2', '0,75', '4,50', '10', '6', ':', 'x', '+', '-', '=', '(', ')', ',', '.', '...', ' ', 'euro', '%', '€', 'a'];
  let s = 7; const next = (n: number) => { s = (s * 48271) % 2147483647; return s % n; };
  for (let i = 0; i < 20000; i++) {
    const raw = Array.from({ length: 1 + next(8) }, () => signs[next(signs.length)]).join('');
    for (const r of [checkMiddle(rolls, raw), checkAnswer(rolls, raw), checkGap(rolls, raw), checkArrows(rolls, '1', raw, raw, ['a', 'b'])]) expect(Array.isArray(r.faults)).toBe(true);
    const line = checkLine(rolls, 'c', raw, 'r');
    if (!line.faults.length) expect(raw.replace(/\s/g, '')).toMatch(/0,75|4,50/);
  }
});
