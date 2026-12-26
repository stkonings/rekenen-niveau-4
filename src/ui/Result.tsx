import { useLayoutEffect, useRef } from 'react';
import { q } from '../core/q';
import type { AttemptRecord } from '../core/records';
import { amount, answerOf, count, lines, numbers, type Level, type TableQuestion } from '../content/tables';
import { isChoice, responseOf, solution, stepsOf, written, type Feedback, type StepId } from '../learning/exercise';
import { stepTitle } from './Exercise';
import { BadIcon, HintIcon, OkIcon } from './icons';
import { TableView } from './TableView';
import { Text } from './Text';

/** "Kan dit antwoord?" compares the answer with the known pair, without calculating again. */
export function sense(z: TableQuestion): string {
  const v = numbers(z), more = v.c.cmp(v.a) > 0, times = more ? v.c.div(v.a) : v.a.div(v.c), whole = times.floor();
  const size = times.cmp(q(2)) < 0 ? (more ? `meer dan ${count(z, v.a)}, maar minder dan 2 keer zoveel` : `minder dan ${count(z, v.a)}, maar meer dan de helft`)
    : more ? `meer dan ${whole.n} keer zoveel als ${count(z, v.a)}` : `minder dan de helft van ${count(z, v.a)}`;
  return `${count(z, v.c)} is ${size}. Bij ${amount(z, answerOf(z, v.x))} en ${amount(z, v.b)} is dat ook zo. Het antwoord kan dus.`;
}

const LEVEL_TEXT: Record<Level, string> = { 1: 'Hierna bekijk je een voorbeeld.', 2: 'Hierna vul je zelf één vakje in.', 3: 'Hierna vul je zelf de hele tabel in.', 4: 'Hierna haal je de tabel zelf uit een tekst.' };

export function Result({ record, last, nextLevel, final, onNext, onStop }: { record: AttemptRecord; last: Feedback | null; nextLevel: Level; final: boolean; onNext: () => void; onStop: () => void }) {
  const z = record.question, s = solution(z), l = lines(z), title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { scrollTo(0, 0); title.current?.focus({ preventScroll: true }); }, [record.id]);
  const example = z.level === 1, hinted = record.responses.some(r => r.hintsUsed >= 2), corrected = record.responses.some(r => r.tries.some(t => !t.right)), filled = record.responses.some(r => r.hintsUsed >= 3);
  const typed = responseOf(record, 'opschrijven')?.tries.at(-1), unknown = typed?.kind === 'onbekend';
  const head = example ? ['Voorbeeld klaar', 'Zo gaat het elke keer: eerst naar 1, dan naar wat je zoekt.']
    : unknown && record.result === 'deels' ? ['Vergelijk je berekening', 'De app herkent je berekening niet en kan hem dus niet nakijken. Leg hem naast de uitwerking hieronder.']
    : record.result === 'goed' ? ['Klopt', z.level === 4 ? 'Je haalde de tabel zelf uit de tekst, en ook je berekening was in één keer goed.' : `Je ging via 1 ${z.one}. ${z.level === 3 ? 'Beide rijen kregen steeds dezelfde stap.' : 'Het lege vak en de regel waren in één keer goed.'}`]
    : record.result === 'deels' && filled ? ['Met hulp gedaan', 'De app heeft een stap voor je ingevuld. Hieronder zie je welke stap dat was.']
    : record.result === 'deels' ? [corrected ? 'Klopt, na een verbetering' : 'Klopt, met een hint', `Je aanpak via 1 ${z.one} is goed.${corrected ? ' Hieronder zie je wat je hebt verbeterd.' : hinted ? ' Hieronder zie je bij welke stap je een hint gebruikte.' : ''}`]
    : record.responses.some(r => r.shown) ? ['Deze stap komt terug', 'Hieronder staat de hele uitwerking. De volgende oefening heeft andere getallen.']
    : ['Verbeterd', 'De aanpak ging eerst mis en die heb je zelf verbeterd. Straks komt zo’n vraag terug met andere getallen.'];
  const change = nextLevel !== z.level && !final ? LEVEL_TEXT[nextLevel] : '';
  const status = (step: StepId) => {
    const r = responseOf(record, step), wrongTry = r?.tries.find(t => !t.right);
    const first = wrongTry && !isChoice(step) && step !== 'opschrijven' ? (wrongTry.wrong ?? []).map(f => wrongTry.raw[f]?.trim()).filter(Boolean).join(' en ') : '';
    const before = first ? `Eerst typte je ${first}.` : '';
    if (!r) return null;
    if (r.shown) return { cls: 'no', icon: <BadIcon />, label: 'Voorgedaan', why: before };
    if (r.hintsUsed >= 3) return { cls: 'help', icon: <HintIcon />, label: 'Ingevuld door de app', why: before };
    if (step === 'opschrijven' && unknown) return { cls: 'help', icon: <HintIcon />, label: 'Zelf vergelijken', why: '' };
    if (wrongTry) return { cls: 'yes', icon: <OkIcon />, label: 'Verbeterd', why: before };
    if (r.hintsUsed) return { cls: 'yes', icon: <HintIcon />, label: 'Goed met hint', why: '' };
    return { cls: 'yes', icon: <OkIcon />, label: 'In één keer goed', why: '' };
  };
  const done = (text: string) => ({ text });
  return (
    <div className="result">
      <section className="sum">
        <h1 className="total" tabIndex={-1} ref={title}>{head[0]}</h1>
        <p>{head[1]}</p>
        {last && last.type !== 'fout' && last.type !== 'hint' && last.text && <p><Text>{last.text}</Text></p>}
        <TableView rows={z.rows} small arrows={['done', 'done']} slots={{
          a: done(l.toOne.sum.split(' : ')[1]), b: done(l.toOne.sum.split(' : ')[0]), c: done(l.toAsked.sum.split(' x ')[1]),
          op1t: done(s.op1t), op1b: done(s.op1b), m: done(s.m), op2t: done(s.op2t), op2b: done(s.op2b), x: done(s.x) }} />
      </section>
      <main className="points">
        <h2>Zo schrijf je het op</h2>
        <ol className="lines exam">{written(z).map(x => <li key={x}><Text>{x}</Text></li>)}</ol>
        {typed?.raw.werk && <><h2>Zo schreef jij het op</h2><ol className="lines exam">{typed.raw.werk.split('\n').filter(x => x.trim()).map((x, i) => <li key={i}><Text>{x}</Text></li>)}</ol></>}
        {!example && <><h2>Jouw stappen</h2>
          <ol>{stepsOf(z).map(step => { const r = status(step); return r && <li className="pt" key={step}><h3>{stepTitle(z, step)[0]}</h3>{r.why && <p className="why"><Text>{r.why}</Text></p>}<p className={`got ${r.cls}`}>{r.icon}{r.label}</p></li>; })}</ol></>}
        <div className="check"><h2>Kan dit antwoord?</h2><p><Text>{sense(z)}</Text></p></div>
        {change && <p className="note"><b>{change}</b></p>}
        <div className="go"><button className="btn" onClick={onNext}>{final ? 'Klaar' : 'Volgende oefening'}</button>{!final && <button className="btn quiet" onClick={onStop}>Stoppen</button>}</div>
      </main>
    </div>
  );
}
