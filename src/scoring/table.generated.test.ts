import { describe, expect, test } from 'vitest';
import { nl } from '../core/q';
import { random } from '../core/random';
import { answerOf, count, CONTEXTS, lines, makeQuestion, mistakes, numbers, show, showMiddle } from '../content/tables';
import { checkAnswer, checkLine, checkMiddle } from './table';

const code = (r: { faults: { code: string }[] }) => r.faults[0]?.code ?? 'goed';

/** Every context, 1,000 seeds each: the app's own model answer must score, and each typical mistake must get its own name. */
describe.each(CONTEXTS.flatMap(c => (c.endless ? [false, true] : [false]).map(endless => ({ id: c.id, endless }))))('generated questions: $id, endless $endless', ({ id, endless }) => {
  test('1,000 seeds', () => {
    const bad: string[] = [], texts = new Set<string>();
    for (let seed = 1; seed <= 1000; seed++) {
      const z = makeQuestion({ seed, level: 3, contextId: id, endless }), v = numbers(z), l = lines(z);
      texts.add(z.text + z.ask);
      const expectCode = (what: string, r: { faults: { code: string }[] }, want: string) => { if (code(r) !== want) bad.push(`${seed} ${what}: ${code(r)} instead of ${want}`); };
      // separate check in ordinary floating point
      if (Math.abs((z.b.n / z.b.d / (z.a.n / z.a.d)) * (z.c.n / z.c.d) - v.x.num()) > 1e-9 * v.x.num()) bad.push(`${seed} value`);
      if (/[{}]|undefined|NaN/.test(z.text + z.ask + l.given + l.answer + Object.values({ ...l.toOne, ...l.toAsked }).join())) bad.push(`${seed} text`);
      expectCode('middle', checkMiddle(z, showMiddle(v.m, z.money)), 'goed');
      expectCode('answer', checkAnswer(z, show(answerOf(z, v.x), z.money)), 'goed');
      expectCode('line 1', checkLine(z, '1', `${l.toOne.sum} = ${l.toOne.result}`, 'r'), 'goed');
      expectCode('line 2', checkLine(z, 'c', `${l.toAsked.sum} = ${l.toAsked.result} ${z.unit}`, 'r'), 'goed');
      expectCode('line 2 whole', checkLine(z, 'c', `${show(v.b, z.money)} : ${nl(v.a)} x ${nl(v.c)} = ${l.toAsked.result}`, 'r'), 'goed');
      for (const [name, x] of Object.entries(mistakes(v))) {
        if (name === 'goed') continue;
        const typed = nl(x, x.fits(6) ? undefined : 2);
        expectCode(`${name} ${typed}`, checkAnswer(z, typed), name);
      }
      if (count(z, v.a).startsWith('1 ')) bad.push(`${seed} known number is 1`);
    }
    expect(bad.slice(0, 5)).toEqual([]);
    expect(texts.size).toBeGreaterThan(80);
  });
});

test('about one in three questions asks for less than is given, in every situation', () => {
  const r = random(20270105);
  for (const c of CONTEXTS) for (const endless of c.endless ? [false, true] : [false]) {
    const less = new Set<string>(); let n = 0;
    for (let i = 0; i < 900; i++) { const z = makeQuestion({ seed: r.int(0, 4294967295), level: 3, contextId: c.id, endless }), v = numbers(z); if (v.c.cmp(v.a) < 0) { n++; less.add(z.text + z.ask); } }
    expect(n / 900, c.id).toBeGreaterThan(0.27); expect(n / 900, c.id).toBeLessThan(0.4); expect(less.size, c.id).toBeGreaterThan(10);
  }
});
