import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { nl, q } from '../core/q';
import { amount, CONTEXTS, count, makeQuestion, numbers, type Level } from '../content/tables';
import { CONCEPTS } from '../content/concepts';
import { check, fieldsOf, finish, hint, isChoice, isDone, newDraft, next, solution, stepOf, type Draft } from '../learning/exercise';
import type { AppRecord } from '../core/records';
import { LEVEL_SETTING, progress, type Progress } from '../learning/progress';
import { Exercise } from './Exercise';
import { End, Home, Levels } from './Home';
import { Result, sense } from './Result';
import { Share } from './Share';
import type { ShareState } from './useSharing';

vi.mock('react', async load => { const r = await load<typeof import('react')>(); return { ...r, useLayoutEffect: r.useEffect }; });
const T = '2027-01-05T10:00:00.000Z', nothing = () => {};
const text = (html: string) => html.replace(/<[^>]+>/g, ' ');

test('the result does not judge a calculation the app could not read', () => {
  let d: Draft = newDraft(makeQuestion({ seed: 5, level: 4, contextId: 'broodjes' }), 's', 'id', T);
  while (stepOf(d) !== 'opschrijven') { const f = fieldsOf(d.question, stepOf(d)); d = check({ ...d, values: { ...d.values, ...Object.fromEntries(f.map(k => [k, solution(d.question)[k]])) } }, T).draft; }
  const { b, c } = numbers(d.question);
  for (const werk of [`${nl(b)} x ${nl(c)} = ${nl(b.mul(c))}`, '100 - 7 = 93', '100 - 7 = 93']) d = check({ ...d, values: { ...d.values, werk } }, T).draft;
  expect(isDone(d)).toBe(true);
  expect(text(renderToStaticMarkup(<Result record={finish(d, 'a', T)} last={null} nextLevel={3} final={false} onNext={nothing} onStop={nothing} />))).toContain('Vergelijk je berekening');
});

test('the explanation of the choice of rows is complete for every situation', () => {
  for (const c of CONTEXTS) for (let seed = 1; seed <= 20; seed++) {
    const q0 = makeQuestion({ seed, level: 4, contextId: c.id });
    let d: Draft = newDraft(q0, 's', 'id', T), r = check({ ...d, values: { rijen: 'onder-overbodig' } }, T); r = check({ ...r.draft, values: { rijen: 'boven-overbodig' } }, T);
    const [asked, known, spare] = r.feedback!.points!, all = `${q0.text} ${q0.ask}`;
    expect(asked[1]).toContain(q0.rows[1]); expect(all).toContain(`${nl(numbers(q0).c)} `); expect(asked[1]).toContain(nl(numbers(q0).c));
    expect(known[1]).toContain(nl(numbers(q0).a)); expect(spare[1]).toMatch(/^[\d.]+ [^.]+\. [A-Z][^.]+\.$/); expect(spare[1]).toContain(c.spare.why);
    const html = renderToStaticMarkup(<Exercise draft={r.draft} place="Oefening 1 van 5" onChange={nothing} onDone={nothing} onStop={nothing} onExplain={nothing} covered={false} />);
    expect((html.match(/option tried/g) ?? []).length).toBe(2);
    d = check({ ...r.draft, values: { rijen: 'goed' } }, T).draft;
    while (!isDone(d)) { const f = fieldsOf(d.question, stepOf(d)); d = check({ ...d, values: { ...d.values, ...Object.fromEntries(f.map(k => [k, solution(d.question)[k]])) } }, T).draft; }
    expect(text(renderToStaticMarkup(<Result record={finish(d, 'a', T)} last={null} nextLevel={3} final={false} onNext={nothing} onStop={nothing} />))).toContain('Goed na uitleg');
  }
});

test('every step of every situation shows complete Dutch text', () => {
  for (const c of CONTEXTS) for (const level of [1, 2, 3, 4] as Level[]) for (const hide of ['eind', 'tussen'] as const) for (const endless of c.endless && level >= 3 ? [false, true] : [false]) {
    let d: Draft = newDraft(makeQuestion({ seed: 5, level, hide, endless, contextId: c.id }), 's', 'id', T);
    const first = renderToStaticMarkup(<Exercise draft={d} place="Oefening 1 van 5" onChange={nothing} onDone={nothing} onStop={nothing} onExplain={nothing} covered={false} />);
    expect(text(first).replace(/\s|&nbsp;/g, '')).toContain((d.question.text + d.question.ask).replace(/\s/g, '')); expect(first).toContain('Lees eerst de tekst'); expect(first).not.toMatch(/<input|<textarea|option|class="num|<table|Hint|Controleer/);
    d = { ...d, read: true };
    while (!isDone(d)) {
      const html = renderToStaticMarkup(<Exercise draft={d} place="Oefening 1 van 5" onChange={nothing} onDone={nothing} onStop={nothing} onExplain={nothing} covered={false} />);
      expect(text(html)).not.toMatch(/undefined|NaN|\[object|[{}]|×/);
      expect((html.match(/<(input|textarea)/g) ?? []).length).toBe(isChoice(stepOf(d)) ? 0 : fieldsOf(d.question, stepOf(d)).length);
      // The answer may not be visible before she has found it.
      if ((level === 3 && d.step < 2) || (level === 4 && d.step < 3)) expect(text(html)).not.toContain(` ${solution(d.question).x} `);
      const f = fieldsOf(d.question, stepOf(d));
      d = f.length ? check({ ...d, values: { ...d.values, ...Object.fromEntries(f.map(k => [k, solution(d.question)[k]])) } }, T).draft : next(d);
    }
    const html = renderToStaticMarkup(<Result record={finish(d, 'a', T)} last={null} nextLevel={3} final={false} onNext={nothing} onStop={nothing} />);
    expect(text(html)).not.toMatch(/undefined|NaN|\[object|[{}]|×/);
  }
});

test('"Kan dit antwoord kloppen?" makes a true statement', () => {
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

test('the estimate is about the final answer, not about the middle step', () => {
  for (const c of CONTEXTS) for (let seed = 1; seed <= 12; seed++) {
    const z = makeQuestion({ seed, level: 3, contextId: c.id }), v = numbers(z), about = count(z, v.c), good = solution(z).schatting, d: Draft = { ...newDraft(z, 's', 'id', T), read: true };
    const page = text(renderToStaticMarkup(<Exercise draft={d} place="" done={0} onChange={nothing} onDone={nothing} onStop={nothing} onExplain={nothing} covered={false} />)).replace(/\s+/g, ' ');
    expect(page).toContain(`Hoort er bij ${about} meer of minder dan ${amount(z, v.b)}?`.replace(/\s+/g, ' ')); expect(page).toContain('De tussenstap komt hierna');
    const right = check({ ...d, values: { schatting: good } }, T).feedback!, wrong = { ...d, values: { schatting: good === 'meer' ? 'minder' : 'meer' } }, first = check(wrong, T), second = check({ ...first.draft, values: wrong.values }, T).feedback!;
    expect(right.text).toContain(`Bij ${about} hoort dus ${good} dan`); expect(right.text.includes('wel kleiner')).toBe(good === 'meer'); expect(v.a.cmp(q(1)) > 0).toBe(true);
    expect(first.feedback!.text).toContain('Kijk naar het eindantwoord'); expect(second.text).toContain(`bij ${about} ook ${good} dan`);
  }
});

test('home screen in each state', () => {
  const p = progress([]), base = { progress: p, draft: null, done: 0, share: 'uit' as ShareState, notes: { newer: 0, unreadable: 0 }, now: new Date(T), onStart: nothing, onLevel: nothing, onExample: nothing, onExplain: nothing, onRetry: nothing };
  expect(renderToStaticMarkup(<Home {...base} save="goed" />)).toContain('Nieuw');
  expect(renderToStaticMarkup(<Home {...base} save="mislukt" />)).toContain('Bewaren lukt nu niet');
  expect(renderToStaticMarkup(<Home {...base} save="goed" notes={{ newer: 0, unreadable: 1 }} />)).toContain('Er is niets gewist');
});

test('she can choose what to practise once she has started, and sees where she is', () => {
  const at = (level: string): AppRecord[] => [{ id: 'k', schema: 1, deviceId: 'd', at: T, type: 'setting', key: LEVEL_SETTING, value: level }];
  const home = (p: Progress, draft: Draft | null) => renderToStaticMarkup(<Home progress={p} draft={draft} done={0} share="uit" save="goed" notes={{ newer: 0, unreadable: 0 }} now={new Date(T)} onStart={nothing} onLevel={nothing} onExample={nothing} onExplain={nothing} onRetry={nothing} />);
  const draft = newDraft(makeQuestion({ seed: 1, level: 1 }), 's', 'id', T);
  expect(home(progress([]), null)).not.toContain('Makkelijker of moeilijker');
  expect(home(progress(at('3')), null)).toContain('Makkelijker of moeilijker'); expect(home(progress(at('3')), draft)).toContain('Makkelijker of moeilijker');
  for (const now of [1, 2, 3, 4] as Level[]) {
    const html = renderToStaticMarkup(<Levels now={now} onPick={nothing} onBack={nothing} />), options = html.split('<button').slice(2);
    expect(options).toHaveLength(4); expect(options.map(o => o.includes('Hier ben je nu'))).toEqual([1, 2, 3, 4].map(l => l === now)); expect(html).not.toContain('nog bezig');
  }
  expect(text(renderToStaticMarkup(<Levels now={3} open={1} onPick={nothing} onBack={nothing} />))).toContain('Je bent nog bezig met ‘Voorbeeld bekijken’');
});

test('linking with a QR code: she is asked first, and the code itself is never on the page', () => {
  const code = (key: string) => `rekenen4.github_pat_${'a'.repeat(30)}.${key.repeat(43)}`, own = code('b'), other = code('c');
  const page = (o: { offer?: string | null; empty?: boolean; state?: ShareState }) => text(renderToStaticMarkup(<Share offer={o.offer} empty={o.empty} state={o.state ?? 'uit'} code={() => own} onConnect={async () => null} onSync={nothing} onStop={async () => {}} onBack={nothing} />));
  const ask = page({ offer: other, empty: false }); expect(ask).toContain('Dit apparaat koppelen?'); expect(ask).toContain('blijft bewaard'); expect(ask).not.toContain('github_pat'); expect(ask).not.toContain('nog niet geoefend');
  expect(page({ offer: other, empty: true })).toContain('Hier heb je nog niet geoefend');
  expect(page({ offer: own, state: 'goed' })).toContain('Delen staat aan');      // the code of this device itself
  expect(page({ offer: own, state: 'toegang' })).toContain('koppelen?'); expect(page({ offer: other, state: 'goed' })).toContain('koppelen?');
  expect(page({})).toContain('richt hem op de QR-code'); expect(page({ state: 'goed' })).toContain('Laat de QR-code zien'); expect(page({ state: 'toegang' })).not.toContain('Laat de QR-code zien');
  const cut = page({ offer: other.slice(0, -4) }); expect(cut).toContain('niet compleet'); expect(cut).toContain('Sluiten'); expect(cut).not.toContain('Koppelen');
});

test('sharing: each state says what is true, and only a refused access is a warning', () => {
  const p = progress([]), base = { progress: p, draft: null, done: 0, notes: { newer: 0, unreadable: 0 }, now: new Date(T), onStart: nothing, onLevel: nothing, onExample: nothing, onExplain: nothing, onRetry: nothing, save: 'goed' as const };
  const page = (state: ShareState) => renderToStaticMarkup(<Share state={state} code={() => 'geheim'} onConnect={async () => null} onSync={nothing} onStop={async () => {}} onBack={nothing} />);
  for (const state of ['uit', 'bezig', 'goed', 'offline', 'storing', 'toegang', 'sleutel'] as ShareState[]) {
    const home = renderToStaticMarkup(<Home {...base} share={state} onShare={nothing} />), refused = state === 'toegang' || state === 'sleutel';
    expect(home.includes('sync warn'), state).toBe(refused); expect(home.includes('gedeeld'), state).toBe(state === 'goed');
    const share = page(state); expect(share, state).not.toMatch(/undefined|geheim/); expect(share.includes('Stop met delen'), state).toBe(state !== 'uit'); expect(share.includes('<form'), state).toBe(refused || state === 'uit');
    const end = renderToStaticMarkup(<End fact="" count={5} save="goed" share={state} onHome={nothing} onMore={nothing} onRetry={nothing} />); expect(end.includes('gedeeld met je andere apparaten'), state).toBe(state === 'goed');
  }
  expect(renderToStaticMarkup(<Home {...base} share="uit" />)).not.toContain('Delen');      // the single HTML file cannot share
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
