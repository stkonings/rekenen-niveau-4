import type { Link } from '../core/pairing';
import { ShareError, type Remote } from './remote';
import { seal, unseal } from './seal';
import type { Store } from './store';

/** The link of this device, with the version of every file it has already read and the number of records in its own file. */
export interface Shared extends Link { files: Record<string, string>; own: number }

const fileOf = (deviceId: string) => `${deviceId}.bin`;
async function recordsIn(remote: Remote, name: string, key: string): Promise<unknown[]> {
  const bytes = await remote.read(name);
  let data: unknown;
  try { data = await unseal(bytes, key, name); } catch { throw new ShareError('sleutel'); }
  const records = (data as { records?: unknown } | null)?.records;
  if (!Array.isArray(records)) throw new ShareError('sleutel');
  return records;
}

/** One exchange. Each device writes only its own file and adds what it misses from all files, its own included.
 *  Nothing is removed on either side, so an exchange that stops halfway only has to be repeated.
 *  `linked` becomes false when she stops sharing meanwhile; then the old link must not be saved again. */
async function exchange(store: Store, remote: Remote, link: Shared, deviceId: string, onAdded: (records: unknown[]) => void, linked: () => boolean): Promise<Shared> {
  const mine = fileOf(deviceId), there = await remote.list(), files: Record<string, string> = {};
  let own = there.has(mine) ? link.own : 0, unread = false;
  for (const [name, sha] of there) {
    if (link.files[name] === sha) { files[name] = sha; continue; }
    try {
      const records = await recordsIn(remote, name, link.key), added = await store.addAll(records);
      if (added.length) onAdded(added);
      files[name] = sha;
      if (name === mine) own = new Set(records.map(r => (r as { id?: unknown } | null)?.id)).size;
    } catch (e) { if (e instanceof ShareError && e.kind === 'sleutel') unread = true; else throw e; }       // one bad file does not stop the others
  }
  const all = (await store.load()).records.filter(r => (r as { deviceId?: unknown } | null)?.deviceId === deviceId);
  // An own file that cannot be read is never replaced. An empty first file is written too: it shows that a pairing code already exists.
  if (linked() && (!there.has(mine) || (files[mine] && all.length > own))) {
    files[mine] = await remote.write(mine, await seal({ schema: 1, records: all }, link.key, mine), there.get(mine));
    own = all.length;
  }
  const next = { ...link, files, own };
  if (linked()) await store.saveShare(next);
  if (unread) throw new ShareError('sleutel');
  return next;
}

const pause = () => new Promise<void>(r => setTimeout(r, 300 + Math.random() * 900));
/** GitHub refuses a write when another device writes at the same moment. The whole exchange is then done again. */
export async function share(...[store, remote, link, deviceId, onAdded, linked, wait = pause]: [...Parameters<typeof exchange>, (() => Promise<void>)?]): Promise<Shared> {
  for (let i = 1; ; i++) {
    try { return await exchange(store, remote, link, deviceId, onAdded, linked); }
    catch (e) { if (!(e instanceof ShareError) || e.kind !== 'botsing') throw e; if (i === 4) throw new ShareError('storing'); }
    await wait();
  }
}

/** Does this key open what is already shared? An empty store fits every key. */
export async function fits(remote: Remote, key: string, names: Iterable<string>): Promise<boolean> {
  for (const name of names) try { await recordsIn(remote, name, key); return true; } catch (e) { if (e instanceof ShareError && e.kind === 'sleutel') return false; throw e; }
  return true;
}
