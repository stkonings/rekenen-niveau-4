import { useEffect, useRef, useState } from 'react';
import { CONCEPTS } from '../content/concepts';
import { Text } from './Text';

export function Explain({ onClose, back }: { onClose: () => void; back: string }) {
  const dialog = useRef<HTMLDialogElement>(null), [index, setIndex] = useState(0), [answer, setAnswer] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const c = CONCEPTS[index], following = (index + 1) % CONCEPTS.length;
  return (
    <dialog ref={dialog} aria-labelledby="uitleg" onClose={onClose}>
      <h2 id="uitleg">{c.title}</h2>
      <h3>Wat is het?</h3><p>{c.what}</p>
      <h3>Wanneer gebruik je het?</h3><p>{c.when}</p>
      <h3>Voorbeeld</h3><p><Text>{c.example.ask}</Text></p>
      <table className="mini"><tbody>{c.example.rows.map(r => <tr key={r[0]}><th scope="row">{r[0]}</th>{r.slice(1).map((v, i) => <td key={i} className={i === 1 ? 'one' : ''}>{v}</td>)}</tr>)}</tbody></table>
      {c.example.lines.map(l => <p className="sum-lines" key={l}><Text>{l}</Text></p>)}
      <h3>Let op</h3><p><Text>{c.care}</Text></p>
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
