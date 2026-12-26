import type { AppRecord, AttemptRecord } from '../core/records';
import type { Draft } from '../learning/exercise';
import type { Shared } from './share';

/** Progress on this device, in the browser database. Records are only added, never changed or overwritten.
 *  A failed read therefore cannot erase anything: nothing is written back as a whole. */
export interface Stored { records: unknown[]; draft: unknown; session: unknown; share: unknown; deviceId: string }
export interface Session { id: string; startedAt: string }
export interface Store {
  load(): Promise<Stored>;
  add(record: AppRecord): Promise<void>;
  saveDraft(draft: Draft): Promise<void>;
  finish(record: AttemptRecord): Promise<void>;       // adds the record and removes the draft, both or neither
  saveSession(session: Session): Promise<void>;
  addAll(records: unknown[]): Promise<unknown[]>;     // from other devices; returns the ones that were new here
  saveShare(share: Shared | null): Promise<void>;     // null: this device stops sharing
}

/** randomUUID only exists on a secure page; an address in the home network is not one. */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const NAME = 'mbo-rekenen-4', VERSION = 1;
const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export async function openStore(): Promise<Store> {
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id' }); r.result.createObjectStore('local'); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error('De opslag is in gebruik door een ander venster.'));
  });
  db.onversionchange = () => db.close();             // let a newer version in another window upgrade the database
  const write = (use: (records: IDBObjectStore, local: IDBObjectStore) => void) => new Promise<void>((ok, no) => {
    const t = db.transaction(['records', 'local'], 'readwrite');
    t.oncomplete = () => ok(); t.onabort = () => no(t.error); t.onerror = () => no(t.error);
    use(t.objectStore('records'), t.objectStore('local'));
  });
  /** Adding a record that is already there changes nothing, so a retry cannot count twice. */
  const addTo = (records: IDBObjectStore, record: AppRecord) => {
    const known = records.getKey(record.id);
    known.onsuccess = () => { if (known.result === undefined) records.add(record); };
  };
  return {
    async load() {
      const t = db.transaction(['records', 'local']), local = t.objectStore('local');
      const [records, draft, session, share, id] = await Promise.all([done(t.objectStore('records').getAll()), done(local.get('draft')), done(local.get('session')), done(local.get('share')), done(local.get('deviceId'))]);
      const deviceId = typeof id === 'string' ? id : newId();
      if (deviceId !== id) await write((_, l) => { l.put(deviceId, 'deviceId'); });
      return { records, draft, session, share, deviceId };
    },
    add: record => write(records => addTo(records, record)),
    saveDraft: draft => write((_, local) => { local.put(draft, 'draft'); }),
    finish: record => write((records, local) => { addTo(records, record); local.delete('draft'); }),
    saveSession: session => write((_, local) => { local.put(session, 'session'); }),
    async addAll(records) {
      const added: unknown[] = [], usable = [...new Map(records.filter((r): r is AppRecord => typeof (r as AppRecord | null)?.id === 'string').map(r => [r.id, r])).values()];
      if (usable.length) await write(all => { for (const r of usable) { const known = all.getKey(r.id); known.onsuccess = () => { if (known.result === undefined) { all.add(r); added.push(r); } }; } });
      return added;
    },
    saveShare: share => write((_, local) => { if (share) local.put(share, 'share'); else local.delete('share'); }),
  };
}
