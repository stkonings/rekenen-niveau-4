import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { nl } from '../core/q';
import { tidyOperation } from '../core/number';
import { amount, count, lines, numbers, type TableQuestion } from '../content/tables';
import { whyOptions } from '../scoring/table';
import { check, fieldsOf, hint, hintFills, hintsFor, isDone, next, solution, stepOf, stepsOf, type Draft, type Feedback, type Field, type StepId } from '../learning/exercise';
import { random } from '../core/random';
import { BackIcon, BadIcon, HintIcon, OkIcon } from './icons';
import { Keys } from './Keys';
import { TableView, type TableSlots } from './TableView';
import { Text } from './Text';

/** The number keys step aside as soon as a real keyboard is used and return on touch. Kept while the app is open. */
const input = {
  own: true,                                                                       // false: the device's own on-screen keyboard was chosen
  typing: typeof matchMedia === 'function' && !matchMedia('(any-pointer: coarse)').matches,
  pinned: false,                                                                   // the keys were asked for, so typing does not hide them
  numpadTold: false,
};

export function stepTitle(z: TableQuestion, step: StepId): [title: string, help: string] {
  const v = numbers(z);
  switch (step) {
    case 'waarom': return ['Kijk naar de tabel', 'De getallen uit de tekst staan er al in.'];
    case 'kijk-naar-1': return ['Eerst naar 1', `Je deelt boven en onder door ${nl(v.a)}. Dan weet je wat bij 1 ${z.one} hoort.`];
    case 'kijk-verder': return ['Dan naar wat je zoekt', `Je doet boven en onder keer ${nl(v.c)}. Je begint bij de 1.`];
    case 'vak': return ['Vul het lege vak in', z.hide === 'tussen' ? `Wat hoort bij 1 ${z.one}? Kijk naar de pijl.` : 'Reken verder vanaf de 1. Kijk naar de pijl.'];
    case 'gat': return ['Maak de regel af', 'Elke pijl in de tabel is een regel. Welk getal mist er?'];
    case 'schatting': return ['Wordt het meer of minder?', z.ask];
    case 'naar-1': return [`Reken terug naar 1 ${z.one}`, z.endless ? 'Wat je boven doet, doe je onder ook. Komt de som niet uit? Typ vier cijfers achter de komma en dan de toets met puntjes.' : 'Wat je boven doet, doe je onder ook.'];
    case 'verder': return [`Reken door naar ${count(z, v.c)}`, z.endless ? 'Begin bij de 1. Reken door met het lange getal in je rekenmachine en rond pas nu af.' : 'Begin bij de 1. Boven en onder weer hetzelfde.'];
    case 'regels': return ['Schrijf je berekening op', 'Typ achter elke = de som en de uitkomst.'];
  }
}

function slotsFor(d: Draft): { slots: TableSlots; arrows: ['todo' | 'now' | 'done', 'todo' | 'now' | 'done'] } {
  const z = d.question, s = solution(z), v = numbers(z), step = stepOf(d), at = d.step, level = z.level;
  const given = { a: { text: nl(v.a) }, b: { text: z.money ? amount(z, v.b).replace('€ ', '') : nl(v.b) }, c: { text: nl(v.c) } };
  const done = (f: Field) => ({ text: d.values[f] || s[f] }), open = (f: Field) => ({ field: f });
  if (level === 2) {
    const cell = (f: 'm' | 'x') => (step === 'vak' && fieldsOf(z, step).includes(f) ? open(f) : done(f));
    return { slots: { ...given, op1t: done('op1t'), op1b: done('op1b'), m: cell('m'), op2t: done('op2t'), op2b: done('op2b'), x: cell('x') }, arrows: step === 'vak' ? (z.hide === 'tussen' ? ['now', 'done'] : ['done', 'now']) : ['done', 'done'] };
  }
  // In the example (level 1) both steps are shown; at level 3 she fills them in.
  const first = 1, second = 2, part = (n: number, f: Field) => (at < n ? {} : at === n && level === 3 ? open(f) : done(f)), arrow = (n: number) => (at < n ? 'todo' : at === n ? 'now' : 'done');
  return {
    slots: { ...given, op1t: part(first, 'op1t'), op1b: part(first, 'op1b'), m: part(first, 'm'), op2t: part(second, 'op2t'), op2b: part(second, 'op2b'), x: at < second ? { text: '?' } : part(second, 'x') },
    arrows: [arrow(first), arrow(second)],
  };
}

interface Props { draft: Draft; place: string; onChange: (d: Draft) => void; onDone: (d: Draft, last: Feedback | null) => void; onStop: () => void; onExplain: () => void; covered: boolean }

export function Exercise({ draft, place, onChange, onDone, onStop, onExplain, covered }: Props) {
  const z = draft.question, step = stepOf(draft)!, fields = fieldsOf(z, step), [title, help] = stepTitle(z, step);
  const [feedback, setFeedback] = useState<Feedback | null>(null), [wrong, setWrong] = useState<Field[]>([]);
  const [current, setCurrent] = useState<Field>(fields[0]), [, redraw] = useState(0);
  const last = useRef<HTMLInputElement | null>(null);
  const choice = step === 'waarom' || step === 'schatting', watching = !fields.length, typing = !choice && !watching;
  const keysShown = typing && input.own && !input.typing;

  const focus = (f: Field | undefined, select = false, whole = true) => {
    const el = f && (document.getElementById(`f-${f}`) as HTMLInputElement | null);
    if (!el) return;
    el.focus({ preventScroll: true });
    if (select) el.select(); else el.setSelectionRange(el.value.length, el.value.length);
    // The whole table or all lines if they fit, and the field itself in any case. At the start of a step the question stays in view as far as possible.
    for (const box of [whole ? el.closest('.vt, .lines') : null, el]) box?.scrollIntoView({ block: 'nearest' });
  };
  useLayoutEffect(() => {
    document.querySelector('.body')?.scrollTo(0, 0);
    if (typing) focus(fields.find(f => !draft.values[f]) ?? fields[0], false, false);
  }, [draft.id, step]);
  useEffect(() => { if (!covered && typing) focus(last.current?.dataset.k as Field | undefined); }, [covered]);
  useEffect(() => { if (feedback) document.querySelector('.see')?.scrollIntoView({ block: 'nearest' }); }, [feedback]);

  const set = (f: Field, value: string) => { onChange({ ...draft, values: { ...draft.values, [f]: value } }); if (wrong.includes(f)) setWrong(wrong.filter(w => w !== f)); };
  const change = (f: Field, raw: string) => set(f, f.startsWith('op') ? tidyOperation(raw, draft.values[f] ?? '') : f.startsWith('regel') ? raw : raw.replace(/[^\d.,…]/g, ''));

  const judge = (d: Draft) => {
    const r = check(d, new Date().toISOString());
    setFeedback(r.feedback); setWrong(r.wrong);
    if (isDone(r.draft)) return onDone(r.draft, r.feedback);
    onChange(r.draft);
    if (r.at) focus(r.at, true);
  };
  const forward = () => { setFeedback(null); const d = next(draft); if (isDone(d)) onDone(d, null); else onChange(d); };
  const askHint = () => { const r = hint(draft); setFeedback(r.feedback); setWrong([]); onChange(r.draft); focus(last.current?.dataset.k as Field | undefined); };
  const nextField = () => { const i = fields.indexOf(last.current?.dataset.k as Field); if (i < fields.length - 1) focus(fields[i + 1], true); else judge(draft); };

  const insert = (el: HTMLInputElement, text: string) => { el.setRangeText(text, el.selectionStart ?? 0, el.selectionEnd ?? 0, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const press = (key: string) => {
    if (key === 'next') return nextField();
    const el = last.current;
    if (!el?.isConnected) return;
    if (document.activeElement !== el) el.focus({ preventScroll: true });
    const from = el.selectionStart ?? 0, to = el.selectionEnd ?? 0, before = el.value.slice(0, from), line = el.dataset.k!.startsWith('regel');
    if (key === 'del') {
      if (from === to && !from) return;
      el.setSelectionRange(from - (from < to ? 0 : /\.\.\.$/.test(before) || (line && / [:x+=-] $/.test(before)) ? 3 : 1), to);
      return insert(el, '');
    }
    if (line && /^[:x+=-]$/.test(key)) return insert(el, (/(^|\s)$/.test(before) ? '' : ' ') + key + ' ');
    insert(el, key);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // With the own keys on screen no software keyboard is open, so this is a real keyboard.
    if (keysShown && !input.pinned && !/^(Unidentified|Shift|Control|Alt|AltGraph|Meta)$/.test(e.key)) { input.typing = true; redraw(n => n + 1); }
    // The decimal key on the numeric keypad gives a point or a comma, depending on the keyboard setting.
    if (e.code === 'NumpadDecimal' && e.key === '.') {
      e.preventDefault(); insert(e.currentTarget, ',');
      if (!input.numpadTold) { input.numpadTold = true; setFeedback({ type: 'hint', title: 'Let op de komma', text: 'De punt op het cijferblok wordt hier een komma. Kijk op het examen goed wat er op je scherm komt.' }); }
    } else if (e.key === 'Enter') { e.preventDefault(); nextField(); }
  };
  const swapKeys = () => {
    if (keysShown) { input.own = false; input.pinned = false; } else { input.own = input.pinned = true; input.typing = false; }
    const f = last.current?.dataset.k as Field | undefined;
    last.current?.blur();                                                          // blur first, so a tablet swaps its keyboard
    redraw(n => n + 1); setTimeout(() => focus(f));
  };

  const field = (f: Field, label: string): ReactNode => (
    <span className="hold">
      <input className="fld" id={`f-${f}`} data-k={f} aria-label={label} aria-describedby="melding" aria-invalid={wrong.includes(f)} autoComplete="off" autoCapitalize="off" spellCheck={false}
        enterKeyHint="next" inputMode={input.own ? 'none' : f.startsWith('op') || f.startsWith('regel') ? 'text' : 'decimal'} value={draft.values[f] ?? ''}
        onChange={e => change(f, e.target.value)} onKeyDown={onKeyDown} onFocus={e => { last.current = e.target; setCurrent(f); }}
        onPointerDown={e => { if (e.pointerType === 'touch' && input.typing && input.own) { input.typing = false; redraw(n => n + 1); } }} />
      <span className="flag" aria-hidden="true">!</span>
    </span>
  );

  const { slots, arrows } = slotsFor(draft), l = lines(z), small = step === 'gat' || step === 'regels', hints = hintsFor(z, step);
  const table = <TableView rows={z.rows} slots={slots} arrows={arrows} small={small} renderField={field} />;
  const fixed = (left: string, right: string) => <li key={left}><span><Text>{`${left} = ${right} ${z.unit}`}</Text></span></li>;
  const gapLine = z.hide === 'tussen'
    ? <li key="gat"><span><Text>{`${l.toOne.left} = ${l.toOne.sum.split(' ')[0]} :`}</Text></span> {field('gat', 'Het getal dat mist')} <span><Text>{`= ${l.toOne.result} ${z.unit}`}</Text></span></li>
    : <li key="gat"><span><Text>{`${l.toAsked.left} = ${l.toAsked.sum.split(' ')[0]} x`}</Text></span> {field('gat', 'Het getal dat mist')} <span><Text>{`= ${l.toAsked.result} ${z.unit}`}</Text></span></li>;
  const typedLines = {
    'kijk-naar-1': [<li key="g"><Text>{l.given}</Text></li>, fixed(l.toOne.left, `${l.toOne.sum} = ${l.toOne.result}`)],
    'kijk-verder': [<li key="g"><Text>{l.given}</Text></li>, fixed(l.toOne.left, `${l.toOne.sum} = ${l.toOne.result}`), fixed(l.toAsked.left, `${l.toAsked.sum} = ${l.toAsked.result}`)],
    gat: [<li key="g"><Text>{l.given}</Text></li>, ...(z.hide === 'tussen' ? [gapLine, fixed(l.toAsked.left, `${l.toAsked.sum} = ${l.toAsked.result}`)] : [fixed(l.toOne.left, `${l.toOne.sum} = ${l.toOne.result}`), gapLine])],
    regels: [<li key="g"><Text>{l.given}</Text></li>,
      ...(['regel1', 'regel2'] as const).map((f, i) => <li key={f} className="own"><label htmlFor={`f-${f}`}><Text>{`${i ? l.toAsked.left : l.toOne.left} =`}</Text></label>{field(f, `${i ? l.toAsked.left : l.toOne.left} is`)}</li>)],
  }[step as string];
  const options = step === 'waarom' ? random(z.seed).shuffle(whyOptions(z)) : step === 'schatting' ? ['meer', 'minder'].map(id => ({ id, text: `${id === 'meer' ? 'Meer' : 'Minder'} dan ${amount(z, numbers(z).b)}` })) : [];
  const story = <><p><Text>{z.text}</Text></p><p className="ask"><Text>{z.ask}</Text></p></>;
  const Icon = { goed: OkIcon, fout: BadIcon, hint: HintIcon, voorgedaan: HintIcon }[feedback?.type ?? 'hint'];

  return (
    <div className="ex">
      <header className="bar"><button className="link" onClick={onStop}><BackIcon />Stop</button><span className="where">{place}</span><button className="link" onClick={onExplain}>Uitleg</button></header>
      <div className="body">
        <section className="read" aria-label="Situatie">
          {story}
          <ol className="steps">{stepsOf(z).map((s, i) => (
            <li key={s} className={i === draft.step ? 'cur' : ''} aria-current={i === draft.step ? 'step' : undefined}>{i < draft.step ? <OkIcon /> : <span className="n">{i + 1}</span>}<span>{stepTitle(z, s)[0]}{i < draft.step && <span className="sr"> (klaar)</span>}</span></li>
          ))}</ol>
          <p className="aid">Je mag een rekenmachine gebruiken, net als op het examen.</p>
        </section>
        <main className="work">
          <p className="stepno">Stap {draft.step + 1} van {stepsOf(z).length}</p>
          <h1>{title}</h1>{step !== 'schatting' && <p className="help">{help}</p>}
          <div className={`${typedLines ? 'split' : ''} ${choice ? '' : 'see'}`}>
            {table}
            {typedLines && <ol className="lines" aria-label="Berekening">{typedLines}</ol>}
          </div>
          {choice && <div className="choices see" role="group" aria-label={title}>
            {step === 'waarom' && <p className="ask"><Text>{`Waarom staat ${slots.b.text} onder ${slots.a.text}?`}</Text></p>}
            {options.map(o => <button key={o.id} className={`btn quiet option ${wrong.length && draft.values[step] === o.id ? 'tried' : ''}`} onClick={() => judge({ ...draft, values: { ...draft.values, [step]: o.id } })}><Text>{o.text}</Text></button>)}
          </div>}
        </main>
      </div>
      <section className={`dock ${keysShown ? '' : 'nokeys'}`} aria-label="Invoer">
        <div className={`fb ${feedback ? { goed: 'ok', fout: 'bad', hint: 'hint', voorgedaan: 'hint' }[feedback.type] : ''}`} id="melding" role="status" hidden={!feedback}>
          {feedback && <><Icon /><div><b>{feedback.title}</b><Text>{feedback.text}</Text></div></>}
        </div>
        {typing && <p className="tip">Enter: volgend vak, en na het laatste vak controleren.</p>}
        {keysShown && <Keys mode={step === 'regels' ? 'regel' : 'tabel'} isArrow={current.startsWith('op')} onKey={press} />}
        <div className="acts">
          {typing && <button className="btn quiet" onClick={swapKeys} aria-label={keysShown ? 'Toetsenbord gebruiken in plaats van rekentoetsen' : 'Rekentoetsen tonen'}>{keysShown ? 'Abc' : '123'}</button>}
          {hints.length > 0 && <button className="btn quiet" onClick={askHint}>{hintFills(draft) ? 'Laat zien' : 'Hint'}</button>}
          {typing && <button className="btn" onClick={() => judge(draft)}>Controleer</button>}
          {watching && <button className="btn" onClick={forward}>Verder</button>}
        </div>
      </section>
    </div>
  );
}
