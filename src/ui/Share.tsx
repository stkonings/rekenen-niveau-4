import { useEffect, useMemo, useRef, useState } from 'react';
import { pairingLink, readPairing } from '../core/pairing';
import { qr } from '../core/qr';
import { BackIcon, BadIcon, OkIcon } from './icons';
import type { PairingProblem, ShareState } from './useSharing';

const PROBLEM: Record<PairingProblem, string> = {
  onleesbaar: 'Dit is geen koppelcode. Kopieer de hele code en plak hem hier.',
  bestaat: 'Er wordt al gedeeld. Plak de koppelcode van het apparaat dat al deelt, niet de toegangssleutel.',
  sleutel: 'Deze koppelcode past niet bij de voortgang die al gedeeld is. Kopieer de code opnieuw van het apparaat dat al deelt.',
  toegang: 'De toegang wordt geweigerd. De toegangssleutel is verlopen of ingetrokken, of hoort bij een andere opslag.',
  offline: 'Er is geen verbinding. Controleer het internet en probeer het opnieuw.',
  storing: 'Het lukt nu niet. Probeer het over een paar minuten opnieuw.',
  opslag: 'De koppeling kan niet worden bewaard op dit apparaat. Sluit de app, open hem opnieuw en probeer het nog een keer.',
};
const LINKED = 'Dit apparaat is gekoppeld';
const STATUS: Record<Exclude<ShareState, 'uit'>, [title: string, more: string]> = {
  bezig: [LINKED, 'Even bijwerken.'],
  goed: [LINKED, 'Alles is bijgewerkt.'],
  offline: [LINKED, 'Er is geen internet. Delen gaat vanzelf verder zodra er weer verbinding is.'],
  storing: [LINKED, 'Bijwerken lukt nu niet. De app probeert het later opnieuw.'],
  toegang: ['De toegang wordt geweigerd', 'Je voortgang staat wel op dit apparaat. Plak hieronder een nieuwe koppelcode of toegangssleutel.'],
  sleutel: ['Een deel past niet bij deze koppelcode', 'Er is niets gewist. Plak hieronder de code van een apparaat dat wel goed deelt.'],
};

/** Dark modules as one path, with the light edge of four modules that a camera needs. */
function QrCode({ text }: { text: string }) {
  const rows = useMemo(() => qr(text), [text]), n = rows.length + 8;
  const d = rows.flatMap((row, r) => row.flatMap((dark, c) => (dark && !row[c - 1] ? [`M${c + 4} ${r + 4}h${(row.indexOf(false, c) < 0 ? row.length : row.indexOf(false, c)) - c}v1H${c + 4}z`] : []))).join('');
  return <svg className="qr" viewBox={`0 0 ${n} ${n}`} role="img" aria-label="QR-code om een apparaat te koppelen" shapeRendering="crispEdges"><path d={`M0 0h${n}v${n}H0z`} fill="#fff" /><path d={d} fill="#000" /></svg>;
}

/** `offer`: the code from a scanned QR code that waits for her answer. `empty`: nothing has been practised in this browser yet. */
interface Props { offer?: string | null; onAnswer?: () => void; empty?: boolean; state: ShareState; code: () => string; onConnect: (text: string) => Promise<PairingProblem | null>; onSync: () => void; onStop: () => Promise<void>; onBack: () => void }
export function Share({ offer = null, onAnswer, empty, state, code, onConnect, onSync, onStop, onBack }: Props) {
  const [text, setText] = useState(''), [problem, setProblem] = useState<PairingProblem | null>(null), [waiting, setWaiting] = useState(false);
  const [shown, setShown] = useState(''), [copied, setCopied] = useState(false), [stopping, setStopping] = useState(false), [scan, setScan] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null), on = state !== 'uit', broken = state === 'toegang' || state === 'sleutel';
  const asked = offer !== null && (broken || offer !== code());                   // scanning the code of this device itself changes nothing
  useEffect(() => { heading.current?.focus(); }, [on, asked]);
  useEffect(() => { setProblem(null); }, [offer]);

  const connect = async (given: string) => {
    setWaiting(true); setProblem(null);
    const p = await onConnect(given);
    setWaiting(false); setProblem(p);
    if (!p) { setText(''); setShown(''); setCopied(false); setScan(false); onAnswer?.(); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(code()); setCopied(true); } catch { setShown(code()); } };

  const copying = <>
    <button className="btn quiet" onClick={() => void copy()}>Kopieer de koppelcode</button>
    <div role="status">{copied && <p>De code is gekopieerd.</p>}</div>
    {shown && <><p>Kopiëren lukt hier niet vanzelf. Selecteer de code en kopieer hem.</p><textarea aria-label="Koppelcode van dit apparaat" rows={5} readOnly value={shown} onFocus={e => e.target.select()} /></>}
  </>;
  const form = (
    <form onSubmit={e => { e.preventDefault(); if (!waiting) void connect(text); }}>
      <label htmlFor="koppelcode">Koppelcode</label>
      <textarea id="koppelcode" rows={4} value={text} onChange={e => setText(e.target.value)} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-invalid={!!problem} aria-describedby="koppelmelding" />
      <div id="koppelmelding" role="alert">{problem && <p className="wrong"><BadIcon /><span>{PROBLEM[problem]}</span></p>}</div>
      <button className="btn" type="submit" disabled={waiting || !text.trim()}>{waiting ? 'Even controleren' : 'Koppelen'}</button>
    </form>
  );
  if (asked && !readPairing(offer)?.key) return (
    <div className="page"><div>
      <h1 ref={heading} tabIndex={-1}>De QR-code is niet compleet</h1>
      <p>Er is niets veranderd. Scan de code opnieuw.</p>
      <div className="go"><button className="btn" onClick={onBack}>Sluiten</button></div>
    </div></div>
  );
  if (asked) return (
    <div className="page"><div>
      <h1 ref={heading} tabIndex={-1}>Dit apparaat koppelen?</h1>
      <p>Je voortgang is daarna op al je gekoppelde apparaten hetzelfde. {empty ? '' : 'Wat je hier al hebt geoefend, blijft bewaard.'}</p>
      {empty && !on && <p className="note">Hier heb je nog niet geoefend. Klopt dat niet? Open dan de app zoals je altijd doet en plak de koppelcode daar.</p>}
      <div role="alert">{problem && <p className="wrong"><BadIcon /><span>{PROBLEM[problem]}</span></p>}</div>
      <div className="go"><button className="btn" disabled={waiting} onClick={() => void connect(offer)}>{waiting ? 'Even controleren' : problem ? 'Opnieuw proberen' : 'Koppelen'}</button><button className="btn quiet" disabled={waiting} onClick={onBack}>Niet nu</button></div>
    </div></div>
  );
  return (
    <div className="page"><div>
      <button className="link" onClick={onBack}><BackIcon />Terug</button>
      <h1 ref={heading} tabIndex={-1}>{broken ? 'Delen lukt niet goed' : on ? 'Delen staat aan' : 'Delen met je andere apparaten'}</h1>
      {!on && <>
        <p>Oefen op je telefoon en ga verder op je tablet. Je voortgang is dan op elk apparaat hetzelfde.</p>
        <ol className="todo">
          <li>Open de app op het apparaat dat al deelt. Kies daar ‘Delen tussen apparaten’ en dan ‘Laat de QR-code zien’.</li>
          <li>Open op dit apparaat de camera en richt hem op de QR-code.</li>
          <li>Tik op de link die verschijnt en kies ‘Koppelen’.</li>
        </ol>
        <h2>Lukt scannen niet?</h2>
        <p>Kopieer op het andere apparaat de koppelcode en plak hem hier.</p>
        {form}
      </>}
      {on && <>
        <div role="status" className={`sync${broken ? ' warn' : ''}`}>{broken ? <BadIcon /> : <OkIcon />}<div><b>{STATUS[state][0]}</b><span>{STATUS[state][1]}</span></div></div>
        {broken && form}
        {!broken && <>
          <button className="link under" onClick={onSync} disabled={state === 'bezig'}>Nu bijwerken</button>
          <h2>Nog een apparaat koppelen</h2>
          {scan ? <>
            <QrCode text={pairingLink(location.href, code())} />
            <ol className="todo"><li>Open op het andere apparaat de camera en richt hem op deze code.</li><li>Tik op de link die verschijnt.</li><li>Kies ‘Koppelen’.</li></ol>
            <button className="link under" onClick={() => setScan(false)}>Verberg de QR-code</button>
          </> : <button className="btn" onClick={() => setScan(true)}>Laat de QR-code zien</button>}
          <p>Laat de code aan niemand anders zien. Wie hem heeft, kan je voortgang lezen en veranderen.</p>
          {!stopping && <><p>Lukt scannen niet? Kopieer dan de koppelcode en plak hem in de app op het andere apparaat.</p>{copying}</>}
          <p className="note">Een oefening die je nog niet af hebt, blijft op het apparaat waar je begon.</p>
        </>}
        {!stopping && <button className="link under" onClick={() => setStopping(true)}>Stop met delen op dit apparaat</button>}
        {stopping && <div className="ask-stop">
          <p><b>Stoppen op dit apparaat?</b> Je voortgang blijft hier staan. Bewaar eerst de koppelcode als dit het enige apparaat is dat deelt. Zonder die code kan niemand de gedeelde voortgang nog openen.</p>
          {copying}
          <div className="go"><button className="btn" onClick={() => { setStopping(false); setScan(false); onAnswer?.(); void onStop(); }}>Stoppen met delen</button><button className="btn quiet" onClick={() => setStopping(false)}>Blijven delen</button></div>
        </div>}
      </>}
    </div></div>
  );
}
