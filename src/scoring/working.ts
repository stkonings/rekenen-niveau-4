import { Q, nl, fromFraction } from '../core/q';
import { readCell } from '../core/number';
import { answerOf, count, numbers, show, type TableQuestion } from '../content/tables';
import { parseWorking, toks, type Node, type Seg, type Tok } from './parse';
import { centTip, MIDDLE_DECIMALS, roundingText, withComma, type Check, type Kind } from './table';

/** Level 4: a whole calculation typed in an empty box, one step per line. Any correct route counts, not only the one through 1.
 *  A mistake is named only if the calculation matches it. What the app does not recognise is never called wrong. */

type Calc = Extract<Seg, { kind: 'calc' }>;
/** A number that may be used in a later line. `exact` is what it stands for when she typed it rounded. */
interface Known { typed: Q; exact: Q; from: string; loose?: Tok; rough?: boolean }   // from: which of a, b and c were used to get it; loose: a number in it has no origin; rough: worked out with a number of hers that has too few decimals
interface Step extends Known { calc: Calc; own: Q; ok: boolean }                  // own: the sum with the numbers as she wrote them; ok: the result fits the sum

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
function trace(calcs: Calc[], given: Known[], m: Q, x: Q): Step[] | null {
  const known = [...given], steps: Step[] = [];
  for (const calc of calcs) {
    const all = toks(calc.expr), options = all.map(t => { const hits = known.filter(k => same(k.typed, t.v) || fits(t, k.exact)), sure = hits.filter(k => !k.loose); return sure.length ? sure : hits; });
    const full = (from: (Known | undefined)[]) => value(calc.expr, t => from[all.indexOf(t)]?.exact ?? (shortened(t, m) ? m : t.v));      // in '20 : 7 x 15 = 2,8571 x 15 = 42,86' the middle step is not a result of its own
    let typed: Q, exact: Q, from: (Known | undefined)[] = options.map(o => o[0]);
    try {
      typed = value(calc.expr, t => t.v); exact = full(from);
      // The same number can be c and a result of hers. The meaning that leads to the answer then counts.
      const other = options.flatMap((o, i) => o.slice(1).map(k => from.map((f, at) => (at === i ? k : f)))).find(f => f.some(k => k?.from.includes('b')) && same(full(f), x));
      if (other) { from = other; exact = x; }
    } catch { return null; }                                                       // divided by zero
    // A whole number to divide or multiply by needs no origin: 7,20 : 3 = 2,40 and 2,40 x 5 = 12.
    const loose = all.find((t, i) => (from[i] ? from[i]!.loose : !(t.factor && t.v.isInt())));
    const rough = all.some((t, i) => from[i] && (from[i]!.rough || (!same(t.v, from[i]!.exact) && t.dec < MIDDLE_DECIMALS)));
    const step: Step = { calc, typed: calc.stated.v, own: typed, exact, from: ['a', 'b', 'c'].filter(x => from.some(k => k?.from.includes(x))).join(''), ok: fits(calc.stated, typed) || fits(calc.stated, exact), ...(loose ? { loose } : {}), ...(rough ? { rough } : {}) };
    steps.push(step); known.push(step);
  }
  return steps;
}

/** The number behind "Antwoord", if there is one. A sum on that line is read as a calculation instead.
 *  In "10 broodjes kosten 7,50 euro" there are two numbers: the right one counts, otherwise the one that is not from the question. */
function typedAnswer(raw: string, right: Q, asked: Q): { raw: string; line: number } | null {
  const lines = raw.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const rest = /^\s*(?:dus\s+)?(?:het\s+|mijn\s+)?(?:eind)?antwoord\s*(?:is\b)?\s*[:=]?(.*)$/i.exec(lines[i])?.[1];
    if (rest === undefined || /\d[^\d]*(?:[-+*×/:÷]|\bx\b)[^\d]*\d|\bcent/i.test(rest)) continue;
    const all = (rest.match(/\d[\d.,]*/g) ?? []).map(n => n.replace(/[.,]+$/, '')), is = (n: string, y: Q) => { const r = readCell(n); return r.kind === 'ok' && same(r.value, y); };
    const others = all.filter(n => !is(n, asked)), number = all.find(n => is(n, right)) ?? others[others.length - 1] ?? all[0];
    if (number) return { raw: number, line: i + 1 };
  }
  return null;
}

export function checkWorking(question: TableQuestion, raw: string, field = 'werk'): Check {
  const v = numbers(question), { a, b, c, m, x } = v, right = answerOf(question, x), spare = question.spare && fromFraction(question.spare.value);
  const example = '25,50 : 3 = 8,50', several = raw.trim().includes('\n');
  const fault = (code: string, kind: Kind, text: string, line?: number): Check => ({ faults: [{ field, code, kind, text: several && line ? `Regel ${line}: ${text[0].toLowerCase()}${text.slice(1)}` : text }] });
  if (!raw.trim()) return fault('leeg', 'vorm', `Typ hier je berekening. Zet elke stap op een eigen regel, zoals ${example}.`);

  const p = parseWorking(raw), note = (code: string) => p.notes.find(n => n.code === code), end = typedAnswer(raw, right, c), last = end && readCell(end.raw);
  const point = note('punt')?.line ?? (last?.kind === 'punt' ? end!.line : undefined), comma = withComma(raw);
  if (point || (comma !== raw && !checkWorking(question, comma, field).faults.length)) return fault('punt', 'komma', 'Er staat een punt in een getal. Op het examen telt dat als fout. Typ een komma.', point);

  const calcs = p.segs.filter((s): s is Calc => s.kind === 'calc'), unfinished = note('geen-uitkomst');
  const noResult = () => fault('geen-uitkomst', 'vorm', 'Schrijf ook de uitkomst op, achter het =-teken.', unfinished!.line);
  const unknown = () => fault('niet-herkend', 'onbekend', 'De app herkent deze berekening niet. Dat betekent niet dat je berekening fout is. Staat elke stap op een eigen regel, met een som en een uitkomst? Kies dan nog een keer Controleer.');
  if (!calcs.length) {
    if (unfinished) return noResult();
    return note('niet-gelezen') ? unknown() : fault('geen-som', 'vorm', `Schrijf ook je sommen op, zoals ${example}. Op het examen krijg je ook punten voor je stappen.`);
  }
  const steps = trace(calcs, [{ typed: a, exact: a, from: 'a' }, { typed: b, exact: b, from: 'b' }, { typed: c, exact: c, from: 'c' }], m, x);
  if (!steps) return unknown();

  const reached = steps.filter(s => same(s.exact, x) && s.from.includes('b') && !s.loose), wrong = steps.find((s, i) => !s.ok && !steps.slice(i + 1).some(t => t.ok && same(t.exact, s.exact)));      // a later line may correct it
  const slip = (s: Step) => {
    const early = [0, 1, 2, 3].some(d => [s.exact.round(d), s.exact.cut(d)].some(y => same(y, s.typed)));
    if (!early) return fault('rekenfout', 'slip', 'De uitkomst van deze som klopt niet. Tik de som nog eens in op je rekenmachine.', s.calc.line);
    return same(s.exact, x) ? fault('antwoord-afronden', 'komma', roundingText(question, s.typed, x), s.calc.line)
      : fault('te-vroeg-afgerond', 'komma', 'Deze uitkomst is te vroeg afgerond. Neem alle cijfers van je rekenmachine over. Is het een lang getal? Dan zijn vier cijfers achter de komma genoeg.', s.calc.line);
  };

  if (unfinished && (!reached.length || wrong)) return noResult();
  if (note('niet-gelezen') && (!reached.length || wrong)) return unknown();         // the line that cannot be read may hold what seems to be missing
  if (reached.length) {                                                            // the route is right; only slips are left
    if (wrong) return slip(wrong);
    // Worked out with the numbers as she wrote them. That is right with enough decimals, and also if the rounded answer comes out the same.
    const follows = reached.filter(s => fits(s.calc.stated, s.own) && (!s.rough || same(s.own.round(2), right))), followed = (y: Q) => follows.some(s => same(s.own.round(2), y));
    if (!follows.length && !reached.some(s => fits(s.calc.stated, x))) return fault('te-vroeg-afgerond', 'komma', 'Door het afronden van een tussenstap klopt je antwoord niet precies. Neem bij een lang getal minstens vier cijfers achter de komma.', reached[0].calc.line);
    const final = steps[steps.length - 1], done = reached[reached.length - 1].calc, said = done.stated;
    // Without the word "Antwoord" a last line such as "10 broodjes kosten 7,50" is her answer too.
    const pair = p.segs.filter((s): s is Extract<Seg, { kind: 'pair' }> => s.kind === 'pair' && s.line >= done.line && same(s.left.v, c) && ![a, b, c, m, spare].some(y => y && same(y, s.right.v))).pop();
    const answer = last?.kind === 'ok' ? { v: last.value, dec: last.dec, text: end!.raw, line: end!.line } : pair && { v: pair.right.v, dec: pair.right.dec, text: nl(pair.right.v, pair.right.dec), line: pair.line };
    if (answer && !same(answer.v, right) && !followed(answer.v)) {
      const near = (question.endless && shortened(answer as unknown as Tok, x)) || follows.some(s => fits(answer as unknown as Tok, s.own));
      return fault('antwoord-anders', near ? 'komma' : 'slip', near ? question.endless ? roundingText(question, answer.v, x) : 'Rond je antwoord nog af.' : `Je antwoord is ${answer.text}, maar uit je berekening komt een ander getal.`, answer.line);
    }
    if (!answer && !reached.includes(final) && ![a, b, c, m, x].some(y => same(y, final.exact))) return fault('welk-antwoord', 'vorm', 'Welke uitkomst is het antwoord op de vraag? Typ het op de laatste regel, achter ‘Antwoord:’.');
    if (!answer && question.endless && said.dec === 2 && !said.cut && !same(said.v, right) && !followed(said.v)) return fault('antwoord-afronden', 'komma', roundingText(question, said.v, x), done.line);
    const tip = steps.some(s => !s.ok) ? 'Je hebt een som verbeterd. Haal de oude regel weg, dan is je berekening duidelijk.' : note('breiwerk') ? 'Je stappen kloppen. Zet elke stap op een eigen regel, dan klopt ook het =-teken.'
      : question.endless && !raw.includes(nl(right, 2)) && !reached.some(s => same(s.calc.stated.v, right)) ? (answer ? !same(answer.v, right) : said.dec === 2 && !said.cut) ? centTip(question, x) : 'Je berekening klopt. Rond het antwoord aan het einde nog af op hele centen.'
      : !question.endless && !answer && !reached.some(s => same(s.calc.stated.v, right)) ? 'Je berekening klopt. Rond het antwoord aan het einde nog af.' : '';
    return { faults: [], ...(tip ? { tip } : {}) };
  }

  const more = c.cmp(a) > 0, B = show(b, question.money), has = (n: Node, ops: string): boolean => n.k === 'b' && (ops.includes(n.op) || has(n.a, ops) || has(n.b, ops));
  for (const s of steps) {
    // Different mistakes can give the same number, so the numbers she used must fit as well.
    // The extra part, c - a, may be worked out in her head, so for that only the amount has to be there.
    const is = (y: Q, from?: string) => same(s.exact, y) && (from ? s.from === from : s.from.includes('b')), all = toks(s.calc.expr), at = s.calc.line;
    // If another line does end at the right answer, a sum that does not work out is only a slip. So is multiplying first and dividing afterwards.
    const ends = steps.some(t => t !== s && fits(t.calc.stated, x)), only = !ends && !has(s.calc.expr, ':');
    if (ends && !s.ok) continue;
    if (has(s.calc.expr, '+-') && is(b.add(c.sub(a)))) return fault('opgeteld', 'aanpak', `Je hebt ${more ? 'opgeteld' : 'afgetrokken'}. In deze tabel gebruik je delen en keer. Ga eerst terug naar 1.`, at);
    if (is(a.div(b), 'ab') || is(a.div(b).mul(c), 'abc')) return fault('omgedraaid', 'aanpak', 'Je hebt de getallen bij het delen omgedraaid. Welk getal moet 1 worden? Daar deel je door.', at);
    if (is(b.div(c), 'bc') || is(b.div(c).mul(a), 'abc')) return fault('verkeerd-paar', 'aanpak', `Je deelt door ${nl(c)}, maar ${B} hoort bij ${nl(a)}. Kijk naar de linkerkolom van je tabel.`, at);
    if (only && is(a.mul(b), 'ab')) return fault('keer-in-plaats-van-delen', 'aanpak', `Je hebt ${B} x ${nl(a)} gedaan. Om terug te gaan naar 1 moet je delen.`, at);
    if (only && is(b.mul(c), 'bc')) return fault('verkeerde-kolom', 'aanpak', `Je hebt ${B} x ${nl(c)} gedaan, maar ${B} hoort bij ${count(question, a)}. Begin bij de kolom van 1.`, at);
    if (is(m.mul(c.sub(a))) && more) return fault('alleen-erbij', 'aanpak', 'Je hebt berekend wat erbij komt. De vraag gaat over het totaal.', at);
    if (spare && all.some(t => same(t.v, spare)) && ![a, b, c, m].some(y => same(y, spare))) return fault('overbodig-getal', 'aanpak', `${nl(spare)} hoort bij ‘${question.spare!.label}’. Dat getal heb je voor deze vraag niet nodig.`, at);
  }
  if (wrong) return slip(wrong);
  const final = steps[steps.length - 1], loose = steps.find(s => s.loose)?.loose;
  if (same(final.exact, m) && final.from.includes('b') && !final.loose) return fault('stap-mist', 'slip', `Je weet nu wat bij 1 ${question.one} hoort. Schrijf ook de stap naar ${count(question, c)} op.`);
  if (loose && steps.some(s => same(s.exact, x) || fits(s.calc.stated, x))) return fault('stap-mist', 'slip', `Schrijf ook op hoe je aan ${nl(loose.v, loose.dec)} komt.`);
  return unknown();
}
