import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { q } from '../core/q';
import { CONTEXTS, makeQuestion, numbers, type Level } from '../content/tables';
import { CONCEPTS } from '../content/concepts';
import { check, fieldsOf, finish, hint, isDone, newDraft, next, solution, stepOf, type Draft } from '../learning/exercise';
import { progress } from '../learning/progress';
import { Exercise } from './Exercise';
import { Home } from './Home';
import { Result, sense } from './Result';

vi.mock('react', async load => { const r = await load<typeof import('react')>(); return { ...r, useLayoutEffect: r.useEffect }; });
const T = '2027-01-05T10:00:00.000Z', nothing = () => {};
const text = (html: string) => html.replace(/<[^>]+>/g, ' ');

test('every step of every situation shows complete Dutch text', () => {
  for (const c of CONTEXTS) for (const level of [1, 2, 3] as Level[]) for (const hide of ['eind', 'tussen'] as const) for (const endless of c.endless && level === 3 ? [false, true] : [false]) {
    let d: Draft = newDraft(makeQuestion({ seed: 5, level, hide, endless, contextId: c.id }), 's', 'id', T);
    while (!isDone(d)) {
      const html = renderToStaticMarkup(<Exercise draft={d} place="Oefening 1 van 5" onChange={nothing} onDone={nothing} onStop={nothing} onExplain={nothing} covered={false} />);
      expect(text(html)).not.toMatch(/undefined|NaN|\[object|[{}]|×/);
      expect((html.match(/<input/g) ?? []).length).toBe(['waarom', 'schatting'].includes(stepOf(d)!) ? 0 : fieldsOf(d.question, stepOf(d)).length);
      // The answer may not be visible before she has found it.
      if (level === 3 && d.step < 2) expect(text(html)).not.toContain(` ${solution(d.question).x} `);
      const f = fieldsOf(d.question, stepOf(d));
      d = f.length ? check({ ...d, values: { ...d.values, ...Object.fromEntries(f.map(k => [k, solution(d.question)[k]])) } }, T).draft : next(d);
    }
    const html = renderToStaticMarkup(<Result record={finish(d, 'a', T)} last={null} nextLevel={3} final={false} onNext={nothing} onStop={nothing} />);
    expect(text(html)).not.toMatch(/undefined|NaN|\[object|[{}]|×/);
  }
});

test('"Kan dit antwoord?" makes a true statement', () => {
  for (let seed = 1; seed <= 3000; seed++) {
    const z = makeQuestion({ seed, level: 3, endless: seed % 4 === 0 }), v = numbers(z), s = sense(z), ratio = v.c.div(v.a);
    const m = /meer dan (\d+) keer zoveel als/.exec(s);
    if (m) expect(ratio.cmp(q(Number(m[1]))) > 0 && ratio.cmp(q(Number(m[1]) + 1)) < 0).toBe(true);
    else if (s.includes('maar minder dan 2 keer')) expect(ratio.cmp(q(1)) > 0 && ratio.cmp(q(2)) < 0).toBe(true);
    else if (s.includes('meer dan de helft')) expect(ratio.cmp(q(1)) < 0 && ratio.cmp(q(1, 2)) > 0).toBe(true);
    else { expect(s).toContain('minder dan de helft'); expect(ratio.cmp(q(1, 2)) < 0).toBe(true); }
  }
});

test('a step filled in by the app is not called right', () => {
  let d = check({ ...newDraft(makeQuestion({ seed: 3, level: 2 }), 's', 'id', T), values: { x: '' } }, T).draft;
  for (const _ of [1, 2, 3]) d = hint(d).draft;
  d = check(d, T).draft;
  d = check({ ...d, values: { ...d.values, gat: solution(d.question).gat } }, T).draft;
  const html = renderToStaticMarkup(<Result record={finish(d, 'a', T)} last={null} nextLevel={2} final={false} onNext={nothing} onStop={nothing} />);
  expect(html).toContain('Met hulp gedaan'); expect(html).toContain('Ingevuld door de app'); expect(html).not.toContain('Goed met hint'); expect(html).toContain('In één keer goed');
});

test('home screen in each state', () => {
  const p = progress([]), base = { progress: p, draft: null, done: 0, notes: { newer: 0, unreadable: 0 }, now: new Date(T), onStart: nothing, onExample: nothing, onExplain: nothing, onRetry: nothing };
  expect(renderToStaticMarkup(<Home {...base} save="goed" />)).toContain('Nieuw');
  expect(renderToStaticMarkup(<Home {...base} save="mislukt" />)).toContain('Bewaren lukt nu niet');
  expect(renderToStaticMarkup(<Home {...base} save="goed" notes={{ newer: 0, unreadable: 1 }} />)).toContain('Er is niets gewist');
});

test('the sums in the explanations are right', () => {
  const value = (s: string) => Number(s.replace(/\.\.\.$/, '').replace(',', '.'));
  for (const c of CONCEPTS) for (const l of [...c.example.lines, ...c.tryIt.lines]) {
    const m = /^([\d,.]+) ([:x]) ([\d,.]+) = ([\d,.]+)$/.exec(l);
    if (!m) { expect(l).toContain('Antwoord'); continue; }
    const got = m[2] === ':' ? value(m[1]) / value(m[3]) : value(m[1]) * value(m[3]);
    // A number with ... is cut off at the last digit shown, in the sum as well as in the result; the others must be exact.
    const cut = (x: string) => (x.endsWith('...') ? 10 ** -(x.replace('...', '').split(',')[1]?.length ?? 0) : 0);
    expect(Math.abs(got - value(m[4])), l).toBeLessThan(cut(m[4]) + cut(m[1]) * value(m[3]) + 1e-9);
  }
});
