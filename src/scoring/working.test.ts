import { describe, expect, test } from 'vitest';
import { nl, q, toFraction } from '../core/q';
import { answerOf, CONTEXTS, makeQuestion, numbers, show, showMiddle, type TableQuestion } from '../content/tables';
import { solution } from '../learning/exercise';
import { checkAnswer, checkLine, checkRows, checkSetup, rowOptions } from './table';
import { checkWorking } from './working';

const rolls: TableQuestion = {
  templateId: 'vh-tabel', templateVersion: 1, seed: 0, skillId: 'VH-01', level: 4, contextId: 'broodjes', endless: false, text: 't', ask: 'v',
  rows: ['broodjes', 'prijs in €'], one: 'broodje', many: 'broodjes', unit: 'euro', money: true, a: toFraction(q(6)), b: toFraction(q(9, 2)), c: toFraction(q(10)),
  spare: { value: toFraction(q(12)), label: 'minuten lopen' },
};
const apples: TableQuestion = { ...rolls, contextId: 'appels', endless: true, rows: ['kilo', 'prijs in €'], one: 'kilo', many: 'kilo', a: toFraction(q(3)), b: toFraction(q(4)), c: toFraction(q(5)), spare: { value: toFraction(q(14)), label: 'kisten' } };
const code = (z: TableQuestion, raw: string) => { const f = checkWorking(z, raw).faults[0]; return f ? `${f.kind} ${f.code}` : 'goed'; };

describe('a typed calculation: 6 broodjes for € 4,50, asked 10', () => {
  test.each([
    ['4,50 : 6 = 0,75\n0,75 x 10 = 7,50'], ['4,5/6=0,75\n0,75*10=7,5'], ['4,50 : 6 x 10 = 7,50'], ['10 : 6 x 4,50 = 7,50'],
    ['6 broodjes = 4,50 euro\n1 broodje = 4,50 : 6 = 0,75 euro\n10 broodjes = 0,75 x 10 = 7,50 euro\nAntwoord: 7,50 euro'],
    ['1 broodje: € 4,50 : 6 = € 0,75\n10 broodjes: 10 x € 0,75 = € 7,50\nantwoord € 7,50'], ['prijs per broodje: 4,50 : 6 = 0,75\n\n0,75 x 10 = 7,50\n'],
    ['4,50 : 3 = 1,50\n1,50 x 5 = 7,50'], ['4,50 : 6 = 0,75\n0,75 x 4 = 3\n4,50 + 3 = 7,50'], ['10 : 6 = 1,6667\n4,50 x 1,6667 = 7,50'], ['4,50 x 10 = 45\n45 : 6 = 7,50'],
    ['6 : 4,50 = 1,3333...\n10 : 1,3333... = 7,50'], ['Antwoord: 4,50 : 6 x 10 = 7,50 euro'], ['4,50 : 6 = 0,75 x 10 = 7,50'], ['4,50 : 6 = 0,75\n10 - 6 = 4\n4 x 0,75 = 3\n3 + 4,50 = 7,50'],
  ])('right by any route: %j', raw => expect(code(rolls, raw)).toBe('goed'));
  test('steps chained with = are right, with advice', () => expect(checkWorking(rolls, '4,50 : 6 = 0,75 x 10 = 7,50').tip).toContain('eigen regel'));
  test.each([
    ['', 'vorm leeg'], ['  \n ', 'vorm leeg'], ['7,50', 'vorm geen-som'], ['Antwoord: 7,50 euro', 'vorm geen-som'], ['6 broodjes = 4,50\n1 broodje = 0,75\n10 broodjes = 7,50', 'vorm geen-som'],
    ['4,50 : 6', 'vorm geen-uitkomst'], ['4,50 : 6 = 0,75\n0,75 x 10', 'vorm geen-uitkomst'],
    ['4.50 : 6 = 0.75\n0.75 x 10 = 7.50', 'komma punt'], ['4,50 : 6 = 0,75\n0,75 x 10 = 7,50\nAntwoord: 7.50', 'komma punt'],
    ['4,50 : 6 = 0,57\n0,57 x 10 = 5,70', 'slip rekenfout'], ['4,50 : 6 = 0,75\n0,75 x 10 = 75', 'slip rekenfout'], ['4,50 : 6 = 0,75\n0,75 x 10 = 7,50\nAntwoord: 7 euro', 'slip antwoord-anders'],
    ['4,50 : 6 = 0,8\n0,8 x 10 = 8', 'komma te-vroeg-afgerond'], ['4,50 : 6 = 0,75', 'slip stap-mist'], ['0,75 x 10 = 7,50', 'slip stap-mist'], ['4,50 : 6 = 0,75\n4,50 + 3 = 7,50', 'slip stap-mist'],
    ['6 : 4,50 = 0,75\n0,75 x 10 = 7,50', 'aanpak omgedraaid'], ['6 : 4,50 = 1,33\n1,33 x 10 = 13,30', 'aanpak omgedraaid'], ['4,50 : 10 = 0,45\n0,45 x 6 = 2,70', 'aanpak verkeerd-paar'],
    ['4,50 x 10 = 45', 'aanpak verkeerde-kolom'], ['4,50 x 6 = 27', 'aanpak keer-in-plaats-van-delen'], ['10 - 6 = 4\n4,50 + 4 = 8,50', 'aanpak opgeteld'], ['4,50 : 6 = 0,75\n0,75 x 4 = 3', 'aanpak alleen-erbij'],
    ['4,50 x 12 = 54', 'aanpak overbodig-getal'], ['4,50 : 7 = 0,64', 'onbekend niet-herkend'], ['ik deel ( door 6 = \n iets', 'onbekend niet-herkend'], ['4,50 : 0 = 0', 'onbekend niet-herkend'],
  ])('%j gives %s', (raw, want) => expect(code(rolls, raw)).toBe(want));
  test.each([
    ['Antwoord: 10 broodjes kosten 7,50 euro'], ['Antwoord: voor 10 broodjes betaal je € 7,50'], ['Antwoord: 10 broodjes = 7,50'], ['Dus 10 broodjes kosten 7,50'], ['Het antwoord is 7,50'], ['7,50 - 4,50 = 3\nAntwoord: 7,50'],
  ])('an answer in her own words: %s', a => expect(code(rolls, `4,50 : 6 = 0,75\n0,75 x 10 = 7,50\n${a}`)).toBe('goed'));
  test.each([
    ['10 broodjes kosten 0,75 x 10 = 7,50'], ['0,75 x 10 = 7,50 voor 10 broodjes'], ['0,75 x 10 = 7,50 (10 broodjes)'], ['0,75 x 10 is 7,50'], ['x 10 = 7,50'], ['= 0,75 x 10 = 7,50'], ['10 broodjes*0,75 = 7,50'], ['0,75 euro×10 = 7,50 euro'],
    ['10 broodjesx€0,75 = 7,50'], ['2) 0,75 x 10 = 7,50'], ['- 0,75 x 10 = 7,50'], ['stap 2 0,75 x 10 = 7,50'], ['10 x 75 cent = 7,50'], [',75 x 10 = 7,50'], ['7,50 = 0,75 x 10'], ['10 broodjes kosten 7,50 want 0,75 x 10 = 7,50'], ['0,75 keer 10 = 7,50'],
  ])('a second line in her own words: %s', l => expect(code(rolls, `4,50 : 6 = 0,75\n${l}`)).toBe('goed'));
  test.each([
    ['4,50 : 6 x 10 = 0,75 x 10 = 7,50'], ['4,50 : 6 = 10 x 0,75 = 7,50'], ['4,50 : 6 = 0,75 en 0,75 x 10 = 7,50'], ['4,50 : 6 = 0,75. 0,75 x 10 = 7,50.'], ['4,50 gedeeld door 6 = 0,75\n0,75 keer 10 = 7,50'], ['4,50 : 6 = 75 cent\n0,75 x 10 = 7,50'],
  ])('other ways to write it: %j', raw => expect(code(rolls, raw)).toBe('goed'));
  test('a later line may correct an earlier one', () => expect(checkWorking(rolls, '4,50 : 6 = 0,57\n4,50 : 6 = 0,75\n0,75 x 10 = 7,50')).toMatchObject({ faults: [], tip: expect.stringContaining('Haal de oude regel weg') }));
  test.each([
    ['4,50 x 10 = 45\n45 : 6', 'vorm geen-uitkomst'], ['4,50 : 6 = 0,75\n0,75 x 10 =', 'vorm geen-uitkomst'], ['4,50 : 6 = 0,75\n10 broodjes = 0,75 x 10', 'vorm geen-uitkomst'], ['4,50 : 6 = 0,75\n10 broodjes 0,75 x 10 = 7,50', 'onbekend niet-herkend'],
    ['4,50 : 6 = 0,75\n0,75 x 10 = 7,50\n7,50 + 4,50 = 12', 'vorm welk-antwoord'], ['4,50 : 6 = 0,75\n0,75 x 10 = 7,50\nAntwoord: 10 broodjes = 75 euro', 'slip antwoord-anders'], ['4,50 : 6 = 0,75\n0,75 x 10 = 7,50\nDus 10 broodjes kosten 75 euro', 'slip antwoord-anders'],
    ['4,50 x 10 = 45\n54 : 6 = 7,50', 'slip rekenfout'], ['4,50 x 10 = 7,50', 'aanpak verkeerde-kolom'],
  ])('unfinished, unclear or wrong at the end: %j gives %s', (raw, want) => expect(code(rolls, raw)).toBe(want));
  test('a unit of one letter', () => {
    const paint: TableQuestion = { ...rolls, contextId: 'verf', rows: ['m²', 'liter verf'], one: 'm²', many: 'm²', unit: 'liter', money: false, a: toFraction(q(8)), b: toFraction(q(6, 5)), c: toFraction(q(36)), spare: { value: toFraction(q(5)), label: 'uur drogen' } };
    expect(code(paint, '1 m²: 1,2 : 8 = 0,15\n36 m²: 0,15 x 36 = 5,4')).toBe('goed');
  });
  test('a result can be the same number as the one asked', () => {
    const plants: TableQuestion = { ...rolls, contextId: 'planten', b: toFraction(q(24)), c: toFraction(q(8)) };                    // 6 cost 24, asked 8: 24 : 3 = 8 for two plants
    expect(code(plants, '24 : 3 = 8\n4 x 8 = 32')).toBe('goed');
  });
  test('the line with the mistake is named, but only if there are more lines', () => {
    expect(checkWorking(rolls, '4,50 : 6 = 0,75\n0,75 x 10 = 75').faults[0].text).toMatch(/^Regel 2: de uitkomst/);
    expect(checkWorking(rolls, '4,50 x 10 = 45').faults[0].text).toMatch(/^Je hebt/);
  });
});

describe('a middle step that does not end: 3 kilo for € 4, asked 5', () => {
  test.each([['4 : 3 = 1,3333...\n1,3333... x 5 = 6,67'], ['4 : 3 = 1,33\n1,33 x 5 = 6,67'], ['4 : 3 = 1,3333\n1,3333 x 5 = 6,6666...\nAntwoord: 6,67'], ['4 : 3 x 5 = 6,67'], ['5 kilo = 4 : 3 x 5 = 6,6667\nAntwoord: € 6,67']])('right: %j', raw => expect(code(apples, raw)).toBe('goed'));
  test.each([
    ['4 : 3 = 1,33\n1,33 x 5 = 6,65', 'komma te-vroeg-afgerond'], ['4 : 3 = 1,3\n1,3 x 5 = 6,50', 'komma te-vroeg-afgerond'], ['4 : 3 = 1\n1 x 5 = 5', 'komma te-vroeg-afgerond'],
    ['4 : 3 = 1,3333...\n1,3333... x 5 = 6,7', 'komma antwoord-afronden'], ['4 : 3 = 1,3333...\n1,3333... x 5 = 6,6666...\nAntwoord: 6,6666', 'komma antwoord-anders'], ['3 : 4 = 0,75\n0,75 x 5 = 3,75', 'aanpak omgedraaid'],
    ['4 : 3 = 1,3333...\n1,3333... x 5 = 6,66', 'komma antwoord-afronden'], ['4 : 3 = 1,3333...\n1,3333... x 5 = 6,6666...\nAntwoord: 6,66', 'komma antwoord-anders'], ['4 : 3 = 1.333\n1.333 x 5 = 6,67', 'komma punt'],
  ])('%j gives %s', (raw, want) => expect(code(apples, raw)).toBe(want));
});

test('rounding advice fits the question', () => {
  const text = (z: TableQuestion, raw: string) => checkWorking(z, raw).faults[0]?.text;
  expect(text(rolls, '4,50 : 6 x 10 = 8')).toContain('Rond hier niet af'); expect(text(apples, '4 : 3 x 5 = 6,66')).toContain('derde cijfer'); expect(text(apples, '4 : 3 x 5 = 6,7')).toContain('twee cijfers achter de komma');
  expect(checkWorking(apples, '4 : 3 x 5 = 6,6666...').tip).toContain('hele centen'); expect(checkWorking(apples, '4 : 3 x 5 = 6,6666... = 6,67').tip).toBeUndefined();
});

describe('the table from the text', () => {
  const set = (a: string, b: string, c: string) => checkSetup(rolls, { a, b, c }).faults.map(f => `${f.field} ${f.kind} ${f.code}`).join(', ') || 'goed';
  test.each([
    ['6', '4,50', '10', 'goed'], ['6', '€ 4,5', '10', 'goed'], ['10', '4,50', '6', 'a aanpak verkeerd-paar, c aanpak verkeerd-paar'], ['4,50', '6', '10', 'a aanpak rijen-door-elkaar, b aanpak rijen-door-elkaar'],
    ['12', '4,50', '10', 'a aanpak overbodig-getal'], ['6', '4,50', '12', 'c aanpak overbodig-getal'], ['6', '5,40', '10', 'b slip niet-in-tekst'], ['6', '4.50', '10', 'b komma punt'], ['6', '', '10', 'b vorm leeg'], ['1', '4,50', '10', 'a slip niet-in-tekst'],
  ])('%s and %s, asked %s: %s', (a, b, c, want) => expect(set(a, b, c)).toBe(want));
  test('only the rows of the question are right', () => expect(rowOptions(rolls).map(o => [o.text, checkRows(rolls, o.id).faults.length])).toEqual([['broodjes en prijs in €', 0], ['broodjes en minuten lopen', 1], ['minuten lopen en prijs in €', 1]]));
});

/** Every situation, 500 seeds each: complete text with every number in it, the model answer scores, and each typical mistake gets its own name. */
test.each(CONTEXTS.flatMap(c => (c.endless ? [false, true] : [false]).map(endless => ({ id: c.id, endless }))))('from text to table, 500 questions: $id, endless $endless', ({ id, endless }) => {
  const bad: string[] = [], texts = new Set<string>(), first = new Set<string>();
  for (let seed = 1; seed <= 500; seed++) {
    const z = makeQuestion({ seed, level: 4, contextId: id, endless }), v = numbers(z), s = solution(z), spare = q(z.spare!.value.n, z.spare!.value.d), all = z.text + ' ' + z.ask;
    const want = (what: string, got: string, wish: string) => { if (got !== wish) bad.push(`${seed} ${what}: ${got} instead of ${wish}`); };
    texts.add(all); first.add(z.ask.replace(/\d+/g, '#'));
    if (/[{}]|undefined|NaN/.test(all)) bad.push(`${seed} text`);
    for (const x of [s.a, s.b, s.c, nl(spare)]) if (!all.split(/[^\d.,]+/).some(w => w.replace(/[.,]$/, '') === x)) bad.push(`${seed} ${x} is not in the text`);
    if ([v.a, v.b, v.c, v.m, v.x].some(x => x.eq(spare))) bad.push(`${seed} the spare number is needed`);
    want('setup', checkSetup(z, { a: s.a, b: s.b, c: s.c }).faults[0]?.code ?? 'goed', 'goed');
    want('swapped', checkSetup(z, { a: s.c, b: s.b, c: s.a }).faults[0]?.code ?? 'goed', 'verkeerd-paar');
    want('spare', checkSetup(z, { a: s.a, b: s.b, c: nl(spare) }).faults[0]?.code ?? 'goed', 'overbodig-getal');
    const B = show(v.b, z.money), M = showMiddle(v.m, z.money), X = show(answerOf(z, v.x), z.money), C = nl(v.c), A = nl(v.a), r = (x: typeof v.x) => nl(x, x.fits(4) ? undefined : 4);
    want('model', code(z, s.werk), 'goed'); want('short', code(z, `${s.regel1}\n${s.regel2}`), 'goed'); want('one line', code(z, `${B} : ${A} x ${C} = ${X}`), 'goed'); want('cross', code(z, `${B} x ${C} = ${r(v.b.mul(v.c))}\n${r(v.b.mul(v.c))} : ${A} = ${X}`), 'goed');
    want('factor', code(z, `${C} : ${A} = ${r(v.c.div(v.a))}\n${B} x ${r(v.c.div(v.a))} = ${X}`), 'goed');
    want('slip', code(z, `${B} : ${A} = ${r(v.m.mul(q(13, 10)))}\n${r(v.m.mul(q(13, 10)))} x ${C} = ${r(v.x.mul(q(13, 10)))}`), 'slip rekenfout');
    want('reversed', code(z, `${A} : ${B} = ${r(v.a.div(v.b))}\n${r(v.a.div(v.b))} x ${C} = ${r(v.a.div(v.b).mul(v.c))}`), 'aanpak omgedraaid');
    want('wrong column', code(z, `${B} : ${A} = ${M}\n${B} x ${C} = ${r(v.b.mul(v.c))}`), 'aanpak verkeerde-kolom');
    want('wrong pair', code(z, `${B} : ${C} = ${r(v.b.div(v.c))}\n${r(v.b.div(v.c))} x ${A} = ${r(v.b.div(v.c).mul(v.a))}`), 'aanpak verkeerd-paar');
    want('stopped', code(z, `${B} : ${A} = ${M}`), 'slip stap-mist'); want('no sum', code(z, `Antwoord: ${X}`), 'vorm geen-som');
    if (v.c.cmp(v.a) > 0) want('added', code(z, `${C} - ${A} = ${nl(v.c.sub(v.a))}\n${B} + ${nl(v.c.sub(v.a))} = ${r(v.b.add(v.c.sub(v.a)))}`), 'aanpak opgeteld');
  }
  expect(bad.slice(0, 6)).toEqual([]);
  expect(texts.size).toBeGreaterThan(150); expect(first.size).toBe(2);
});

test('any text is judged without an error, and only a right route counts as right', () => {
  let s = 7; const r = (k: number) => { s = (s * 48271) % 2147483647; return s % k; };
  const parts = ['4,50', '6', '10', '0,75', '7,50', '12', '3', ':', 'x', '+', '-', '=', '\n', 'broodjes', 'Antwoord:', '(', ')', '€', '...', '%', '.', ',', ' '];
  for (let i = 0; i < 20000; i++) {
    const raw = Array.from({ length: 1 + r(14) }, () => parts[r(parts.length)]).join(r(2) ? ' ' : '');
    const got = code(rolls, raw);
    if (got === 'goed') expect(raw.replace(/\s/g, ''), raw).toMatch(/=€?7,5/);
  }
});

describe('at least four decimals: everything that follows from them is right', () => {
  const plants: TableQuestion = { ...apples, contextId: 'planten', rows: ['planten', 'prijs in €'], one: 'plant', many: 'planten', a: toFraction(q(7)), b: toFraction(q(20)), c: toFraction(q(15)), spare: { value: toFraction(q(50)), label: 'cm hoog' } };
  const seven: TableQuestion = { ...plants, a: toFraction(q(9)), b: toFraction(q(22)), c: toFraction(q(20)) };                                                     // 22 : 9 = 2,4444..., answer 48,89
  test.each(['20 : 7 = 2,8571\n2,8571 x 15 = 42,8565\nAntwoord: 42,86', '20 : 7 = 2,8571...\n2,8571... x 15 = 42,86', '20 : 7 = 2,857\n2,857 x 15 = 42,855\nAntwoord: 42,86', '15 : 7 = 2,1429\n2,1429 x 20 = 42,858\nAntwoord: 42,86', '20 : 7 = 2,857142857\n2,857142857 x 15 = 42,857142855\nAntwoord: 42,86'])('%j is right', raw => expect(checkWorking(plants, raw)).toEqual({ faults: [] }));
  test('a cent off because of four decimals is right, with the exact amount', () => {
    let seen = 0;
    for (let seed = 1; seed <= 3000; seed++) {
      const z = makeQuestion({ seed, level: 4, endless: true }), v = numbers(z), m = v.m.cut(4), x = m.mul(v.c).round(2), right = v.x.round(2); if (x.eq(right)) continue; seen++;
      const M = nl(m, 4), X = nl(x, 2), C = nl(v.c);
      for (const r of [checkAnswer(z, X, M), checkLine(z, 'c', `${M} x ${C} = ${X}`, 'regel2'), checkWorking(z, `${nl(v.b)} : ${nl(v.a)} = ${M}\n${M} x ${C} = ${X}`), checkWorking(z, `${nl(v.b)} : ${nl(v.a)} = ${M}\n${M} x ${C} = ${nl(m.mul(v.c), 4)}\nAntwoord: ${X}`)])
        expect(r).toEqual({ faults: [], tip: `Goed gerekend. Met alle cijfers in je rekenmachine kom je op ${nl(right, right.isInt() ? undefined : 2)}.` });
    }
    expect(seen).toBeGreaterThan(10);
  });
  test('two decimals are still too few, and the comment says how many are needed', () => {
    const r = checkWorking(seven, '22 : 9 = 2,44\n2,44 x 20 = 48,80'); expect(r.faults[0]).toMatchObject({ code: 'te-vroeg-afgerond', kind: 'komma' }); expect(r.faults[0].text).toContain('minstens vier cijfers achter de komma');
    expect(checkAnswer(seven, '48,80', '2,44').faults[0]).toMatchObject({ code: 'te-vroeg-afgerond', kind: 'komma' });
  });
  test('an answer that is not rounded yet asks for two decimals', () => { for (const x of ['48,8889', '48,888', '48,9']) expect(checkAnswer(seven, x, '2,4444').faults[0]).toMatchObject({ code: 'antwoord-afronden', kind: 'komma', text: 'Bijna goed. Rond je antwoord af op hele centen. Dat zijn twee cijfers achter de komma.' }); });
});
