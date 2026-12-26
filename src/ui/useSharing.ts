import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { pairingCode, readPairing } from '../core/pairing';
import { github, ShareError, type Trouble } from '../storage/remote';
import { newKey } from '../storage/seal';
import { fits, share, type Shared } from '../storage/share';
import type { Store } from '../storage/store';

/** The single HTML file has no connection; only the web address can share. */
export const CAN_SHARE = import.meta.env.MODE !== 'bestand';
export type ShareState = 'uit' | 'bezig' | 'goed' | Trouble;
export type PairingProblem = 'onleesbaar' | 'bestaat' | 'opslag' | Trouble;
const MINUTE = 60_000;

const isShared = (x: unknown): x is Shared => { const s = x as Shared; return typeof x === 'object' && x !== null && typeof s.token === 'string' && typeof s.key === 'string' && typeof s.own === 'number' && typeof s.files === 'object' && s.files !== null; };
const kindOf = (e: unknown): Trouble => (e instanceof ShareError && e.kind !== 'botsing' ? e.kind : 'storing');

/** Exchanges records in the background. Practising never waits for it, and a failed exchange is simply done again later. */
export function useSharing(store: RefObject<Store | null>, deviceId: RefObject<string>, onAdded: (records: unknown[]) => void) {
  const link = useRef<Shared | null>(null), busy = useRef(false), again = useRef(false), last = useRef(0);
  const [state, setState] = useState<ShareState>('uit');

  const sync = useCallback(async () => {
    if (!CAN_SHARE || !link.current || !store.current) return;
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    do {
      again.current = false; last.current = Date.now(); setState('bezig');
      const l: Shared = link.current, linked = () => link.current === l;
      let result: ShareState = 'goed';
      try { const next = await share(store.current, github(l.token), l, deviceId.current, onAdded, linked); if (linked()) link.current = next; } catch (e) { result = kindOf(e); }
      setState(link.current ? result : 'uit');
    } while (again.current && link.current);
    busy.current = false;
  }, [store, deviceId, onAdded]);

  useEffect(() => {
    const online = () => void sync(), visible = () => { if (document.visibilityState === 'visible' && Date.now() - last.current > MINUTE) void sync(); };
    addEventListener('online', online); document.addEventListener('visibilitychange', visible);
    return () => { removeEventListener('online', online); document.removeEventListener('visibilitychange', visible); };
  }, [sync]);

  /** Links this device. A bare access key makes a new pairing code, unless something is shared already: then only its own code can open that. */
  const connect = async (text: string): Promise<PairingProblem | null> => {
    const read = readPairing(text), s = store.current;
    if (!read) return 'onleesbaar';
    if (!s) return 'opslag';
    try {
      const remote = github(read.token), names = [...(await remote.list()).keys()], known = link.current;
      if (!read.key && !known && names.length) return 'bestaat';
      const key = read.key ?? known?.key ?? newKey();
      if (read.key && !await fits(remote, key, names)) return 'sleutel';
      const next: Shared = { token: read.token, key, ...(known?.key === key ? { files: known.files, own: known.own } : { files: {}, own: 0 }) };
      try { await s.saveShare(next); } catch { return 'opslag'; }
      link.current = next; void sync();
      return null;
    } catch (e) { return kindOf(e); }
  };
  const stop = async () => { link.current = null; setState('uit'); await store.current?.saveShare(null); };
  const restore = (stored: unknown) => { if (CAN_SHARE && isShared(stored)) { link.current = stored; void sync(); } };
  return { state, sync, connect, stop, restore, code: () => (link.current ? pairingCode(link.current) : '') };
}
