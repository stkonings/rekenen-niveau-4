import type { Progress } from '../learning/progress';
import { SESSION_SIZE, thisWeek } from '../learning/progress';
import type { Draft } from '../learning/exercise';
import { BadIcon, OkIcon } from './icons';
import { TableView } from './TableView';
import { Text } from './Text';

export type SaveState = 'goed' | 'mislukt' | 'uit';
const LEVELS = { 1: 'je bekijkt een voorbeeld', 2: 'je vult één vakje in', 3: 'je vult de hele tabel in' };
const demo = { a: { text: '3' }, b: { text: '25,50' }, c: { text: '5' }, op1t: { text: ': 3' }, op1b: { text: ': 3' }, m: { text: '8,50' }, op2t: { text: 'x 5' }, op2b: { text: 'x 5' }, x: { text: '42,50' } };
const when = (iso: string, now: Date) => {
  const d = new Date(iso), day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), days = Math.round((day(now) - day(d)) / 864e5);
  const time = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');
  return `${days === 0 ? 'vandaag' : days === 1 ? 'gisteren' : d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' })} om ${time} uur`;
};

interface Props { progress: Progress; draft: Draft | null; done: number; save: SaveState; notes: { newer: number; unreadable: number }; now: Date; onStart: () => void; onExample: () => void; onExplain: () => void; onRetry: () => void }
export function Home({ progress: p, draft, done, save, notes, now, onStart, onExample, onExplain, onRetry }: Props) {
  const week = thisWeek(p, now), latest = p.attempts[p.attempts.length - 1], busy = !!draft || done > 0;
  return (
    <div className="start">
      <section className="intro">
        <div className="bar"><span>Rekenen niveau 4</span></div>
        <h1><span>Eerst naar 1.</span> <span>Dan naar wat je zoekt.</span></h1>
        <TableView rows={['kaartjes', 'prijs in €']} arrows={['done', 'done']} slots={demo} />
        <p className="cap"><Text>3 kaartjes kosten € 25,50. Eén kaartje kost € 8,50. Dus 5 kaartjes kosten € 42,50.</Text></p>
      </section>
      <main className="list">
        <div role="status">
          {save === 'goed' && <div className="sync"><OkIcon /><div><b>Je voortgang staat op dit apparaat</b><span>{latest ? `Laatste oefening: ${when(latest.at, now)}.` : 'Er is hier nog niet geoefend.'}</span></div></div>}
          {save !== 'goed' && <div className="sync warn"><BadIcon /><div><b>{save === 'uit' ? 'Er wordt niets bewaard' : 'Bewaren lukt nu niet'}</b><span>{save === 'uit' ? 'Je kunt oefenen, maar deze oefeningen tellen later niet mee.' : 'Laat de app open. Wat je net deed, staat nog in het geheugen.'}</span>
            <button className="link under" onClick={onRetry}>Opnieuw proberen</button></div></div>}
          {(notes.newer > 0 || notes.unreadable > 0) && <p className="note">{notes.newer > 0 ? 'Een deel van je voortgang komt uit een nieuwere versie van de app. Werk de app op dit apparaat bij.' : 'Een deel van je voortgang kan niet worden gelezen. Er is niets gewist.'}</p>}
        </div>
        <h2>Verhoudingstabel via 1</h2>
        <p className="state">{p.level === null ? 'Nieuw' : <>Aan het oefenen: {LEVELS[p.level]}</>}</p>
        <div className="go">
          <button className="btn big" onClick={onStart}>{draft ? 'Ga verder' : 'Start'}</button>
          <span className="count">{busy ? `Oefening ${Math.min(done + 1, SESSION_SIZE)} van ${SESSION_SIZE}` : `${SESSION_SIZE} oefeningen`}</span>
        </div>
        <p className="more"><button className="link under" onClick={onExplain}>Lees de uitleg</button>{!draft && p.level !== null && <button className="link under" onClick={onExample}>Bekijk een voorbeeld</button>}</p>
        {week.exercises > 0 && <p className="note">Deze week {week.sessions} keer geoefend, {week.exercises} {week.exercises === 1 ? 'oefening' : 'oefeningen'}.</p>}
        <p className="note"><b>Op het examen telt wat je typt.</b> Daarom hoort bij elke tabel ook je berekening. Een rekenmachine mag je altijd gebruiken.</p>
      </main>
    </div>
  );
}

export function Choice({ onPick, onBack }: { onPick: (value: '1' | '3') => void; onBack: () => void }) {
  return (
    <div className="page"><div>
      <button className="link" onClick={onBack}>Terug</button>
      <h1>Verhoudingstabel via 1</h1>
      <p>Hoe wil je beginnen?</p>
      <button className="btn quiet option" onClick={() => onPick('1')}><b>Eerst een voorbeeld</b><span>Je kijkt mee en vult daarna zelf één vakje in.</span></button>
      <button className="btn quiet option" onClick={() => onPick('3')}><b>Zelf proberen</b><span>Je vult meteen de hele tabel in. Gaat het mis, dan krijg je meer hulp.</span></button>
    </div></div>
  );
}

export function End({ fact, count, save, onHome, onMore, onRetry }: { fact: string; count: number; save: SaveState; onHome: () => void; onMore: () => void; onRetry: () => void }) {
  return (
    <div className="page"><div>
      <h1>{count} oefeningen gedaan</h1>
      <p>{fact}</p>
      <div role="status">{save === 'goed' ? <p className="note">Je voortgang is bewaard op dit apparaat. Je kunt de app sluiten.</p> : save === 'uit' ? <p className="note">Deze oefeningen zijn niet bewaard.</p>
        : <p className="note"><b>Nog niet bewaard.</b> Laat de app open. <button className="link under" onClick={onRetry}>Opnieuw proberen</button></p>}</div>
      <div className="go"><button className="btn" onClick={onHome}>Naar het begin</button><button className="btn quiet" onClick={onMore}>Nog {SESSION_SIZE} oefeningen</button></div>
    </div></div>
  );
}
