import { useRef } from 'react';
import type { Level } from '../content/tables';
import type { Progress } from '../learning/progress';
import { SESSION_SIZE, thisWeek } from '../learning/progress';
import type { Draft } from '../learning/exercise';
import { BackIcon, BadIcon, BookIcon, DevicesIcon, EyeIcon, LevelIcon, NextIcon, OkIcon } from './icons';
import { Picture, Route } from './Picture';
import { TableView } from './TableView';
import { Text } from './Text';
import type { ShareState } from './useSharing';

export type SaveState = 'goed' | 'mislukt' | 'uit';
const LEVELS = { 1: 'je bekijkt een voorbeeld', 2: 'je vult één vak in', 3: 'je vult de hele tabel in', 4: 'je maakt zelf de tabel bij een tekst' };
/** What the start screen says about saving and sharing. Practising always goes on, so only a refused access is a warning. */
const SHARED: Record<ShareState, [title: string, more: string]> = {
  uit: ['Je voortgang staat op dit apparaat', ''],
  bezig: ['Je voortgang wordt bijgewerkt', ''],
  goed: ['Je voortgang is gedeeld', ''],
  offline: ['Je voortgang staat op dit apparaat', ' Delen gaat verder zodra er internet is.'],
  storing: ['Je voortgang staat op dit apparaat', ' Delen lukt nu niet. De app probeert het later opnieuw.'],
  toegang: ['Delen lukt niet meer', ' Je voortgang staat wel op dit apparaat.'],
  sleutel: ['Delen lukt niet helemaal', ' Je voortgang staat wel op dit apparaat.'],
};
const demo = { a: { text: '3' }, b: { text: '25,50' }, c: { text: '5' }, op1t: { text: ': 3' }, op1b: { text: ': 3' }, m: { text: '8,50' }, op2t: { text: 'x 5' }, op2b: { text: 'x 5' }, x: { text: '42,50' } };
const when = (iso: string, now: Date) => {
  const d = new Date(iso), day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), days = Math.round((day(now) - day(d)) / 864e5);
  const time = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');
  return `${days === 0 ? 'vandaag' : days === 1 ? 'gisteren' : d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' })} om ${time} uur`;
};

interface Props { progress: Progress; draft: Draft | null; done: number; seen?: string[]; save: SaveState; share: ShareState; onShare?: () => void; notes: { newer: number; unreadable: number }; now: Date; onStart: () => void; onLevel: () => void; onExample: () => void; onExplain: () => void; onRetry: () => void }
export function Home({ progress: p, draft, done, seen, save, share, onShare, notes, now, onStart, onLevel, onExample, onExplain, onRetry }: Props) {
  const week = thisWeek(p, now), latest = p.attempts[p.attempts.length - 1], busy = !!draft || done > 0, refused = share === 'toegang' || share === 'sleutel';
  return (
    <div className="start">
      <header className="hero">
        <p className="brand"><i aria-hidden="true" />Rekenen niveau 4</p>
        <h1><span>Eerst naar <em>1</em>.</span> <span>Dan naar wat je zoekt.</span></h1>
        <Picture id="museum" />
      </header>
      <main className="today">
        <h2>Verhoudingstabel via 1</h2>
        <p className="state">{p.level === null ? 'Nieuw' : <>Aan het oefenen: {LEVELS[p.level]}</>}</p>
        <Route done={done} seen={seen} />
        <button className="btn big" onClick={onStart}>{draft ? 'Ga verder' : 'Start'}<NextIcon /></button>
        <p className="count">{busy ? `Oefening ${Math.min(done + 1, SESSION_SIZE)} van ${SESSION_SIZE}` : `${SESSION_SIZE} oefeningen`}</p>
        <div className="more"><button className="link" onClick={onExplain}><BookIcon />Lees de uitleg</button>{p.level !== null && <button className="link" onClick={onLevel}><LevelIcon />Makkelijker of moeilijker</button>}{!draft && p.level !== null && <button className="link" onClick={onExample}><EyeIcon />Bekijk een voorbeeld</button>}</div>
      </main>
      <section className="demo" aria-label="Voorbeeld">
        <TableView rows={['kaartjes', 'prijs in €']} arrows={['done', 'done']} slots={demo} fresh={[1, 2]} />
        <p className="cap"><Text>3 kaartjes kosten € 25,50. Eén kaartje kost € 8,50. Dus 5 kaartjes kosten € 42,50.</Text></p>
      </section>
      <footer className="rest">
        <div role="status">
          {save === 'goed' && <div className={`sync${refused ? ' warn' : ''}`}>{refused ? <BadIcon /> : <OkIcon />}<div><b>{SHARED[share][0]}</b><span>{latest ? `Laatste oefening: ${when(latest.at, now)}.` : share === 'uit' ? 'Je hebt op dit apparaat nog niet geoefend.' : 'Je hebt nog niet geoefend.'}{SHARED[share][1]}</span></div></div>}
          {save !== 'goed' && <div className="sync warn"><BadIcon /><div><b>{save === 'uit' ? 'Er wordt niets bewaard' : 'Bewaren lukt nu niet'}</b><span>{save === 'uit' ? 'Je kunt oefenen, maar deze oefeningen tellen later niet mee.' : 'Laat de app open. Dan raak je niet kwijt wat je net deed.'}</span>
            <button className="link under" onClick={onRetry}>Opnieuw proberen</button></div></div>}
          {(notes.newer > 0 || notes.unreadable > 0) && <p className="note">{notes.newer > 0 ? 'Een deel van je voortgang komt uit een nieuwere versie van de app. Werk de app op dit apparaat bij.' : 'Een deel van je voortgang kan niet worden gelezen. Er is niets gewist.'}</p>}
        </div>
        {onShare && <button className="link share" onClick={onShare}><DevicesIcon />{share === 'uit' ? 'Delen met je andere apparaten' : refused ? 'Bekijk wat je kunt doen' : 'Delen tussen apparaten'}</button>}
        {week.exercises > 0 && <p className="note">Deze week {week.sessions} keer geoefend, {week.exercises} {week.exercises === 1 ? 'oefening' : 'oefeningen'}.</p>}
        <p className="note"><b>Op het examen telt wat je typt.</b> Daarom hoort bij elke tabel ook je berekening. Een rekenmachine mag je altijd gebruiken.</p>
      </footer>
    </div>
  );
}

/** The table in small, with the cells that are filled in at each level. Dashed arrows are still to do. */
const CELLS: Record<Level, string> = { 1: 'M13 32h11M43 32h10M72 32h11M13 52h11M43 52h10M72 52h11', 2: 'M13 32h11M43 32h10M72 32h11M13 52h11M43 52h10', 3: 'M13 32h11M43 32h10M72 32h11M13 52h11', 4: 'M43 32h10' };
const MiniTable = ({ level }: { level: Level }) => (
  <svg className="minitable" viewBox="0 0 96 72" aria-hidden="true">
    <rect x="4" y="22" width="88" height="40" rx="6" fill="#fff" /><path d="M33 22h30v40H33z" fill="var(--one)" /><path d="M4 42h88M33 22v40M63 22v40" stroke="var(--ink)" strokeWidth="2" /><rect x="4" y="22" width="88" height="40" rx="6" fill="none" stroke="var(--ink)" strokeWidth="2.5" />
    <path d="M18 19C18 4 46 4 46 16m-5-5l5 6 5-6M51 19C51 4 78 4 78 16m-5-5l5 6 5-6" fill="none" stroke={level < 3 ? 'var(--ink)' : 'var(--line)'} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={level < 3 ? undefined : '3 5'} />
    <path d={CELLS[level]} stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
  </svg>
);

export function Choice({ onPick, onBack }: { onPick: (value: '1' | '3') => void; onBack: () => void }) {
  return (
    <div className="page choice"><div>
      <button className="link" onClick={onBack}><BackIcon />Terug</button>
      <h1>Verhoudingstabel via 1</h1>
      <p>Hoe wil je beginnen?</p>
      <button className="btn quiet option" onClick={() => onPick('1')}><MiniTable level={1} /><b>Eerst een voorbeeld</b><span>Je kijkt mee en vult daarna zelf één vak in.</span></button>
      <button className="btn quiet option" onClick={() => onPick('3')}><MiniTable level={3} /><b>Zelf proberen</b><span>Je vult meteen de hele tabel in. Gaat het mis, dan krijg je meer hulp.</span></button>
    </div></div>
  );
}

const CHOICES: [level: Level, name: string, what: string][] = [
  [1, 'Voorbeeld bekijken', 'Je kijkt mee hoe je een tabel invult.'],
  [2, 'Eén vak invullen', 'De tabel is bijna af. Jij vult het lege vak in.'],
  [3, 'Hele tabel invullen', 'De getallen uit de tekst staan er al in. Jij rekent de rest uit.'],
  [4, 'Zelf een tabel maken', 'Je haalt de getallen zelf uit een tekst. Dit lijkt het meest op het examen.'],
];
/** `open`: the level of an exercise that is not finished yet. */
export function Levels({ now, open, onPick, onBack }: { now: Level | null; open?: Level; onPick: (level: Level) => void; onBack: () => void }) {
  const shownAt = useRef(Date.now());                                              // the second tap of a double tap is not a choice
  return (
    <div className="page choice levels"><div>
      <button className="link" onClick={onBack}><BackIcon />Terug</button>
      <h1>Kies hoe je wilt oefenen</h1>
      <p>Je begint meteen met je keuze. Gaat het goed, dan wordt het daarna moeilijker. Gaat het mis, dan krijg je meer hulp.</p>
      {open && <p>Je bent nog bezig met ‘{CHOICES[open - 1][1]}’. Kies je iets anders, dan stopt die oefening.</p>}
      {CHOICES.map(([level, name, what]) => (
        <button key={level} className={`btn quiet option ${level === now ? 'now' : ''}`} aria-current={level === now || undefined} onClick={() => { if (Date.now() - shownAt.current > 400) onPick(level); }}>
          <MiniTable level={level} /><b>{name}</b><span>{level === now && <strong>Hier ben je nu. </strong>}{what}</span></button>
      ))}
    </div></div>
  );
}

const ENDING: Partial<Record<ShareState, string>> = {
  bezig: 'Je voortgang is bewaard en wordt nu gedeeld. Laat de app nog even open.',
  goed: 'Je voortgang is bewaard en gedeeld met je andere apparaten. Je kunt de app sluiten.',
  offline: 'Je voortgang is bewaard op dit apparaat. Delen gaat verder als je de app weer opent en er internet is.',
  storing: 'Je voortgang is bewaard op dit apparaat. Delen gaat verder als je de app later weer opent.',
};
export function End({ fact, count, seen, save, share, onHome, onMore, onRetry }: { fact: string; count: number; seen?: string[]; save: SaveState; share: ShareState; onHome: () => void; onMore: () => void; onRetry: () => void }) {
  return (
    <div className="page end"><div>
      <Route done={count} seen={seen} />
      <h1>{count} oefeningen gedaan</h1>
      <p className="fact">{fact}</p>
      <div role="status">{save === 'goed' ? <p className="note">{ENDING[share] ?? 'Je voortgang is bewaard op dit apparaat. Je kunt de app sluiten.'}</p> : save === 'uit' ? <p className="note">Deze oefeningen zijn niet bewaard.</p>
        : <p className="note"><b>Nog niet bewaard.</b> Laat de app open. <button className="link under" onClick={onRetry}>Opnieuw proberen</button></p>}</div>
      <div className="go"><button className="btn" onClick={onHome}>Naar het begin</button><button className="btn quiet" onClick={onMore}>Nog {SESSION_SIZE} oefeningen</button></div>
    </div></div>
  );
}
