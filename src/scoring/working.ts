import { Q, nl, fromFraction } from '../core/q';
import { readCell } from '../core/number';
import { answerOf, count, numbers, show, type TableQuestion } from '../content/tables';
import { parseWorking, toks, type Node, type Seg, type Tok } from './parse';
import type { Check, Kind } from './table';

/** Level 4: a whole calculation typed in an empty box, one step per line. Any correct route counts, not only the one through 1.
 *  A mistake is named only if the calculation matches it. What the app does not recognise is never called wrong. */

type Calc = Extract<Seg, { kind: 'calc' }>;
/** A number that may be used in a later line. `exact` is what it stands for when she typed it rounded. */
interface Known { typed: Q; exact: Q; from: string; loose?: Tok }                 // from: which of a, b and c were used to get it; loose: a number in it has no origin
interface Step extends Known { calc: Calc; ok: boolean }                          // ok: the result fits the sum

const same = (x: Q, y: Q) => x.eq(y);
/** The same number written with fewer decimals, rounded or cut off. At least two decimals, or too much is lost. */
const shortened = (t: Tok, x: Q) => t.dec >= 2 && !x.fits(t.dec) && (same(x.round(t.dec), t.v) || same(x.cut(t.dec), t.v));
const fits = (t: Tok, x: Q) => same(t.v, x) || shortened(t, x);

function value(n: Node, of: (t: Tok) => Q): Q {
  if (n.k === 'n') return of(n.tok);
  const a = value(n.a, of), b = value(n.b, of);
  return n.op === '+' ? a.add(b) : n.op === '-' ? a.sub(b) : n.op === 'x' ? a.mul(b) : a.div(b);
}

/** Reads each sum with the full value of her earlier results, so that a rounded number on paper is not a mistake. */
function trace(calcs: Calc[], given: Known[]): Step[] | null {
  const known = [...given], steps: Step[] = [];
  for (const calc of calcs) {
    const origin = (t: Tok): Known | undefined => {
      const hits = known.filter(k => same(k.typed, t.v) || fits(t, k.exact));
      return hits.find(k => !k.loose) ?? hits[0];
    };
    let typed: Q, exact: Q;
    try { typed = value(calc.expr, t => t.v); exact = value(calc.expr, t => origin(t)?.exact ?? t.v); } catch { return null; }   // divided by zero
    const all = toks(calc.expr), from = all.map(origin);
    // A whole number to divide or multiply by needs no origin: 7,20 : 3 = 2,40 and 2,40 x 5 = 12.
    const loose = all.find((t, i) => (from[i] ? from[i]!.loose : !(t.factor && t.v.isInt())));
    const step: Step = { calc, typed: calc.stated.v, exact, from: ['a', 'b', 'c'].filter(x => from.some(k => k?.from.includes(x))).join(''), ok: fits(calc.stated, typed) || fits(calc.stated, exact), ...(loose ? { loose } : {}) };
    steps.push(step); known.push(step);
  }
  return steps;
}

/** The number behind "Antwoord", if there is one. A sum on that line is read as a calculation instead. */
function typedAnswer(raw: string): { raw: string; line: number } | null {
  const lines = raw.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const rest = /^\s*antwoord\s*[:=]?(.*)$/i.exec(lines[i])?.[1], number = rest !== undefined && !/\d[^\d]*[-+x*×/:=÷][^\d]*\d/i.test(rest) && /\d[\d.,]*/.exec(rest)?.[0].replace(/[.,]+$/, '');
    if (number) return { raw: number, line: i + 1 };
  }
  return null;
}

export function checkWorking(question: TableQuestion, raw: string, field = 'werk'): Check {
  const v = numbers(question), { a, b, c, m, x } = v, right = answerOf(question, x), spare = question.spare && fromFraction(question.spare.value);
  const example = '25,50 : 3 = 8,50', several = raw.trim().includes('\n');
  const fault = (code: string, kind: Kind, text: string, line?: number): Check => ({ faults: [{ field, code, kind, text: several && line ? `Regel ${line}: ${text[0].toLowerCase()}${text.slice(1)}` : text }] });
  if (!raw.trim()) return fault('leeg', 'vorm', `Typ hier je berekening. Zet elke stap op een eigen regel, zoals ${example}.`);

  const p = parseWorking(raw), note = (code: string) => p.notes.find(n => n.code === code), end = typedAnswer(raw), last = end && readCell(end.raw);
  const point = note('punt')?.line ?? (last?.kind === 'punt' ? end!.line : undefined);
  if (point) return fault('punt', 'komma', 'Er staat een punt in een getal. Op het examen telt dat als fout. Typ een komma.', point);

  const calcs = p.segs.filter((s): s is Calc => s.kind === 'calc'), unfinished = note('geen-uitkomst');
  const noResult = () => fault('geen-uitkomst', 'vorm', 'Schrijf ook de uitkomst op, achter het =-teken.', unfinished!.line);
  const unknown = () => fault('niet-herkend', 'onbekend', 'De app herkent deze berekening niet. Dat betekent niet dat hij fout is. Staat elke stap op een eigen regel, met een som en een uitkomst? Kies dan nog een keer Controleer.');
  if (!calcs.length) {
    if (unfinished) return noResult();
    return note('niet-gelezen') ? unknown() : fault('geen-som', 'vorm', `Schrijf ook je sommen op, zoals ${example}. Op het examen leveren je tussenstappen punten op.`);
  }
  const steps = trace(calcs, [{ typed: a, exact: a, from: 'a' }, { typed: b, exact: b, from: 'b' }, { typed: c, exact: c, from: 'c' }]);
  if (!steps) return unknown();

  const reached = steps.filter(s => same(s.exact, x) && s.from.includes('b') && !s.loose), wrong = steps.find(s => !s.ok);
  const slip = (s: Step) => {
    const early = [0, 1, 2, 3].some(d => [s.exact.round(d), s.exact.cut(d)].some(y => same(y, s.typed)));
    if (!early) return fault('rekenfout', 'slip', 'De uitkomst van deze som klopt niet. Tik hem nog eens in op je rekenmachine.', s.calc.line);
    return same(s.exact, x) ? fault('antwoord-afronden', 'slip', 'Bijna goed. Kijk nog eens naar het afronden. Hoeveel cijfers achter de komma vraagt de opgave?', s.calc.line)
      : fault('te-vroeg-afgerond', 'slip', 'Deze uitkomst is te vroeg afgerond. Neem alle cijfers van je rekenmachine over, of vier cijfers en puntjes.', s.calc.line);
  };

  if (reached.length) {                                                            // the route is right; only slips are left
    if (wrong) return slip(wrong);
    if (!reached.some(s => fits(s.calc.stated, x))) return fault('te-vroeg-afgerond', 'slip', 'Door het afronden van een tussenstap wijkt je antwoord iets af. Reken door met het lange getal in je rekenmachine.', reached[0].calc.line);
    if (last?.kind === 'ok' && !same(last.value, right)) {
      return fault('antwoord-anders', 'slip', question.endless && shortened({ v: last.value, dec: last.dec } as Tok, x) ? 'Rond je antwoord af op hele centen.' : `Achter ‘Antwoord’ staat ${end!.raw}. Uit je berekening komt een ander getal.`, end!.line);
    }
    return { faults: [], ...(note('breiwerk') ? { tip: 'Je stappen kloppen. Begin voor elke stap een nieuwe regel, dan klopt ook het =-teken.' } : {}) };
  }

  const more = c.cmp(a) > 0, B = show(b, question.money), adds = (n: Node): boolean => n.k === 'b' && (n.op === '+' || n.op === '-' || adds(n.a) || adds(n.b));
  for (const s of steps) {
    // Different mistakes can give the same number, so the numbers she used must fit as well.
    // The extra part, c - a, may be worked out in her head, so for that only the amount has to be there.
    const is = (y: Q, from?: string) => same(s.exact, y) && (from ? s.from === from : s.from.includes('b')), all = toks(s.calc.expr), at = s.calc.line;
    if (adds(s.calc.expr) && is(b.add(c.sub(a)))) return fault('opgeteld', 'aanpak', `Je hebt ${more ? 'opgeteld' : 'afgetrokken'}. Bij een verhouding gebruik je delen en keer. Ga eerst terug naar 1.`, at);
    if (is(a.div(b), 'ab') || is(a.div(b).mul(c), 'abc')) return fault('omgedraaid', 'aanpak', 'Je hebt de getallen bij het delen omgedraaid. Welk getal moet 1 worden? Daar deel je door.', at);
    if (is(b.div(c), 'bc') || is(b.div(c).mul(a), 'abc')) return fault('verkeerd-paar', 'aanpak', `Je deelt door ${nl(c)}, maar ${B} hoort bij ${nl(a)}. Kijk naar de linker kolom van je tabel.`, at);
    if (is(a.mul(b), 'ab')) return fault('keer-in-plaats-van-delen', 'aanpak', `Je hebt ${B} x ${nl(a)} gedaan. Om terug te gaan naar 1 moet je delen.`, at);
    if (is(b.mul(c), 'bc')) return fault('verkeerde-kolom', 'aanpak', `Je hebt ${B} x ${nl(c)} gedaan. Vanuit welke kolom doe je keer? Begin bij de kolom van 1.`, at);
    if (is(m.mul(c.sub(a))) && more) return fault('alleen-erbij', 'aanpak', 'Je hebt berekend wat erbij komt. De vraag gaat over het totaal.', at);
    if (spare && all.some(t => same(t.v, spare)) && ![a, b, c, m].some(y => same(y, spare))) return fault('overbodig-getal', 'aanpak', `${nl(spare)} hoort bij ‘${question.spare!.label}’. Dat getal heb je voor deze vraag niet nodig.`, at);
  }
  if (wrong) return slip(wrong);
  if (unfinished) return noResult();
  const final = steps[steps.length - 1], loose = steps.find(s => s.loose)?.loose;
  if (same(final.exact, m) && final.from.includes('b') && !final.loose) return fault('stap-mist', 'slip', `Je weet nu wat bij 1 ${question.one} hoort. Schrijf ook de stap naar ${count(question, c)} op.`);
  if (loose && steps.some(s => same(s.exact, x) || fits(s.calc.stated, x))) return fault('stap-mist', 'slip', `Schrijf ook op hoe je aan ${nl(loose.v, loose.dec)} komt.`);
  return unknown();
}
