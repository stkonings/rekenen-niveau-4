import { Q, q, nl, toFraction, fromFraction, type Fraction } from '../core/q';
import { random } from '../core/random';

/** Questions for VH-01: a verhoudingstabel through 1. a belongs to b; how much belongs to c? m = b : a, x = m x c. */
export type Level = 1 | 2 | 3;
export interface TableQuestion {
  templateId: 'vh-tabel'; templateVersion: number; seed: number; skillId: 'VH-01'; level: Level;
  contextId: string;
  hide?: 'eind' | 'tussen';                // level 2: the empty cell
  endless: boolean;                        // the middle step does not end
  text: string; ask: string;               // complete copy, so old history stays readable
  rows: [string, string];
  one: string; many: string; unit: string; money: boolean;
  a: Fraction; b: Fraction; c: Fraction;
}
export interface Numbers { a: Q; b: Q; c: Q; m: Q; x: Q }
export function numbers(question: TableQuestion): Numbers {
  const a = fromFraction(question.a), b = fromFraction(question.b), c = fromFraction(question.c), m = b.div(a);
  return { a, b, c, m, x: m.mul(c) };
}

type Range = { from: number; to: number; step: number; per?: number };
interface Context {
  id: string; rows: [string, string]; one: string; many: string; unit: string; money?: true;
  text: string; ask: string;               // {a} = '6 broodjes', {b} = '€ 4,50' or '1,2 kg', {c} = '10 broodjes'
  a: number[]; c: Range;
  m: Range;                                // value of 1; b is calculated from it, so the middle step ends
  endless?: { a: number[]; b: Range };     // b is chosen, so the middle step does not end; the value of 1 stays within m
}

export const CONTEXTS: Context[] = [
  { id: 'broodjes', rows: ['broodjes', 'prijs in €'], one: 'broodje', many: 'broodjes', unit: 'euro', money: true,
    text: 'Bij de bakker betaal je {b} voor {a}.', ask: 'Hoeveel betaal je voor {c}?',
    a: [4, 5, 6, 8, 10, 12], c: { from: 2, to: 24, step: 1 }, m: { from: 45, to: 95, step: 5, per: 100 } },
  { id: 'museum', rows: ['kaartjes', 'prijs in €'], one: 'kaartje', many: 'kaartjes', unit: 'euro', money: true,
    text: 'Je betaalt {b} voor {a} voor een museum.', ask: 'Hoeveel kosten {c}?',
    a: [2, 3, 4, 5, 6], c: { from: 2, to: 14, step: 1 }, m: { from: 650, to: 1450, step: 50, per: 100 } },
  { id: 'soep', rows: ['personen', 'kg tomaten'], one: 'persoon', many: 'personen', unit: 'kg',
    text: 'In een recept voor soep staat {b} tomaten voor {a}.', ask: 'Hoeveel kilo tomaten heb je nodig voor {c}?',
    a: [4, 6, 8], c: { from: 5, to: 35, step: 1 }, m: { from: 10, to: 25, step: 5, per: 100 } },
  { id: 'verf', rows: ['m²', 'liter verf'], one: 'm²', many: 'm²', unit: 'liter',
    text: 'Voor {a} muur heb je {b} verf nodig.', ask: 'Hoeveel liter verf heb je nodig voor {c} muur?',
    a: [8, 12, 14, 16, 20, 24], c: { from: 10, to: 60, step: 2 }, m: { from: 10, to: 25, step: 5, per: 100 } },
  { id: 'loon', rows: ['uur', 'loon in €'], one: 'uur', many: 'uur', unit: 'euro', money: true,
    text: 'Voor {a} werk krijg je {b}.', ask: 'Hoeveel krijg je voor {c} werk?',
    a: [3, 4, 5, 6, 8], c: { from: 5, to: 32, step: 1 }, m: { from: 1500, to: 2100, step: 25, per: 100 } },
  { id: 'benzine', rows: ['liter', 'km'], one: 'liter', many: 'liter', unit: 'km',
    text: 'Een auto rijdt {b} op {a} benzine.', ask: 'Hoeveel kilometer rijdt de auto op {c} benzine?',
    a: [4, 5, 6, 8, 12], c: { from: 9, to: 45, step: 1 }, m: { from: 140, to: 200, step: 5, per: 10 } },
  { id: 'stof', rows: ['meter', 'prijs in €'], one: 'meter', many: 'meter', unit: 'euro', money: true,
    text: 'Op de markt kost {a} stof {b}.', ask: 'Hoeveel kost {c} stof?',
    a: [2, 3, 4, 5, 6], c: { from: 2, to: 15, step: 1 }, m: { from: 625, to: 1475, step: 25, per: 100 },
    endless: { a: [3, 6, 7, 9], b: { from: 20, to: 130, step: 5 } } },
  { id: 'appels', rows: ['kilo', 'prijs in €'], one: 'kilo', many: 'kilo', unit: 'euro', money: true,
    text: 'In de winkel betaal je {b} voor {a} appels.', ask: 'Hoeveel betaal je voor {c} appels?',
    a: [2, 3, 4, 5], c: { from: 2, to: 12, step: 1 }, m: { from: 180, to: 320, step: 5, per: 100 },
    endless: { a: [3, 6, 7], b: { from: 6, to: 22, step: 1 } } },
  { id: 'planten', rows: ['planten', 'prijs in €'], one: 'plant', many: 'planten', unit: 'euro', money: true,
    text: 'Bij het tuincentrum kosten {a} samen {b}.', ask: 'Hoeveel kosten {c}?',
    a: [4, 5, 6, 8], c: { from: 3, to: 20, step: 1 }, m: { from: 225, to: 575, step: 25, per: 100 },
    endless: { a: [6, 7, 9, 12], b: { from: 14, to: 68, step: 2 } } },
  { id: 'hond', rows: ['dagen', 'kg brokken'], one: 'dag', many: 'dagen', unit: 'kg',
    text: 'Een hond eet in {a} in totaal {b} brokken.', ask: 'Hoeveel kilo brokken eet de hond in {c}?',
    a: [4, 5, 6, 8], c: { from: 10, to: 31, step: 1 }, m: { from: 15, to: 45, step: 5, per: 100 } },
  { id: 'printer', rows: ['minuten', 'bladzijden'], one: 'minuut', many: 'minuten', unit: 'bladzijden',
    text: 'Een printer print {b} in {a}.', ask: 'Hoeveel bladzijden print hij in {c}?',
    a: [3, 4, 5, 6, 8], c: { from: 2, to: 25, step: 1 }, m: { from: 12, to: 32, step: 1 } },
  { id: 'schoonmaak', rows: ['liter water', 'ml middel'], one: 'liter', many: 'liter', unit: 'ml',
    text: 'In {a} water doe je {b} schoonmaakmiddel.', ask: 'Hoeveel ml schoonmaakmiddel doe je in {c} water?',
    a: [3, 4, 5, 6], c: { from: 2, to: 15, step: 1 }, m: { from: 6, to: 25, step: 1 } },
];

/** Known numbers and cells: money with two decimals unless it is a whole amount. */
export const show = (x: Q, money: boolean) => nl(x, money && !x.isInt() ? 2 : undefined);
export const count = (question: Pick<TableQuestion, 'one' | 'many'>, x: Q) => `${nl(x)} ${x.eq(q(1)) ? question.one : question.many}`;
export const amount = (question: Pick<TableQuestion, 'unit' | 'money'>, x: Q) => question.money ? `€ ${show(x, true)}` : `${nl(x)} ${question.unit}`;
/** Middle step as she writes it: complete when it ends within four decimals, otherwise four decimals and dots. */
export const showMiddle = (m: Q, money: boolean) => m.fits(4) ? show(m, money && m.fits(2)) : `${nl(m.cut(4), 4)}...`;
export const answerOf = (question: TableQuestion, x: Q) => question.endless ? x.round(2) : x;

/** Answers that the typical mistakes give. They must differ from each other and from the right answer, or the feedback could name the wrong cause. */
export function mistakes(v: Numbers): Record<string, Q> {
  const more = v.c.cmp(v.a) > 0;
  return {
    goed: v.x, 'gestopt-bij-1': v.m, 'verkeerde-kolom': v.b.mul(v.c), omgedraaid: v.a.div(v.b).mul(v.c), 'niet-veranderd': v.b,
    ...(more ? { opgeteld: v.b.add(v.c.sub(v.a)), 'alleen-erbij': v.m.mul(v.c.sub(v.a)) } : {}),
  };
}
const apart = (x: Q, y: Q) => x.sub(y).abs().cmp(y.abs().mul(q(1, 200))) > 0;   // more than 0,5% apart
export function usable(v: Numbers, endless: boolean): boolean {
  if (v.c.sub(v.a).abs().cmp(q(2)) < 0 || v.c.div(v.a).isInt() || v.a.div(v.c).isInt()) return false;
  if (v.m.eq(q(1)) || v.b.eq(v.a) || v.b.eq(v.c) || v.m.eq(v.a) || v.m.eq(v.c)) return false;
  const answers = Object.values(mistakes(v));
  if (answers.some((x, i) => answers.some((y, j) => j > i && !apart(x, y)))) return false;
  const middle = [v.m, v.a.div(v.b), v.a.mul(v.b), v.b];
  if (middle.some((x, i) => middle.some((y, j) => j > i && !apart(x, y)))) return false;
  if (!endless) return v.m.fits(2);
  const cents = v.x.mul(q(100));
  return !v.m.fits(4)
    && cents.sub(cents.floor()).sub(q(1, 2)).abs().cmp(q(1, 20)) > 0              // not on the edge of rounding
    && !v.m.round(2).mul(v.c).round(2).eq(v.x.round(2));                          // rounding halfway really gives another answer
}

export interface Wish { seed: number; level: Level; avoid?: string[]; endless?: boolean; hide?: 'eind' | 'tussen'; contextId?: string }
export function makeQuestion({ seed, level, avoid = [], endless = false, hide = 'eind', contextId }: Wish): TableQuestion {
  const r = random(seed);
  const fit = CONTEXTS.filter(c => (!endless || c.endless) && (!contextId || c.id === contextId));
  const fresh = fit.filter(c => !avoid.includes(c.id));
  const ctx = r.pick(fresh.length ? fresh : fit);
  const draw = (s: Range) => q(s.from + s.step * r.int(0, Math.floor((s.to - s.from) / s.step)), s.per ?? 1);
  for (let i = 0; i < 2000; i++) {
    const a = q(r.pick(endless ? ctx.endless!.a : ctx.a)), c = draw(ctx.c);
    const b = endless ? draw(ctx.endless!.b) : draw(ctx.m).mul(a);
    const v: Numbers = { a, b, c, m: b.div(a), x: b.div(a).mul(c) };
    if (!usable(v, endless) || v.m.cmp(q(ctx.m.from, ctx.m.per)) < 0 || v.m.cmp(q(ctx.m.to, ctx.m.per)) > 0) continue;
    const words = { one: ctx.one, many: ctx.many, unit: ctx.unit, money: !!ctx.money };
    const fill = (s: string) => s.replace('{a}', count(words, a)).replace('{b}', amount(words, b)).replace('{c}', count(words, c));
    return {
      templateId: 'vh-tabel', templateVersion: 1, seed, skillId: 'VH-01', level, contextId: ctx.id, ...(level === 2 ? { hide } : {}), endless,
      text: fill(ctx.text), ask: fill(ctx.ask) + (endless ? ' Rond af op hele centen.' : ''), rows: ctx.rows, ...words,
      a: toFraction(a), b: toFraction(b), c: toFraction(c),
    };
  }
  throw new Error(`Geen getallen gevonden voor ${ctx.id}, seed ${seed}`);
}

/** The two lines she learns to type, split at the first "=". */
export function lines(question: TableQuestion) {
  const v = numbers(question), mid = showMiddle(v.m, question.money), end = show(answerOf(question, v.x), question.money);
  const b = show(v.b, question.money);
  return {
    given: `${count(question, v.a)} = ${b} ${question.unit}`,
    toOne: { left: `1 ${question.one}`, sum: `${b} : ${nl(v.a)}`, result: mid },
    toAsked: { left: count(question, v.c), sum: `${mid} x ${nl(v.c)}`, result: end },
    answer: `Antwoord: ${end} ${question.unit}`,
  };
}
