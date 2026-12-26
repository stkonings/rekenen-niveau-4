import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isQuestion, isResponses, readRecords, type AppRecord, type AttemptRecord } from '../core/records';
import type { Level } from '../content/tables';
import { finish, isDone, newDraft, type Draft, type Feedback } from '../learning/exercise';
import { codeInLink } from '../core/pairing';
import { inSession, nextQuestion, progress, LEVEL_SETTING, sessionFact, SESSION_SIZE, START_SETTING } from '../learning/progress';
import { newId, openStore, type Session, type Store } from '../storage/store';
import { Exercise } from './Exercise';
import { Explain } from './Explain';
import { Choice, End, Home, Levels, type SaveState } from './Home';
import { tint } from './Picture';
import { Result } from './Result';
import { Share } from './Share';
import { CAN_SHARE, useSharing } from './useSharing';

type Screen = { name: 'laden' } | { name: 'leesfout' } | { name: 'begin' } | { name: 'keuze' } | { name: 'niveau' } | { name: 'delen' } | { name: 'oefening' } | { name: 'klaar'; record: AttemptRecord; last: Feedback | null } | { name: 'einde' };
const SESSION_HOURS = 12;

const isDraft = (x: unknown): x is Draft => { const d = x as Draft; return typeof x === 'object' && x !== null && typeof d.id === 'string' && typeof d.sessionId === 'string' && typeof d.step === 'number' && typeof d.values === 'object' && d.values !== null && isQuestion(d.question) && isResponses(d.responses) && !isDone(d); };
const isSession = (x: unknown): x is Session => typeof x === 'object' && x !== null && typeof (x as Session).id === 'string' && typeof (x as Session).startedAt === 'string';

/** Writes one after another. A write that fails stays in the queue and is tried again with the next one. */
function useSaving() {
  const store = useRef<Store | null>(null), queue = useRef<{ kind: string; run: (s: Store) => Promise<void> }[]>([]), busy = useRef(false), off = useRef(false);
  const [state, setState] = useState<SaveState>('goed');
  const flush = useCallback(async () => {
    if (busy.current || off.current) return;
    busy.current = true;
    try {
      while (queue.current.length) { store.current ??= await openStore(); await queue.current[0].run(store.current); queue.current.shift(); }
      setState('goed');
    } catch { store.current = null; setState('mislukt'); } finally { busy.current = false; }
  }, []);
  const write = useCallback((kind: string, run: (s: Store) => Promise<void>) => {
    const q = queue.current, last = q.length - 1;
    if (kind === 'draft' && last > (busy.current ? 0 : -1) && q[last].kind === 'draft') q[last] = { kind, run }; else q.push({ kind, run });
    void flush();
  }, [flush]);
  return { store, write, flush, state, turnOff: () => { off.current = true; setState('uit'); } };
}

export function App() {
  const saving = useSaving(), { store, write } = saving;
  const [screen, setScreen] = useState<Screen>({ name: 'laden' }), [records, setRecords] = useState<AppRecord[]>([]), [notes, setNotes] = useState({ newer: 0, unreadable: 0 });
  const [draft, setDraft] = useState<Draft | null>(null), [session, setSession] = useState<Session | null>(null), [explain, setExplain] = useState(false);
  const [offer, setOffer] = useState<string | null>(null), offered = useRef(false);      // the code from a scanned QR code; nothing happens until she agrees
  const deviceId = useRef('');
  const p = useMemo(() => progress(records), [records]);
  /** Records from her other devices. If they show where she is, she no longer has to choose how to begin. */
  const receive = useCallback((added: unknown[]) => {
    const read = readRecords(added);
    setRecords(rs => [...new Map([...rs, ...read.records].map(r => [r.id, r])).values()]);
    setNotes(n => ({ newer: n.newer + read.newer, unreadable: n.unreadable + read.unreadable }));
    if (read.records.length) setScreen(s => (s.name === 'keuze' ? { name: 'begin' } : s));
  }, []);
  const sharing = useSharing(store, deviceId, receive), { restore, sync } = sharing;

  const load = useCallback(async () => {
    setScreen({ name: 'laden' });
    try {
      store.current = await openStore();
      const s = await store.current.load(), read = readRecords(s.records);
      deviceId.current = s.deviceId; setRecords(read.records); setNotes({ newer: read.newer, unreadable: read.unreadable });
      setSession(isSession(s.session) ? s.session : null);
      // A draft whose record is already there was finished; it must not come back.
      setDraft(isDraft(s.draft) && !read.records.some(r => r.id === (s.draft as Draft).id) ? s.draft : null);
      setScreen(offered.current ? { name: 'delen' } : { name: 'begin' });
      restore(s.share);
      void navigator.storage?.persist?.().catch(() => false);                      // ask the browser not to clear this by itself
    } catch { store.current = null; setScreen({ name: 'leesfout' }); }
  }, [store]);
  useEffect(() => {
    const read = () => {
      const code = codeInLink(location.hash);
      if (code === null) return;
      history.replaceState(null, '', location.pathname + location.search);         // the code does not stay in the address bar
      if (!CAN_SHARE) return;
      offered.current = true; setOffer(code); setScreen(s => (s.name === 'laden' || s.name === 'leesfout' ? s : { name: 'delen' }));
    };
    read(); addEventListener('hashchange', read); return () => removeEventListener('hashchange', read);
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {                                                               // do not lose work that is only in memory
    const warn = (e: BeforeUnloadEvent) => { if (saving.state === 'mislukt') e.preventDefault(); };
    addEventListener('beforeunload', warn); return () => removeEventListener('beforeunload', warn);
  }, [saving.state]);

  const now = () => new Date().toISOString();
  const keep = (d: Draft) => { setDraft(d); write('draft', s => s.saveDraft(d)); };
  const seen = session ? inSession(p, session.id).map(a => a.question.contextId) : [], done = seen.length;
  const open = session && done < SESSION_SIZE && Date.now() - Date.parse(session.startedAt) < SESSION_HOURS * 36e5 ? session : null;

  const start = (level?: Level, list = records) => {
    let s = open;
    if (!s) { s = { id: newId(), startedAt: now() }; const fresh = s; setSession(fresh); write('session', x => x.saveSession(fresh)); }
    keep(newDraft(nextQuestion(progress(list), crypto.getRandomValues(new Uint32Array(1))[0], level), s.id, newId(), now()));
    setScreen({ name: 'oefening' });
  };
  const begin = () => { if (draft) setScreen({ name: 'oefening' }); else if (p.level === null) setScreen({ name: 'keuze' }); else start(); };
  const set = (key: string, value: string) => {
    const r: AppRecord = { id: newId(), schema: 1, deviceId: deviceId.current, at: now(), type: 'setting', key, value }, list = [...records, r];
    setRecords(list); write('record', async s => { await s.add(r); void sync(); }); return list;
  };
  const pick = (value: '1' | '3') => start(undefined, set(START_SETTING, value));
  /** An exercise that is still open goes on if it has the chosen level. Otherwise a new one takes its place, as the page says. */
  const pickLevel = (level: Level) => {
    const list = level === p.level ? records : set(LEVEL_SETTING, String(level));
    if (draft?.question.level === level) setScreen({ name: 'oefening' }); else start(undefined, list);
  };
  const complete = (d: Draft, last: Feedback | null) => {
    const record = finish(d, deviceId.current, now());
    setRecords(rs => [...rs, record]); setDraft(null); write('record', async s => { await s.finish(record); void sync(); });
    setScreen({ name: 'klaar', record, last });
  };
  const home = () => setScreen({ name: 'begin' });
  const answered = () => { offered.current = false; setOffer(null); };
  // In the installed app the bar of the phone takes the colour of the screen.
  const top = screen.name === 'oefening' && draft ? tint(draft.question.contextId) : screen.name === 'klaar' ? tint(screen.record.question.contextId) : screen.name === 'begin' || screen.name === 'einde' ? '#0f5163' : tint('');
  useEffect(() => { document.querySelector('meta[name="theme-color"]')?.setAttribute('content', top); }, [top]);

  let view;
  switch (screen.name) {
    case 'laden': return <p className="loading">Even laden</p>;
    case 'leesfout': return (
      <div className="page"><div><h1>Je voortgang kan nu niet worden gelezen</h1><p>Er is niets gewist of overschreven. Sluit andere vensters van deze app en probeer het opnieuw.</p>
        <div className="go"><button className="btn" onClick={() => void load()}>Opnieuw proberen</button><button className="btn quiet" onClick={() => { saving.turnOff(); deviceId.current = newId(); home(); }}>Oefenen zonder te bewaren</button></div></div></div>
    );
    case 'keuze': view = <Choice onPick={pick} onBack={home} />; break;
    case 'niveau': view = <Levels now={p.level} open={draft?.question.level} onPick={pickLevel} onBack={home} />; break;
    case 'delen': view = <Share offer={offer} onAnswer={answered} empty={!p.attempts.length} state={sharing.state} code={sharing.code} onConnect={sharing.connect} onSync={() => void sync()} onStop={sharing.stop} onBack={() => { answered(); home(); }} />; break;
    case 'oefening': view = draft && <Exercise key={draft.id} draft={draft} place={`Oefening ${Math.min(done + 1, SESSION_SIZE)} van ${SESSION_SIZE}`} done={done} onChange={keep} onDone={complete} onStop={home} onExplain={() => setExplain(true)} covered={explain} />; break;
    case 'klaar': view = <Result record={screen.record} last={screen.last} nextLevel={p.level ?? 1} final={done >= SESSION_SIZE} onNext={() => (done >= SESSION_SIZE ? setScreen({ name: 'einde' }) : start())} onStop={home} />; break;
    case 'einde': view = <End fact={sessionFact(p, session?.id ?? '')} count={done} seen={seen} save={saving.state} share={sharing.state} onHome={home} onMore={() => start()} onRetry={() => void saving.flush()} />; break;
    default: view = <Home progress={p} draft={draft} done={open || draft ? done : 0} seen={seen} save={saving.state} share={sharing.state} onShare={CAN_SHARE && saving.state !== 'uit' ? () => setScreen({ name: 'delen' }) : undefined} notes={notes} now={new Date()} onStart={begin} onLevel={() => setScreen({ name: 'niveau' })} onExample={() => start(1)} onExplain={() => setExplain(true)} onRetry={() => (saving.state === 'uit' ? location.reload() : void saving.flush())} />;
  }
  return <>{view}{explain && <Explain onClose={() => setExplain(false)} back={screen.name === 'oefening' ? 'Terug naar de oefening' : 'Sluiten'} />}</>;
}
