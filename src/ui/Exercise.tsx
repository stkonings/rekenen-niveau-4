import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { nl } from '../core/q';
import { tidyOperation } from '../core/number';
import { amount, count, lines, numbers, type TableQuestion } from '../content/tables';
import { rowOptions, whyOptions } from '../scoring/table';
import { check, fieldsOf, hint, hintFills, hintsFor, isChoice, isDone, isOptional, isReading, next, responseOf, solution, stepOf, stepsOf, type Draft, type Feedback, type Field, type StepId } from '../learning/exercise';
import { random } from '../core/random';
import { BackIcon, BadIcon, BulbIcon, CloseIcon, DigitsIcon, DownIcon, HintIcon, LettersIcon, OkIcon, UpIcon } from './icons';
import { Keys } from './Keys';
import { inTint, Picture, Route } from './Picture';
import { TableView, type TableSlots } from './TableView';
import { Text } from './Text';

type Input = HTMLInputElement | HTMLTextAreaElement;

/** The number keys step aside as soon as a real keyboard is used and return on touch. Kept while the app is open. */
const input = {
  own: true,                                                                       // false: the device's own on-screen keyboard was chosen
  typing: typeof matchMedia === 'function' && !matchMedia('(any-pointer: coarse)').matches,
  pinned: false,                                                                   // the keys were asked for, so typing does not hide them
  numpadTold: false,
};

export function stepTitle(z: TableQuestion, step: StepId): [title: string, help: string] {
  const v = numbers(z), long = z.endless ? ' Neem bij een lang getal minstens vier cijfers achter de komma.' : '';
  switch (step) {
    case 'waarom': return ['Kijk naar de tabel', 'De getallen uit de tekst staan er al in.'];
    case 'kijk-naar-1': return ['Eerst naar 1', `Je deelt boven en onder door ${nl(v.a)}. Dan weet je wat bij 1 ${z.one} hoort.`];
    case 'kijk-verder': return ['Dan naar wat je zoekt', `Je doet boven en onder keer ${nl(v.c)}. Je begint bij de 1.`];
    case 'vak': return ['Vul het lege vak in', z.hide === 'tussen' ? `Wat hoort bij 1 ${z.one}? Kijk naar de pijl.` : 'Reken verder vanaf de 1. Kijk naar de pijl.'];
    case 'gat': return ['Maak de regel af', 'Elke stap in de tabel krijgt een eigen regel. Welk getal mist er?'];
    case 'schatting': return ['Schat het eindantwoord', 'De tussenstap komt hierna.'];
    case 'naar-1': return [`Reken terug naar 1 ${z.one}`, z.endless ? 'Wat je boven doet, doe je onder ook. Krijg je een lang getal? Typ dan minstens vier cijfers achter de komma.' : 'Wat je boven doet, doe je onder ook.'];
    case 'verder': return [`Reken door naar ${count(z, v.c)}`, z.endless ? 'Begin bij de 1. Reken met minstens vier cijfers achter de komma. Rond alleen het antwoord af, op hele centen.' : 'Begin bij de 1. Doe boven en onder weer hetzelfde.'];
    case 'regels': return ['Schrijf je berekening op', `Typ achter elk =-teken de som en de uitkomst.${long}`];
    case 'rijen': return ['Wat zet je in de tabel?', 'Kies de twee soorten getallen die je nodig hebt. Er staat ook een getal in de tekst dat je niet nodig hebt.'];
    case 'opzetten': return ['Zet de getallen in de tabel', 'Tik op de getallen in de tekst. Zet links onder elkaar wat bij elkaar hoort. Rechtsboven komt het getal waar de vraag over gaat.'];
    case 'opschrijven': return ['Schrijf je berekening op', `Zet elke stap op een eigen regel, met de som en de uitkomst. Woorden mogen, maar hoeven niet.${long}`];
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
  // In the example (level 1) both steps are shown; from level 3 she fills them in, and at level 4 also the numbers from the text.
  const first = level === 4 ? 2 : 1, second = first + 1, own = (f: Field) => (level === 4 ? { text: d.values[f] } : done(f));
  const part = (n: number, f: Field) => (at < n ? {} : at === n && level >= 3 ? open(f) : f.startsWith('op') ? own(f) : done(f)), arrow = (n: number) => (at < n ? 'todo' : at === n ? 'now' : 'done');
  return {
    slots: { ...(level === 4 && at < 2 ? (at ? { a: open('a'), b: open('b'), c: open('c') } : { a: {}, b: {}, c: {} }) : given), op1t: part(first, 'op1t'), op1b: part(first, 'op1b'), m: part(first, 'm'), op2t: part(second, 'op2t'), op2b: part(second, 'op2b'), x: at < second ? { text: '?' } : part(second, 'x') },
    arrows: [arrow(first), arrow(second)],
  };
}

/** A tapped number travels to its cell, so that she sees where it went. */
function fly(from: HTMLElement, to: HTMLElement | null) {
  if (!to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), ghost = document.createElement('span');
  ghost.className = 'ghost'; ghost.textContent = from.textContent; ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
  document.body.append(ghost);
  const move = ghost.animate([{ opacity: 1 }, { opacity: 1, offset: .8 }, { transform: `translate(${(b.left + b.right - a.left - a.right) / 2}px, ${(b.top + b.bottom - a.top - a.bottom) / 2}px)`, opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.3,.7,.3,1)' });
  move.onfinish = move.oncancel = () => ghost.remove();
}

interface Props { draft: Draft; place: string; done?: number; onChange: (d: Draft) => void; onDone: (d: Draft, last: Feedback | null) => void; onStop: () => void; onExplain: () => void; covered: boolean }

export function Exercise({ draft, place, done = 0, onChange, onDone, onStop, onExplain, covered }: Props) {
  const z = draft.question, step = stepOf(draft)!, fields = fieldsOf(z, step), [title, help] = stepTitle(z, step);
  const [feedback, setFeedback] = useState<Feedback | null>(null), [wrong, setWrong] = useState<Field[]>([]);
  const [current, setCurrent] = useState<Field>(fields[0]), [, redraw] = useState(0);
  const [fresh, setFresh] = useState<number[]>([]), [typed, setTyped] = useState(false), [peek, setPeek] = useState(false);   // what was just done, typed since the last message, text open
  const last = useRef<Input | null>(null), pressed = useRef(Date.now());
  /** A second tap at once, or a key held down, is not a second try. */
  const again = () => { const soon = Date.now() - pressed.current < 400; pressed.current = Date.now(); return soon && !typed; };
  const reading = isReading(draft), choice = isChoice(step), watching = !fields.length, typing = !reading && !choice && !watching;
  const keysShown = typing && input.own && !input.typing && (step !== 'opzetten' || input.pinned);   // there she taps the numbers in the text

  const focus = (f: Field | undefined, select = false, whole = true) => {
    const el = f && (document.getElementById(`f-${f}`) as Input | null);
    if (!el) return;
    el.focus({ preventScroll: true });
    // A whole calculation is not selected, or it would vanish with the next key.
    if (select && el.tagName === 'INPUT') el.select(); else el.setSelectionRange(el.value.length, el.value.length);
    // The whole table or all lines if they fit, and the field itself in any case. At the start of a step the question stays in view as far as possible.
    for (const box of [whole ? el.closest('.vt, .lines, .paper') : null, el]) box?.scrollIntoView({ block: 'nearest' });
  };
  useLayoutEffect(() => {
    for (const box of document.querySelectorAll('.body, .work')) box.scrollTo(0, 0);
    setPeek(false);
    if (typing) focus(fields.find(f => !draft.values[f] && !isOptional(z, f)) ?? fields[0], false, false);
    else document.querySelector<HTMLElement>('.head h1')?.focus({ preventScroll: true });       // otherwise the keyboard starts at the top of the page again
  }, [draft.id, step, reading]);
  useEffect(() => { if (!covered && typing) focus(last.current?.dataset.k as Field | undefined); }, [covered]);
  // A message makes the space above it smaller. The table stays in view if it fits, and the cell she is in always does.
  useEffect(() => { if (feedback) for (const el of [document.querySelector('.see'), typing ? last.current : null]) el?.scrollIntoView({ block: 'nearest' }); }, [feedback]);

  const set = (f: Field, value: string) => { onChange({ ...draft, values: { ...draft.values, [f]: value } }); if (wrong.includes(f)) setWrong(wrong.filter(w => w !== f)); };
  const change = (f: Field, raw: string) => { setTyped(true); set(f, f.startsWith('op') ? tidyOperation(raw, draft.values[f] ?? '') : f.startsWith('regel') || f === 'werk' ? raw : raw.replace(/[^\d.,…]/g, '')); };

  const judge = (d: Draft) => {
    if (again()) return;
    const r = check(d, new Date().toISOString());
    setFeedback(r.feedback); setWrong(r.wrong); setTyped(false); setPeek(false);
    if (r.draft.step !== d.step) setFresh(step === 'naar-1' || (step === 'vak' && z.hide === 'tussen') ? [1] : step === 'verder' || step === 'vak' ? [2] : []);
    if (isDone(r.draft)) return onDone(r.draft, r.feedback);
    onChange(r.draft);
    if (r.at) focus(r.at, true);
  };
  const begin = () => { if (!again()) onChange({ ...draft, read: true }); };
  const forward = () => { if (again()) return; setFeedback(null); const d = next(draft); if (isDone(d)) onDone(d, null); else onChange(d); };
  const askHint = () => { if (again()) return; const r = hint(draft); setFeedback(r.feedback); setWrong([]); setTyped(false); onChange(r.draft); focus(last.current?.dataset.k as Field | undefined); };
  const nextField = () => {
    const f = last.current?.dataset.k as Field, rest = fields.slice(fields.indexOf(f) + 1), to = isOptional(z, f) ? rest[0] : rest.find(x => !isOptional(z, x));
    if (to) focus(to, true); else judge(draft);
  };

  /** A tapped number goes into the current cell, and the next empty or wrong cell gets its turn.
   *  With the Tab key she passes all cells on the way to a number, so then the first open cell is meant. */
  const fillIn = (value: string, from: HTMLElement, byKey: boolean) => {
    const open = (x: Field) => !draft.values[x] || wrong.includes(x);
    const f = (byKey && fields.find(open)) || ((fields as string[]).includes(last.current?.dataset.k ?? '') ? last.current!.dataset.k as Field : fields[0]);
    fly(from, document.getElementById(`f-${f}`));
    set(f, value); focus(fields.find(x => x !== f && open(x)) ?? f);
  };
  const insert = (el: Input, text: string) => { el.setRangeText(text, el.selectionStart ?? 0, el.selectionEnd ?? 0, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const press = (key: string): void => {
    const el = last.current;
    setPeek(false);
    if (key === 'next') return el?.dataset.k === 'werk' ? press('\n') : nextField();
    if (!el?.isConnected) return;
    if (document.activeElement !== el) el.focus({ preventScroll: true });
    const from = el.selectionStart ?? 0, to = el.selectionEnd ?? 0, before = el.value.slice(0, from), line = /^(regel|werk)/.test(el.dataset.k!);
    if (key === 'del') {
      if (from === to && !from) return;
      el.setSelectionRange(from - (from < to ? 0 : /\.\.\.$/.test(before) || (line && / [:x+=-] $/.test(before)) ? 3 : 1), to);
      return insert(el, '');
    }
    if (line && /^[:x+=-]$/.test(key)) return insert(el, (/(^|\s)$/.test(before) ? '' : ' ') + key + ' ');
    insert(el, key);
  };
  const onKeyDown = (e: KeyboardEvent<Input>) => {
    if (peek) setPeek(false);
    if (e.key === 'Enter' && e.repeat) return e.preventDefault();
    // With the own keys on screen no software keyboard is open, so this is a real keyboard.
    if (keysShown && !input.pinned && !/^(Unidentified|Shift|Control|Alt|AltGraph|Meta)$/.test(e.key)) { input.typing = true; redraw(n => n + 1); }
    // The decimal key on the numeric keypad gives a point or a comma, depending on the keyboard setting.
    if (e.code === 'NumpadDecimal' && e.key === '.') {
      e.preventDefault(); insert(e.currentTarget, ',');
      if (!input.numpadTold) { input.numpadTold = true; setFeedback({ type: 'hint', title: 'Let op de komma', text: 'De punt op het cijferblok wordt hier een komma. Kijk op het examen goed wat er op je scherm komt.' }); }
    } else if (e.key === 'Enter' && e.currentTarget.dataset.k !== 'werk') { e.preventDefault(); nextField(); }
  };
  const swapKeys = () => {
    if (keysShown) { input.own = false; input.pinned = false; } else { input.own = input.pinned = true; input.typing = false; }
    const f = last.current?.dataset.k as Field | undefined;
    last.current?.blur();                                                          // blur first, so a tablet swaps its keyboard
    redraw(n => n + 1); setTimeout(() => focus(f));
  };

  const onTouch = (e: PointerEvent) => { if (e.pointerType === 'touch' && input.typing && input.own) { input.typing = false; redraw(n => n + 1); } };
  const field = (f: Field, label: string): ReactNode => (
    <span className="hold">
      <input className="fld" id={`f-${f}`} data-k={f} aria-label={label} aria-describedby="melding" aria-invalid={wrong.includes(f)} autoComplete="off" autoCapitalize="off" spellCheck={false}
        enterKeyHint="next" placeholder={isOptional(z, f) ? 'mag leeg' : undefined} inputMode={input.own ? 'none' : f.startsWith('op') || f.startsWith('regel') ? 'text' : 'decimal'} value={draft.values[f] ?? ''}
        onChange={e => change(f, e.target.value)} onKeyDown={onKeyDown} onFocus={e => { last.current = e.target; setCurrent(f); }}
        onPointerDown={onTouch} />
      <span className="flag" aria-hidden="true">!</span>
    </span>
  );

  /** An empty box, as on the exam. It grows with her lines. */
  const paper = (
    <textarea className="paper" id="f-werk" data-k="werk" aria-label="Je berekening" aria-describedby="melding" aria-invalid={wrong.includes('werk')} autoComplete="off" autoCapitalize="off" spellCheck={false}
      rows={Math.max(3, (draft.values.werk ?? '').split('\n').length)} inputMode={input.own ? 'none' : 'text'} value={draft.values.werk ?? ''}
      onChange={e => change('werk', e.target.value)} onKeyDown={onKeyDown} onFocus={e => { last.current = e.target; setCurrent('werk'); }} onPointerDown={onTouch} />
  );

  /** At this step every number in the text can be tapped, also the one that is not needed. */
  const tappable = (s: string): ReactNode => s.split(/(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)/).map((x, i) => {
    const used = i % 2 && fields.some(f => draft.values[f] === x);
    return i % 2 ? <button key={i} type="button" className={`num ${used ? 'used' : ''}`} aria-label={used ? `${x}, staat in de tabel` : undefined} onMouseDown={e => e.preventDefault()} onClick={e => fillIn(x, e.currentTarget, e.detail === 0)}>{x}</button> : x;
  });

  const { slots, arrows } = slotsFor(draft), l = lines(z), small = step === 'gat' || step === 'regels' || step === 'opschrijven', hints = hintsFor(z, step);
  const table = step !== 'rijen' && <TableView rows={z.rows} slots={slots} arrows={arrows} small={small} plain={step === 'opzetten' || step === 'schatting'} goal={step === 'schatting'} fresh={step === 'kijk-naar-1' ? [1] : step === 'kijk-verder' ? [2] : fresh} renderField={field} />;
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
  const options = step === 'waarom' ? random(z.seed).shuffle(whyOptions(z)) : step === 'rijen' ? random(z.seed).shuffle(rowOptions(z)) : step === 'schatting' ? ['meer', 'minder'].map(id => ({ id, text: `${id === 'meer' ? 'Meer' : 'Minder'} dan ${amount(z, numbers(z).b)}` })) : [];
  const told = (s: string) => (step === 'opzetten' && !reading ? tappable(s) : <Text>{s}</Text>), story = <><p>{told(z.text)}</p><p className="ask">{told(z.ask)}</p></>;
  const Icon = { goed: OkIcon, fout: BadIcon, hint: HintIcon, voorgedaan: HintIcon }[feedback?.type ?? 'hint'];

  // Where she reads the text for the first time or needs its numbers, it stays open. After that it folds away on a small screen, one tap from the table.
  const folded = draft.step > 0 && !choice && step !== 'opzetten';
  const turn = step === 'opzetten' && (['a', 'b', 'c'] as const).every(f => draft.values[f]) && !wrong.length ? null : { a: [z.rows[0], 'linksboven'], b: [z.rows[1], 'linksonder'], c: [z.rows[0], 'rechtsboven'] }[current as 'a'];

  if (reading) return (
    <div className="ex reading" style={inTint(z.contextId)}>
      <header className="bar"><button className="link" onClick={onStop}><BackIcon />Stop</button><span className="where"><Route small done={done} />{place}</span><button className="link" onClick={onExplain}>Uitleg</button></header>
      <div className="body">
        <section className="read" aria-label="Situatie"><Picture id={z.contextId} /><div className="story">{story}</div></section>
        <main className="work"><div className="head"><h1 tabIndex={-1}>Lees eerst de tekst</h1></div><p className="help">Wat weet je al? En wat wil je weten?</p></main>
      </div>
      <section className="dock nokeys" aria-label="Invoer"><div className="acts"><button className="btn" onClick={begin}>Ik heb het gelezen</button></div></section>
    </div>
  );
  return (
    <div className={`ex ${folded ? 'folded' : ''} ${feedback?.type === 'goed' ? 'right' : feedback?.type === 'voorgedaan' ? 'explained' : ''}`} style={inTint(z.contextId)}>
      <header className="bar"><button className="link" onClick={onStop}><BackIcon />Stop</button><span className="where"><Route small done={done} />{place}</span><button className="link" onClick={onExplain}>Uitleg</button></header>
      {folded && <button className="peek" aria-expanded={peek} aria-controls="verhaal" onMouseDown={e => e.preventDefault()} onClick={() => setPeek(!peek)}>{peek ? <><CloseIcon />Sluiten</> : <><Picture id={z.contextId} />Tekst</>}</button>}
      <div className="body">
        <section className={`read ${peek ? 'open' : ''}`} id="verhaal" aria-label="Situatie">
          <Picture id={z.contextId} />
          <div className="story">{story}</div>
          <ol className="steps">{stepsOf(z).map((s, i) => (
            <li key={s} className={i === draft.step ? 'cur' : ''} aria-current={i === draft.step ? 'step' : undefined}>{i < draft.step ? <OkIcon /> : <span className="n">{i + 1}</span>}<span>{stepTitle(z, s)[0]}{i < draft.step && <span className="sr"> (klaar)</span>}</span></li>
          ))}</ol>
          <p className="aid">Je mag een rekenmachine gebruiken, net als op het examen.</p>
        </section>
        <main className="work" onPointerDown={() => setPeek(false)}>
          <div className="head" key={step}><p className="stepno">Stap {draft.step + 1} van {stepsOf(z).length}</p><h1 tabIndex={-1}>{title}</h1></div>
          <p className="help">{help}</p>
          {step === 'opzetten' && <p className="turn">{turn ? <>Nu: <b>{turn[0]}</b>, {turn[1]}</> : 'De vakken zijn vol. Kies nu Controleer.'}</p>}
          <div className={`${typedLines || step === 'opschrijven' ? 'split' : ''} ${choice ? '' : 'see'}`}>
            {table}
            {typedLines && <ol className="lines" aria-label="Berekening">{typedLines}</ol>}
            {step === 'opschrijven' && paper}
          </div>
          {choice && <div className="choices see" role="group" aria-label={title}>
            {step === 'waarom' && <p className="ask"><Text>{`Waarom staat ${slots.b.text} onder ${slots.a.text}?`}</Text></p>}
            {step === 'schatting' && <p className="ask"><Text>{`Hoort er bij ${count(z, numbers(z).c)} meer of minder dan ${amount(z, numbers(z).b)}?`}</Text></p>}
            {options.map(o => <button key={o.id} className={`btn quiet option ${responseOf(draft, step)?.tries.some(t => !t.right && t.raw[step] === o.id) ? 'tried' : ''}`} onClick={() => judge({ ...draft, values: { ...draft.values, [step]: o.id } })}>{o.id === 'meer' ? <UpIcon /> : o.id === 'minder' ? <DownIcon /> : null}<Text>{o.text}</Text></button>)}
          </div>}
        </main>
      </div>
      <section className={`dock ${keysShown ? '' : 'nokeys'}`} aria-label="Invoer">
        <div className={`fb ${feedback ? { goed: 'ok', fout: 'bad', hint: 'hint', voorgedaan: 'hint' }[feedback.type] : ''} ${typed && feedback?.type === 'goed' ? 'old' : ''}`} id="melding" role="status" hidden={!feedback}>
          {feedback && <><Icon /><div><b>{feedback.title}</b>{feedback.points && <ul>{feedback.points.map(([about, text]) => <li key={about}><strong>{about}:</strong> <Text>{text}</Text></li>)}</ul>}<Text>{feedback.text}</Text></div></>}
        </div>
        {typing && <p className="tip">{step === 'opschrijven' ? 'Enter: nieuwe regel.' : 'Enter: volgend vak, en na het laatste vak controleren.'}</p>}
        {keysShown && <Keys mode={step === 'regels' || step === 'opschrijven' ? 'regel' : 'tabel'} isArrow={current.startsWith('op')} onKey={press} />}
        <div className="acts">
          {typing && <button className="btn quiet tool" onClick={swapKeys} aria-label={keysShown ? 'Toetsenbord gebruiken in plaats van rekentoetsen' : 'Rekentoetsen tonen'}>{keysShown ? <><LettersIcon />Letters</> : <><DigitsIcon />Cijfers</>}</button>}
          {hints.length > 0 && <button className="btn quiet tool" onClick={askHint}><BulbIcon />{hintFills(draft) ? 'Laat zien' : 'Hint'}</button>}
          {typing && <button className="btn" onClick={() => judge(draft)}>Controleer</button>}
          {watching && <button className="btn" onClick={forward}>Verder</button>}
        </div>
      </section>
    </div>
  );
}
