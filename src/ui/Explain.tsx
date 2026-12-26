import { useEffect, useRef, useState } from 'react';
import { CONCEPTS } from '../content/concepts';
import { BookIcon, CloseIcon } from './icons';
import { TableView } from './TableView';
import { Text } from './Text';

export function Explain({ onClose, back }: { onClose: () => void; back: string }) {
  const dialog = useRef<HTMLDialogElement>(null), [index, setIndex] = useState(0), [answer, setAnswer] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const c = CONCEPTS[index], following = (index + 1) % CONCEPTS.length, [[top, a, , to], [low, b, m, x]] = c.example.rows, cell = (text: string) => ({ text });
  return (
    <dialog ref={dialog} aria-labelledby="uitleg" onClose={onClose}>
      <header><BookIcon /><h2 id="uitleg">{c.title}</h2><button className="link" aria-label="Sluiten" onClick={() => dialog.current?.close()}><CloseIcon /></button></header>
      <h3>Wat is het?</h3><p>{c.what}</p>
      <h3>Wanneer gebruik je het?</h3><p>{c.when}</p>
      <h3>Voorbeeld</h3><p><Text>{c.example.ask}</Text></p>
      <TableView key={c.id} rows={[top, low]} small arrows={['done', 'done']} fresh={[1, 2]} slots={{ a: cell(a), b: cell(b), c: cell(to), op1t: cell(`: ${a}`), op1b: cell(`: ${a}`), m: cell(m), op2t: cell(`x ${to}`), op2b: cell(`x ${to}`), x: cell(x) }} />
      {c.example.lines.map(l => <p className="sum-lines" key={l}><Text>{l}</Text></p>)}
      <div className="care"><h3>Let op</h3><p><Text>{c.care}</Text></p></div>
      <h3>Probeer zelf</h3><p><Text>{c.tryIt.ask}</Text></p>
      {answer
        ? <><p className="sum-lines"><Text>{`Antwoord: ${c.tryIt.answer}`}</Text></p>{c.tryIt.lines.map(l => <p key={l}><Text>{l}</Text></p>)}</>
        : <button className="link under" onClick={() => setAnswer(true)}>Bekijk het antwoord</button>}
      <div className="go">
        <button className="btn" onClick={() => dialog.current?.close()}>{back}</button>
        <button className="btn quiet" onClick={() => { setIndex(following); setAnswer(false); dialog.current?.scrollTo(0, 0); }}>{CONCEPTS[following].title}</button>
      </div>
    </dialog>
  );
}
