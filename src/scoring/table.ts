import { Q, q, nl, fromFraction } from '../core/q';
import { readCell, readOperation, type Read, type Sign } from '../core/number';
import { amount, answerOf, count, numbers, show, showMiddle, type TableQuestion } from '../content/tables';
import { parseWorking, readings, type Seg, type Tok } from './parse';

/** vorm: empty or unfinished, does not count as a try. komma: a decimal point, or rounded too much or not at all: a slip that does not use up a try.
 *  slip: right approach with a slip. aanpak: wrong approach. onbekend: the app cannot judge it, so it is never called wrong. */
export type Kind = 'vorm' | 'komma' | 'slip' | 'aanpak' | 'onbekend';
export interface Fault { field: string; code: string; kind: Kind; text: string }
export interface Check { faults: Fault[]; tip?: string }

const same = (x: Q, y: Q) => x.eq(y);
const oneOf = (x: Q, list: Q[]) => list.some(y => y.eq(x));
const roundings = (x: Q, decimals: number[]) => decimals.flatMap(d => [x.round(d), x.cut(d)]).filter(y => !y.eq(x) && y.n !== 0n);
const shifted = (x: Q, right: Q) => oneOf(x, [10, 100, 1000].flatMap(k => [right.mul(q(k)), right.div(q(k))]));

/** The route is right; only the rounding of the answer is not. */
export const roundingText = (question: TableQuestion, value: Q, x: Q): string => !question.endless ? 'Bijna goed. Rond hier niet af. Neem alle cijfers van je rekenmachine over.'
  : same(value, x.cut(2)) ? 'Bijna goed. Kijk bij het afronden naar het derde cijfer achter de komma. Is dat 5 of hoger? Dan gaat het tweede cijfer 1 omhoog.'
  : 'Bijna goed. Rond je antwoord af op hele centen. Dat zijn twee cijfers achter de komma.';
/** The least number of decimals for a middle step that does not end. Each step says so, and therefore every answer that follows from it is right, also if it is a cent off. */
export const MIDDLE_DECIMALS = 4;
export const centTip = (question: TableQuestion, x: Q) => `Goed gerekend. Met alle cijfers in je rekenmachine kom je op ${show(answerOf(question, x), question.money)}.`;
/** 1.333 typed for 1,333 looks like a thousand. The same text with a comma shows whether that was meant. */
export const withComma = (raw: string) => raw.replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1,');

/** Problems with the way a number is written, before its value is judged. */
function form(field: string, raw: string, r: Read, right: Q): Fault | null {
  if (r.kind === 'leeg') return { field, code: 'leeg', kind: 'vorm', text: 'Dit vak is nog leeg.' };
  if (r.kind === 'fout') return { field, code: 'niet-af', kind: 'vorm', text: 'Dit getal is niet af. Gebruik alleen cijfers en een komma.' };
  if (r.kind === 'punt') {
    const good = same(r.value, right) || oneOf(r.value, roundings(right, [2, 3, 4]));
    return { field, code: 'punt', kind: 'komma', text: `${good ? 'De cijfers kloppen. ' : ''}Je typte ${raw.trim()} met een punt. Op het examen telt dat als fout. Typ een komma: ${r.fixed}.` };
  }
  if (r.grouped && oneOf(r.value.div(q(1000)), [right, ...roundings(right, [3])])) return { field, code: 'punt', kind: 'komma', text: 'Een punt gebruik je alleen bij duizendtallen. Typ hier een komma.' };
  return null;
}

/** Is this the middle step? Complete when it ends within four decimals; otherwise at least two decimals, rounded or cut off. */
const isMiddle = (value: Q, decimals: number, m: Q) => same(value, m) || (!m.fits(4) && decimals >= 2 && oneOf(value, [m.round(decimals), m.cut(decimals)]));

export function checkMiddle(question: TableQuestion, raw: string, field = 'm'): Check {
  const { a, b, m } = numbers(question), r = readCell(raw), f = form(field, raw, r, m);
  if (f) return { faults: [f] };
  const { value, dec } = r as Extract<Read, { kind: 'ok' }>;
  const A = nl(a), B = show(b, question.money);
  if (isMiddle(value, dec, m)) {
    return { faults: [], ...(!m.fits(4) && dec < MIDDLE_DECIMALS ? { tip: `Uit ${B} : ${A} komt een lang getal. Neem dan minstens vier cijfers achter de komma over. Zo staat het nu in de tabel.` } : {}) };
  }
  const fault = (code: string, kind: Kind, text: string): Check => ({ faults: [{ field, code, kind, text }] });
  if (same(value, b)) return fault('een-rij-gedeeld', 'aanpak', 'Boven heb je gedeeld, onder nog niet. Wat je boven doet, doe je onder ook.');
  const reverse = a.div(b);
  if (same(value, reverse) || (dec > 0 && oneOf(value, roundings(reverse, [dec])))) return fault('omgedraaid', 'aanpak', `Je hebt ${A} : ${B} gedaan. Het is andersom. Welk getal moet 1 worden? Daar deel je door.`);
  if (same(value, a.mul(b))) return fault('keer-in-plaats-van-delen', 'aanpak', `Je hebt ${B} x ${A} gedaan. Op de pijl hoort : ${A}, dus hier moet je delen.`);
  if (shifted(value, m)) return fault('komma-verschoven', 'slip', 'De cijfers kloppen. Kijk nog eens goed naar de komma en de nullen.');
  if (oneOf(value, roundings(m, [0, 1, 2, 3]))) return fault('te-vroeg-afgerond', 'komma', `Rond hier nog niet af, anders klopt je antwoord straks niet precies. Neem ${m.fits(4) ? 'alle cijfers' : 'minstens vier cijfers achter de komma'} over van ${B} : ${A}.`);
  return fault('rekenfout', 'slip', `${B} : ${A} is niet ${raw.trim()}. Tik de som nog eens in op je rekenmachine.`);
}

/** `middle` is her own middle step, if she typed one. */
export function checkAnswer(question: TableQuestion, raw: string, middle = '', field = 'x'): Check {
  const v = numbers(question), { a, b, c, m } = v, right = answerOf(question, v.x), r = readCell(raw), f = form(field, raw, r, right);
  if (f) return { faults: [f] };
  const { value, dec } = r as Extract<Read, { kind: 'ok' }>;
  if (same(value, right)) return { faults: [] };
  const fault = (code: string, kind: Kind, text: string): Check => ({ faults: [{ field, code, kind, text }] });
  const C = nl(c), M = showMiddle(m, question.money), B = show(b, question.money), more = c.cmp(a) > 0;
  const own = readCell(middle), steps = [...roundings(m, [0, 1, 2, 3, 4]), ...(own.kind === 'ok' && !same(own.value, m) ? [own.value] : [])];
  if (same(value, m) || (question.endless && isMiddle(value, dec, m))) return fault('gestopt-bij-1', 'aanpak', `Dit hoort bij 1 ${question.one}. De vraag gaat over ${count(question, c)}.`);
  if (same(value, b.mul(c))) return fault('verkeerde-kolom', 'aanpak', `Je hebt ${B} x ${C} gedaan, maar ${B} hoort bij ${count(question, a)}. Begin bij de kolom van 1.`);
  if (more && same(value, b.add(c.sub(a)))) return fault('opgeteld', 'aanpak', 'Je hebt opgeteld. In deze tabel gebruik je delen en keer. Ga eerst terug naar 1.');
  if (!more && same(value, b.sub(a.sub(c)))) return fault('opgeteld', 'aanpak', 'Je hebt afgetrokken. In deze tabel gebruik je delen en keer. Ga eerst terug naar 1.');
  if (more && oneOf(value, [m.mul(c.sub(a)), m.mul(c.sub(a)).round(2)])) return fault('alleen-erbij', 'aanpak', 'Je hebt berekend wat erbij komt. De vraag gaat over het totaal.');
  if (same(value, b)) return fault('niet-veranderd', 'aanpak', `${B} hoort bij ${count(question, a)}. De vraag gaat over ${count(question, c)}.`);
  const reverse = a.div(b).mul(c);
  if (same(value, reverse) || (dec > 0 && oneOf(value, roundings(reverse, [dec])))) return fault('omgedraaid', 'aanpak', 'Je hebt de getallen bij het delen omgedraaid. Welk getal moet 1 worden? Daar deel je door.');
  const cents = value.round(2), follows = question.endless && oneOf(cents, roundings(m, [4, 5, 6, 7, 8]).map(s => s.mul(c).round(2)));
  if (follows && same(value, cents)) return { faults: [], tip: centTip(question, v.x) };
  if (question.endless && dec > 2 && (follows || same(cents, right))) return fault('antwoord-afronden', 'komma', roundingText(question, value, v.x));
  // 64,30 can come from 6,43 x 10 or from rounding 64,2857 to one decimal. Her own middle step decides, and otherwise the number of decimals typed.
  const early = steps.some(s => oneOf(value, [s.mul(c), s.mul(c).round(2), s.mul(c).cut(2)]));
  const ownEarly = own.kind === 'ok' && !same(own.value, m) && oneOf(value, [own.value.mul(c), own.value.mul(c).round(2)]);
  if (question.endless && !ownEarly && oneOf(value, roundings(v.x, early ? [dec] : [0, 1, 2, 3, 4]))) return fault('antwoord-afronden', 'komma', roundingText(question, value, v.x));
  if (early) return fault('te-vroeg-afgerond', 'komma', `Je aanpak klopt, maar je rekende met een afgerond getal. Reken met ${m.fits(4) ? 'alle cijfers' : 'minstens vier cijfers achter de komma'}: ${M} x ${C}.`);
  if (shifted(value, right)) return fault('komma-verschoven', 'slip', 'De cijfers kloppen. Kijk nog eens goed naar de komma en de nullen.');
  return fault('rekenfout', 'slip', `${M} x ${C} is niet ${raw.trim()}. Tik de som nog eens in op je rekenmachine.`);
}

/** The two arrows of one step. `to` says which step: back to 1, or on to the number asked. */
export function checkArrows(question: TableQuestion, to: '1' | 'c', top: string, low: string, fields: [string, string]): Check {
  const { a, c } = numbers(question), back = to === '1';
  const sign: Sign = back ? ':' : 'x', number = back ? a : c, N = nl(number), from = back ? N : '1', goal = back ? '1' : N;
  const good = (raw: string) => { const o = readOperation(raw); return o.sign === sign && o.number.kind === 'ok' && same(o.number.value, number); };
  const topGood = good(top);
  const judge = (raw: string, field: string, isLow: boolean): Fault | null => {
    if (good(raw)) return null;
    const o = readOperation(raw), fault = (code: string, kind: Kind, text: string): Fault => ({ field, code, kind, text });
    if (!o.sign && o.number.kind === 'leeg') return fault('leeg', 'vorm', isLow && topGood ? `Boven doe je ${sign} ${N}. Zet onder dezelfde stap.` : `Zet op de pijl wat je doet om van ${from} naar ${goal} te gaan.`);
    if (!o.sign) return fault('teken-vergeten', 'vorm', 'Zet het teken erbij: delen (:) of keer (x).');
    if (o.number.kind === 'leeg') return fault('leeg', 'vorm', 'Zet ook het getal erbij.');
    if (o.number.kind !== 'ok') return fault('niet-af', 'vorm', 'Dit getal is niet af. Gebruik alleen cijfers.');
    if (o.sign === '+' || o.sign === '-') return fault('opgeteld', 'aanpak', 'In deze tabel gebruik je delen en keer. Met plus of min klopt de verhouding niet meer.');
    if (isLow && topGood) return fault('rijen-verschillen', 'aanpak', `Boven staat ${sign} ${N}. Doe onder precies hetzelfde, anders klopt de verhouding niet.`);
    if (o.sign !== sign) return fault('teken-omgedraaid', 'aanpak', back ? `Van ${from} naar 1 wordt het getal kleiner. Dan moet je delen.` : `Van 1 naar ${goal} wordt het getal groter. Dan moet je keer doen.`);
    const n = nl(o.number.value);
    return fault('verkeerd-getal', 'aanpak', back ? `${from} : ${n} is niet 1. Door welk getal moet je ${from} delen?` : `1 x ${n} is ${n}. Je wilt op ${goal} uitkomen.`);
  };
  return { faults: [judge(top, fields[0], false), judge(low, fields[1], true)].filter(f => f !== null) };
}

export function checkMoreOrLess(question: TableQuestion, choice: string): Check {
  const { a, b, c } = numbers(question), more = c.cmp(a) > 0;
  if (choice === (more ? 'meer' : 'minder')) return { faults: [] };
  return { faults: [{ field: 'schatting', code: 'schatting', kind: 'slip', text: `${count(question, c)} is ${more ? 'meer' : 'minder'} dan ${nl(a)}. Hoort daar dan meer of minder dan ${amount(question, b)} bij? Kijk naar het eindantwoord, niet naar de tussenstap.` }] };
}

/** Level 1: why do these two numbers belong together? */
export function whyOptions(question: TableQuestion): { id: string; text: string }[] {
  const { a, b } = numbers(question);
  return [
    { id: 'samen', text: `Omdat ${count(question, a)} en ${amount(question, b)} bij elkaar horen.` },
    { id: 'bij-1', text: `Omdat 1 ${question.one} en ${amount(question, b)} bij elkaar horen.` },
    { id: 'optellen', text: `Omdat je ${nl(a)} en ${show(b, question.money)} moet optellen.` },
  ];
}
export function checkWhy(question: TableQuestion, choice: string): Check {
  if (choice === 'samen') return { faults: [] };
  const { a } = numbers(question);
  const text = choice === 'bij-1'
    ? `Lees de tekst nog eens. Daar staat ‘${count(question, a)}’, niet ‘1 ${question.one}’.`
    : 'In een verhoudingstabel tel je de getallen niet op. Onder elkaar staat wat bij elkaar hoort.';
  return { faults: [{ field: 'waarom', code: `waarom-${choice}`, kind: 'aanpak', text }] };
}

/** Level 2: the number that is missing in a typed line. */
export function checkGap(question: TableQuestion, raw: string): Check {
  const { a, c } = numbers(question), back = question.hide === 'tussen', right = back ? a : c, r = readCell(raw), f = form('gat', raw, r, right);
  if (f) return { faults: [f] };
  if (same((r as Extract<Read, { kind: 'ok' }>).value, right)) return { faults: [] };
  return { faults: [{ field: 'gat', code: 'verkeerd-getal', kind: 'aanpak', text: `Kijk naar de pijl van ${back ? `${nl(a)} naar 1` : `1 naar ${nl(c)}`}. Het getal op de pijl hoort ook in de regel.` }] };
}

/** One typed line beside the table, such as `4,50 : 6 = 0,75`. The left-hand side is given. */
export function checkLine(question: TableQuestion, to: '1' | 'c', raw: string, field: string): Check {
  const v = numbers(question), { a, b, c, m } = v, back = to === '1', target = back ? m : v.x, right = back ? m : answerOf(question, v.x);
  const fault = (code: string, kind: Kind, text: string): Check => ({ faults: [{ field, code, kind, text }] });
  const typed = raw.trim().replace(/^=\s*/, ''), example = '25,50 : 3 = 8,50';
  if (!typed) return fault('leeg', 'vorm', `Deze regel is nog leeg. Typ de som en de uitkomst, zoals ${example}.`);
  if (readCell(typed.replace(/[a-z²]+$/i, '')).kind === 'ok') return fault('geen-som', 'vorm', `Schrijf de som er ook bij, zoals ${example}. Op het examen krijg je ook punten voor je stappen.`);
  const p = parseWorking(typed), calcs = p.segs.filter((s): s is Extract<Seg, { kind: 'calc' }> => s.kind === 'calc');
  const comma = withComma(typed);
  if (p.notes.some(n => n.code === 'punt') || (comma !== typed && !checkLine(question, to, comma, field).faults.length)) return fault('punt', 'komma', 'Er staat een punt in een getal. Op het examen telt dat als fout. Typ een komma.');
  if (p.notes.some(n => n.code === 'geen-uitkomst')) return fault('geen-uitkomst', 'vorm', 'Schrijf ook de uitkomst op, achter het =-teken.');
  if (!calcs.length) return fault('niet-gelezen', 'vorm', `Deze regel kan de app niet lezen. Typ hem zoals in dit voorbeeld: ${example}.`);

  const last = calcs[calcs.length - 1], isM = (t: Tok) => isMiddle(t.v, t.dec, m);
  const values = readings(last.expr, t => (isM(t) ? m : undefined)), known = back ? [a, b] : [a, b, c];
  const numbersFit = last.toks.every(t => oneOf(t.v, known) || (!back && isM(t)));
  const stated = last.stated.v, dec = last.stated.dec;
  const statedFits = same(stated, right) || (back ? isM(last.stated) : question.endless && dec >= 2 && (same(stated, v.x.round(dec)) || ((dec > 2 || last.stated.cut) && same(stated, v.x.cut(dec)))));
  if (numbersFit && oneOf(target, values)) {
    // Worked out with the number as she wrote it. That is right with enough decimals, and also if the cents come out the same.
    const own = back || !question.endless ? [] : readings(last.expr, () => undefined).filter(y => same(y.round(2), right) || last.toks.every(t => !isM(t) || t.dec >= MIDDLE_DECIMALS));
    if (!statedFits && dec >= 2 && own.some(y => same(stated, y) || same(stated, y.round(dec)) || (dec > 2 && same(stated, y.cut(dec))))) return { faults: [], ...(dec === 2 ? { tip: centTip(question, v.x) } : {}) };
    if (statedFits) return { faults: [], ...(calcs.length > 1 ? { tip: 'Je stappen kloppen. Zet elke stap op een eigen regel, dan klopt ook het =-teken.' } : {}) };
    if (!back && question.endless && same(stated, v.x.cut(2))) return fault('antwoord-afronden', 'komma', roundingText(question, stated, v.x));
    const early = back ? roundings(m, [0, 1, 2, 3]) : [...roundings(m, [0, 1, 2, 3, 4]), ...last.toks.filter(isM).map(t => t.v)].filter(s => !same(s, m)).flatMap(s => [s.mul(c), s.mul(c).round(2), s.mul(c).cut(2)]);
    if (oneOf(stated, early)) return fault('te-vroeg-afgerond', 'komma', `Je som klopt, maar je hebt te vroeg afgerond. ${m.fits(4) ? 'Neem alle cijfers van je rekenmachine over.' : 'Neem bij de tussenstap minstens vier cijfers achter de komma.'}`);
    return fault('rekenfout', 'slip', 'Je som is goed, maar de uitkomst niet. Tik de som nog eens in op je rekenmachine.');
  }
  const is = (x: Q) => values.some(y => same(y, x)), hasSign = (s: string) => typed.replace(/[−–]/g, '-').includes(s);
  if (hasSign('+') || hasSign('-')) return fault('opgeteld', 'aanpak', 'In deze tabel gebruik je delen en keer. Met plus of min klopt de verhouding niet meer.');
  if (is(a.div(b)) || is(a.div(b).mul(c))) return fault('omgedraaid', 'aanpak', 'Je hebt de getallen bij het delen omgedraaid. Welk getal moet 1 worden? Daar deel je door.');
  if (back && is(a.mul(b))) return fault('keer-in-plaats-van-delen', 'aanpak', `Op de pijl naar 1 staat : ${nl(a)}. Hier moet je dus delen.`);
  if (!back && is(b.mul(c))) return fault('verkeerde-kolom', 'aanpak', `${show(b, question.money)} hoort bij ${count(question, a)}. Begin bij de kolom van 1.`);
  if (!back && is(m)) return fault('gestopt-bij-1', 'aanpak', `Dit hoort bij 1 ${question.one}. Deze regel gaat over ${count(question, c)}.`);
  return fault('andere-som', 'aanpak', `Deze som past niet bij je tabel. Kijk naar de pijl van ${back ? `${nl(a)} naar 1` : `1 naar ${nl(c)}`}.`);
}

/** Level 4: which two kinds of numbers go into the table? One kind in the text is not needed. */
export function rowOptions(question: TableQuestion): { id: string; text: string }[] {
  const [top, low] = question.rows, spare = question.spare!.label;
  return [{ id: 'goed', text: `${top} en ${low}` }, { id: 'onder-overbodig', text: `${top} en ${spare}` }, { id: 'boven-overbodig', text: `${spare} en ${low}` }];
}
export function checkRows(question: TableQuestion, choice: string): Check {
  if (choice === 'goed') return { faults: [] };
  return { faults: [{ field: 'rijen', code: 'overbodige-rij', kind: 'slip', text: `Lees de vraag nog eens. Heb je het getal bij ‘${question.spare!.label}’ nodig om het antwoord uit te rekenen?` }] };
}

/** Level 4: the numbers from the text in the empty table. */
export function checkSetup(question: TableQuestion, raw: { a: string; b: string; c: string }): Check {
  const v = numbers(question), spare = fromFraction(question.spare!.value), [top, low] = question.rows;
  const faults = (['a', 'b', 'c'] as const).flatMap((field): Fault[] => {
    const r = readCell(raw[field]), f = form(field, raw[field], r, v[field]);
    if (f) return [f];
    const x = (r as Extract<Read, { kind: 'ok' }>).value, fault = (code: string, kind: Kind, text: string): Fault[] => [{ field, code, kind, text }];
    if (same(x, v[field])) return [];
    if (same(x, spare)) return fault('overbodig-getal', 'aanpak', `${nl(x)} hoort bij ‘${question.spare!.label}’. Dat getal heb je voor deze vraag niet nodig.`);
    if (field === 'b' ? same(x, v.a) || same(x, v.c) : same(x, v.b)) return fault('rijen-door-elkaar', 'aanpak', `Zet in elke rij één soort getallen. Boven komt ‘${top}’, onder komt ‘${low}’.`);
    if (field !== 'b' && (same(x, v.a) || same(x, v.c))) return fault('verkeerd-paar', 'aanpak', 'Kijk nog eens welke twee getallen in de tekst bij elkaar horen. Die zet je links onder elkaar. Rechtsboven komt het getal waar de vraag over gaat.');
    return fault('niet-in-tekst', 'slip', `${raw[field].trim()} staat niet in de tekst. Kijk nog eens goed naar de getallen.`);
  });
  return { faults };
}
