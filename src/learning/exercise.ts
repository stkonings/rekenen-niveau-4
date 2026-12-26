import { fromFraction, nl } from '../core/q';
import type { AttemptRecord, Response, Result } from '../core/records';
import { amount, answerOf, count, lines, numbers, show, showMiddle, spareWhy, type Level, type TableQuestion } from '../content/tables';
import { checkAnswer, checkArrows, checkGap, checkLine, checkMiddle, checkMoreOrLess, checkRows, checkSetup, checkWhy, type Check, type Fault } from '../scoring/table';
import { checkWorking } from '../scoring/working';

/** One exercise, step by step. No screen code: every function takes a draft and returns a new one. */
export type StepId = 'waarom' | 'kijk-naar-1' | 'kijk-verder' | 'vak' | 'gat' | 'schatting' | 'naar-1' | 'verder' | 'regels' | 'rijen' | 'opzetten' | 'opschrijven';
export type Field = 'waarom' | 'schatting' | 'op1t' | 'op1b' | 'm' | 'op2t' | 'op2b' | 'x' | 'gat' | 'regel1' | 'regel2' | 'rijen' | 'a' | 'b' | 'c' | 'werk';
export type Values = Partial<Record<Field, string>>;
export interface Draft {
  id: string; sessionId: string; startedAt: string; question: TableQuestion;
  step: number; values: Values; responses: Response[];
  read?: boolean;                          // she has read the text, so the first step may appear
}
/** The text comes first and alone. A draft from before this was added is past it as soon as something was done. */
export const isReading = (d: Draft) => !d.read && d.step === 0 && !d.responses.length;
/** points: an explanation in short lines, each with a word in front that says what it is about. */
export interface Feedback { type: 'goed' | 'fout' | 'hint' | 'voorgedaan'; title: string; text: string; points?: [about: string, text: string][] }
export interface Outcome { draft: Draft; feedback: Feedback | null; wrong: Field[]; at?: Field }

export const SCORER_VERSION = 1;
const STEPS: Record<Level, StepId[]> = {
  1: ['waarom', 'kijk-naar-1', 'kijk-verder'],
  2: ['vak', 'gat'],
  3: ['schatting', 'naar-1', 'verder', 'regels'],
  4: ['rijen', 'opzetten', 'naar-1', 'verder', 'opschrijven'],
};
/** Steps with one tap: she chooses, and there is nothing to type or to fill in for her. */
export const isChoice = (step: StepId | undefined) => step === 'waarom' || step === 'schatting' || step === 'rijen';
/** At level 4 the arrows may stay empty, as on paper. What she does write there is checked. */
export const isOptional = (question: TableQuestion, f: Field) => question.level === 4 && f.startsWith('op');
export const stepsOf = (question: TableQuestion) => STEPS[question.level];
export const stepOf = (d: Draft): StepId | undefined => stepsOf(d.question)[d.step];
export const isDone = (d: Draft) => d.step >= stepsOf(d.question).length;
export const newDraft = (question: TableQuestion, sessionId: string, id: string, now: string): Draft => ({ id, sessionId, startedAt: now, question, step: 0, values: {}, responses: [] });

/** The fields she fills in at a step, in the order of the "next cell" key. */
export function fieldsOf(question: TableQuestion, step: StepId | undefined): Field[] {
  switch (step) {
    case 'waarom': return ['waarom'];
    case 'schatting': return ['schatting'];
    case 'vak': return [question.hide === 'tussen' ? 'm' : 'x'];
    case 'gat': return ['gat'];
    case 'naar-1': return ['op1t', 'op1b', 'm'];
    case 'verder': return ['op2t', 'op2b', 'x'];
    case 'regels': return ['regel1', 'regel2'];
    case 'rijen': return ['rijen'];
    case 'opzetten': return ['a', 'b', 'c'];
    case 'opschrijven': return ['werk'];
    default: return [];
  }
}

/** The whole calculation in four lines, as the app teaches it. */
export function written(question: TableQuestion): string[] {
  const l = lines(question), line = (x: typeof l.toOne) => `${x.left} = ${x.sum} = ${x.result} ${question.unit}`;
  return [l.given, line(l.toOne), line(l.toAsked), l.answer];
}

/** The right content of every field, written as the app teaches it. */
export function solution(question: TableQuestion): Record<Field, string> {
  const v = numbers(question), l = lines(question), more = v.c.cmp(v.a) > 0;
  return {
    waarom: 'samen', schatting: more ? 'meer' : 'minder',
    op1t: `: ${nl(v.a)}`, op1b: `: ${nl(v.a)}`, m: showMiddle(v.m, question.money),
    op2t: `x ${nl(v.c)}`, op2b: `x ${nl(v.c)}`, x: show(answerOf(question, v.x), question.money),
    gat: nl(question.hide === 'tussen' ? v.a : v.c),
    regel1: `${l.toOne.sum} = ${l.toOne.result}`, regel2: `${l.toAsked.sum} = ${l.toAsked.result}`,
    rijen: 'goed', a: nl(v.a), b: show(v.b, question.money), c: nl(v.c), werk: written(question).join('\n'),
  };
}

function checkStep(d: Draft): Check {
  const { question: z, values: v } = d, get = (f: Field) => v[f] ?? '';
  const join = (...checks: Check[]): Check => ({ faults: checks.flatMap(c => c.faults), tip: checks.find(c => c.tip)?.tip });
  const arrows = (c: Check): Check => (z.level === 4 ? { ...c, faults: c.faults.filter(f => f.code !== 'leeg') } : c);
  switch (stepOf(d)) {
    case 'waarom': return checkWhy(z, get('waarom'));
    case 'schatting': return checkMoreOrLess(z, get('schatting'));
    case 'vak': return z.hide === 'tussen' ? checkMiddle(z, get('m')) : checkAnswer(z, get('x'));
    case 'gat': return checkGap(z, get('gat'));
    case 'naar-1': return join(arrows(checkArrows(z, '1', get('op1t'), get('op1b'), ['op1t', 'op1b'])), checkMiddle(z, get('m')));
    case 'verder': return join(arrows(checkArrows(z, 'c', get('op2t'), get('op2b'), ['op2t', 'op2b'])), checkAnswer(z, get('x'), responseOf(d, 'naar-1')?.tries.find(t => t.right)?.raw.m ?? ''));
    case 'regels': return join(checkLine(z, '1', get('regel1'), 'regel1'), checkLine(z, 'c', get('regel2'), 'regel2'));
    case 'rijen': return checkRows(z, get('rijen'));
    case 'opzetten': return checkSetup(z, { a: get('a'), b: get('b'), c: get('c') });
    case 'opschrijven': return checkWorking(z, get('werk'));
    default: return { faults: [] };
  }
}

const respond = (d: Draft, stepId: StepId, change: (r: Response) => Response): Response[] => {
  const empty: Response = { stepId, tries: [], hintsUsed: 0, shown: false };
  return d.responses.some(r => r.stepId === stepId) ? d.responses.map(r => (r.stepId === stepId ? change(r) : r)) : [...d.responses, change(empty)];
};
export const responseOf = (d: Pick<Draft, 'responses'>, stepId: StepId | undefined) => d.responses.find(r => r.stepId === stepId);

/** Shown after a right step, so that she sees what the step means. */
function praise(z: TableQuestion, step: StepId): Feedback | null {
  const v = numbers(z), s = solution(z);
  switch (step) {
    case 'waarom': return { type: 'goed', title: 'Klopt', text: `${count(z, v.a)} en ${amount(z, v.b)} horen bij elkaar. Daarom staan ze onder elkaar.` };
    case 'schatting': return { type: 'goed', title: 'Klopt', text: `Bij ${count(z, v.c)} hoort dus ${s.schatting} dan ${amount(z, v.b)}. Ga nu eerst naar 1.${s.schatting === 'meer' ? ' Bij die tussenstap wordt het getal wel kleiner.' : ''}` };
    case 'naar-1': return { type: 'goed', title: 'Klopt', text: `Je weet nu wat bij 1 ${z.one} hoort: ${s.m} ${z.unit}.` };
    case 'verder': return { type: 'goed', title: 'Klopt, de tabel is af', text: 'Schrijf nu op wat je op je rekenmachine typte.' };
    case 'vak': return { type: 'goed', title: 'Klopt, de tabel is af', text: 'Zo schrijf je het op. Er mist nog één getal.' };
    case 'rijen': return { type: 'goed', title: 'Klopt', text: `Het getal bij ‘${z.spare!.label}’ heb je niet nodig.` };
    case 'opzetten': return { type: 'goed', title: 'Klopt, de tabel staat klaar', text: `${count(z, v.a)} en ${amount(z, v.b)} horen bij elkaar. Rechtsonder komt straks het antwoord.` };
    default: return null;
  }
}

/** How a step goes, with its solution. At the last step what she typed is repeated, because the result page no longer shows it in place. */
function explain(z: TableQuestion, step: StepId, fault?: Fault, hers = '', wrong: Field[] = []): Feedback {
  const v = numbers(z), l = lines(z), s = solution(z), ends = step === stepsOf(z).at(-1);
  const arrows = (sign: string) => (wrong.some(f => f.startsWith('op')) ? `Op beide pijlen hoort ${sign}. ` : ''), stop = (sum: string) => (sum.endsWith('...') ? sum : `${sum}.`);
  const text = {
    waarom: `${count(z, v.a)} en ${amount(z, v.b)} horen bij elkaar. Daarom staan ze onder elkaar.`,
    schatting: `${count(z, v.c)} is ${s.schatting} dan ${nl(v.a)}. Dus hoort er bij ${count(z, v.c)} ook ${s.schatting} dan ${amount(z, v.b)}.`,
    'naar-1': `${arrows(s.op1t)}Onder wordt het ${stop(`${l.toOne.sum} = ${s.m}`)}`,
    verder: `${arrows(s.op2t)}Onder wordt het ${l.toAsked.sum} = ${s.x}.`,
    vak: z.hide === 'tussen' ? `De som is ${l.toOne.sum} = ${s.m}.` : `De som is ${l.toAsked.sum} = ${s.x}.`,
    gat: `Hier hoort ${s.gat}, het getal op de pijl.`,
    regels: `De regels zijn ${s.regel1} en ${s.regel2}.`,
    rijen: 'Welke twee soorten getallen heb je dus nodig?',
    opzetten: `${count(z, v.a)} en ${amount(z, v.b)} horen bij elkaar. Die twee staan links onder elkaar. Rechtsboven staat ${nl(v.c)}, want daar gaat de vraag over.`,
    opschrijven: `Je schrijft ${s.regel1} en op de volgende regel ${s.regel2}.`,
    'kijk-naar-1': '', 'kijk-verder': '',
  }[step];
  const points: Feedback['points'] = step !== 'rijen' ? undefined : [
    ['Je zoekt', `‘${z.rows[1]}’ voor ${count(z, v.c)}.`],
    ['Je weet', `${count(z, v.a)} en ${amount(z, v.b)} horen bij elkaar.`],
    ['Niet nodig', `${nl(fromFraction(z.spare!.value))} ${z.spare!.label}. ${spareWhy(z)}`.trim()],
  ];
  const typed = ends && step !== 'opschrijven' && hers ? `Jij had: ${hers}.` : '';
  const cause = fault?.kind === 'aanpak' && fault.code !== 'verkeerd-paar' ? fault.text : '';      // the wrong pair is what this explanation is about already
  const turn = ends || step === 'rijen' ? '' : isChoice(step) ? 'Kies nu zelf.' : 'Vul het nu zelf in.';
  return { type: 'voorgedaan', title: 'Zo gaat deze stap', text: [text, typed, cause, turn].filter(Boolean).join(' '), ...(points ? { points } : {}) };
}

/** Checks the current step. The first mistake gets a comment. After the second one the whole step is explained while it is still on the screen, and she does it herself.
 *  Only at the last step the exercise ends there, because the result page shows the whole calculation. */
export function check(d: Draft, now: string): Outcome {
  const step = stepOf(d);
  if (!step) return { draft: d, feedback: null, wrong: [] };
  const fields = fieldsOf(d.question, step), raw = Object.fromEntries(fields.map(f => [f, d.values[f] ?? '']));
  const { faults, tip } = checkStep(d);
  if (!faults.length) {
    const responses = respond(d, step, r => ({ ...r, tries: [...r.tries, { raw, at: now, right: true }] }));
    const good = praise(d.question, step), feedback = tip ? { type: 'goed' as const, title: good?.title ?? 'Klopt', text: `${tip}${step === 'regels' || step === 'opschrijven' ? '' : ` ${good?.text ?? ''}`}`.trim() } : good;
    // A middle step that does not end is written out in the table, so that she does not go on with a rounded number. The record keeps what she typed.
    const values = d.question.endless && fields.includes('m') ? { ...d.values, m: solution(d.question).m } : d.values;
    return { draft: { ...d, step: d.step + 1, values, responses }, feedback, wrong: [] };
  }
  const first = faults.find(f => f.kind !== 'vorm') ?? faults[0], wrong = faults.map(f => f.field as Field);
  if (first.kind === 'vorm') return { draft: d, feedback: { type: 'fout', title: 'Nog niet af', text: faults[0].text }, wrong, at: faults[0].field as Field };

  // The app cannot judge this. She looks at it once more; after that she compares it with the model answer herself.
  if (first.kind === 'onbekend') {
    const again = responseOf(d, step)?.tries.some(t => t.kind === 'onbekend') ?? false;
    const responses = respond(d, step, r => ({ ...r, tries: [...r.tries, { raw, at: now, right: false, code: first.code, kind: first.kind }] }));
    if (!again) return { draft: { ...d, responses }, feedback: { type: 'hint', title: 'Kijk nog eens', text: first.text }, wrong: [], at: first.field as Field };
    return { draft: { ...d, step: d.step + 1, responses }, feedback: null, wrong: [] };
  }

  // The most serious fault decides the result; the first one is explained. A comma or rounding never uses up a try: the comment already says what to type.
  const kind = faults.some(f => f.kind === 'aanpak') ? 'aanpak' : faults.some(f => f.kind === 'slip') ? 'slip' : 'komma';
  const before = responseOf(d, step)?.tries.filter(t => t.kind === 'slip' || t.kind === 'aanpak').length ?? 0, solve = kind !== 'komma' && before >= 1;
  const responses = respond(d, step, r => ({ ...r, tries: [...r.tries, { raw, at: now, right: false, wrong, code: first.code, kind }], shown: r.shown || solve }));
  if (!solve) return { draft: { ...d, responses }, feedback: { type: 'fout', title: 'Dit klopt nog niet', text: first.text }, wrong, at: first.field as Field };
  const feedback = explain(d.question, step, first, wrong.map(f => d.values[f]?.trim()).filter(Boolean).join(' en '), wrong);
  if (d.step < stepsOf(d.question).length - 1) return { draft: { ...d, responses }, feedback, wrong, at: first.field as Field };
  const s = solution(d.question), values = { ...d.values, ...Object.fromEntries(fields.map(f => [f, s[f]])) };
  return { draft: { ...d, step: d.step + 1, values, responses }, feedback, wrong: [] };
}

/** Moves on in the example, where there is nothing to check. */
export const next = (d: Draft): Draft => ({ ...d, step: d.step + 1 });

export function hintsFor(z: TableQuestion, step: StepId | undefined): string[] {
  const v = numbers(z), a = nl(v.a), c = nl(v.c), l = lines(z);
  switch (step) {
    case 'waarom': return ['Lees de tekst nog eens. Welke twee getallen horen daar bij elkaar?'];
    case 'schatting': return [`Vergelijk ${count(z, v.c)} met ${count(z, v.a)}. De tussenstap telt nu nog niet mee.`, `Sla in de tabel de 1 even over. Boven ga je van ${nl(v.a)} naar ${nl(v.c)}. Wordt dat groter, dan wordt het onder ook groter. Wordt het kleiner, dan onder ook.`];
    case 'naar-1': return [`Hoe kom je van ${a} naar 1? Een getal delen door zichzelf geeft altijd 1.`, `Deel boven en onder door ${a}. Onder reken je dus ${l.toOne.sum} uit.`];
    case 'verder': return [`Hoe kom je van 1 naar ${c}?`, `Doe boven en onder keer ${c}. Onder reken je dus ${l.toAsked.sum} uit.`];
    case 'vak': return ['Kijk naar de onderste pijl die bij het lege vak uitkomt. Welke som hoort daarbij?', `Reken ${z.hide === 'tussen' ? l.toOne.sum : l.toAsked.sum} uit op je rekenmachine.`];
    case 'gat': return [z.hide === 'tussen' ? `Kijk naar de pijl van ${a} naar 1.` : `Kijk naar de pijl van 1 naar ${c}.`, 'Het getal op de pijl hoort ook in de regel.'];
    case 'rijen': return ['Lees de vraag nog eens. Wat weet je al, en wat wil je weten?'];
    case 'opzetten': return ['Zoek eerst de twee getallen die bij elkaar horen. Die zet je links onder elkaar.', `${count(z, v.a)} en ${amount(z, v.b)} horen bij elkaar. Rechtsboven zet je ${c}, want daar gaat de vraag over.`];
    case 'opschrijven': return [`Je berekening heeft twee stappen: eerst naar 1, dan naar ${count(z, v.c)}. Zet elke stap op een eigen regel.`, 'Voorbeeld met andere getallen: 3 kaartjes kosten € 25,50. Hoeveel kosten 5 kaartjes? Regel 1: 25,50 : 3 = 8,50. Regel 2: 8,50 x 5 = 42,50.'];
    case 'regels': return ['Elke stap in je tabel krijgt een eigen regel. Kijk naar de onderste rij.', 'Voorbeeld met andere getallen: 3 kaartjes = 25,50 euro. Achter ‘1 kaartje =’ typ je dan 25,50 : 3 = 8,50.'];
    default: return [];
  }
}
/** Hint 1 gives a direction, hint 2 says what to do, and the last one fills the step in. After an explanation there is nothing left to hint at: the step is filled in, or for a choice explained again. */
export function hint(d: Draft): Outcome {
  const step = stepOf(d), list = hintsFor(d.question, step);
  if (!step || !list.length) return { draft: d, feedback: null, wrong: [] };
  const { hintsUsed: used = 0, shown = false } = responseOf(d, step) ?? {}, fill = hintFills(d), number = fill ? 3 : Math.min(used + 1, list.length);
  if (shown && isChoice(step)) return { draft: d, feedback: explain(d.question, step), wrong: [] };
  const responses = respond(d, step, r => ({ ...r, hintsUsed: Math.max(r.hintsUsed, number) }));
  if (!fill) return { draft: { ...d, responses }, feedback: { type: 'hint', title: list.length > 1 ? `Hint ${number} van ${list.length}` : 'Hint', text: list[number - 1] }, wrong: [] };
  const s = solution(d.question), values = { ...d.values, ...Object.fromEntries(fieldsOf(d.question, step).map(f => [f, s[f]])) };
  return { draft: { ...d, values, responses }, feedback: { type: 'hint', title: 'Ingevuld', text: 'De stap staat er nu. Loop hem na en kies dan Controleer.' }, wrong: [] };
}
export const hintFills = (d: Draft) => { const s = stepOf(d), n = hintsFor(d.question, s).length, r = responseOf(d, s); return n > 1 && !isChoice(s) && !!r && (r.shown || r.hintsUsed >= n); };

/** Right: every step right first time, with at most hint 1. Wrong: wrong approach, or the solution was shown. Otherwise partly right. */
export function resultOf(responses: Response[]): Result {
  if (responses.some(r => r.shown || r.tries.some(t => t.kind === 'aanpak'))) return 'fout';
  if (responses.some(r => r.hintsUsed >= 2 || r.tries.some(t => !t.right))) return 'deels';
  return 'goed';
}
export function finish(d: Draft, deviceId: string, now: string): AttemptRecord {
  return {
    id: d.id, schema: 1, deviceId, at: now, type: 'attempt', sessionId: d.sessionId, mode: 'practice', startedAt: d.startedAt,
    question: d.question, responses: d.responses, result: resultOf(d.responses), scorerVersion: SCORER_VERSION,
  };
}
