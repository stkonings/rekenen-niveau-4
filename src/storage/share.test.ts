import { afterEach, describe, expect, test, vi } from 'vitest';
import { pairingCode, readPairing } from '../core/pairing';
import { readRecords, type AppRecord } from '../core/records';
import { makeQuestion } from '../content/tables';
import { progress } from '../learning/progress';
import { github, ShareError, type Remote } from './remote';
import { newKey, seal, unseal } from './seal';
import { fits, share, type Shared } from './share';
import type { Store } from './store';

const TOKEN = `github_pat_${'A1b2'.repeat(20)}`;
const kind = (p: Promise<unknown>) => p.then(() => 'goed', e => (e instanceof ShareError ? e.kind : String(e)));

describe('pairing code', () => {
  const key = newKey(), code = pairingCode({ token: TOKEN, key });
  test('survives copying, also when a message breaks it over lines', () => {
    expect(readPairing(code)).toEqual({ token: TOKEN, key });
    expect(readPairing(`  ${code.slice(0, 40)}\n${code.slice(40, 90)}\r\n ${code.slice(90)} `)).toEqual({ token: TOKEN, key });
    expect(readPairing(TOKEN)).toEqual({ token: TOKEN, key: null });
  });
  test('refuses half a code, other text, and GitHub keys that open every repository', () => {
    for (const t of ['', 'hallo', code.slice(0, -1), code + 'x', code.slice(9), `ghp_${'a'.repeat(36)}`, `gho_${'a'.repeat(36)}`, `rekenen4.${TOKEN}`, `rekenen4..${key}`]) expect(readPairing(t), t).toBeNull();
  });
});

describe('encryption', () => {
  test('only the same key and file name open it; one changed bit is noticed', async () => {
    const key = newKey(), data = { schema: 1, records: [{ id: 'a', text: '€ 8,50 één' }] }, b = await seal(data, key, 'x.bin');
    expect(await unseal(b, key, 'x.bin')).toEqual(data);
    await expect(unseal(b, newKey(), 'x.bin')).rejects.toThrow();
    await expect(unseal(b, key, 'y.bin')).rejects.toThrow();
    const bad = b.slice(); bad[bad.length - 5] ^= 1; await expect(unseal(bad, key, 'x.bin')).rejects.toThrow();
    expect(new TextDecoder().decode(b)).not.toContain('8,50');
    expect(await seal(data, key, 'x.bin')).not.toEqual(b);
  });
  test('2,000 exercises stay a small file', async () => {
    const key = newKey(), records = Array.from({ length: 2000 }, (_, i) => ({ id: crypto.randomUUID(), at: new Date(i * 6e4).toISOString(), question: makeQuestion({ seed: i, level: 3 }), responses: [{ stepId: 'naar-1', tries: [{ raw: { m: String(i) }, at: new Date(i * 6e4).toISOString(), right: true }], hintsUsed: 0, shown: false }] }));
    const b = await seal({ schema: 1, records }, key, 'x.bin');
    expect(b.length).toBeLessThan(700_000);
    expect(await unseal(b, key, 'x.bin')).toEqual({ schema: 1, records });
  });
});

/** The shared store in memory. `fail` decides per call: before it (nothing happened) or after it (the reply was lost). */
class Shelf implements Remote {
  files = new Map<string, { sha: string; bytes: Uint8Array<ArrayBuffer> }>(); writes = 0; reads = 0; n = 0;
  fail: () => 'voor' | 'na' | null = () => null; before: (() => Promise<void>) | null = null;
  private async run<T>(act: () => T): Promise<T> { const f = this.fail(); if (f === 'voor') throw new ShareError('offline'); const r = act(); if (f === 'na') throw new ShareError('offline'); return r; }
  list() { return this.run(() => new Map([...this.files].map(([k, v]) => [k, v.sha]))); }
  read(name: string) { return this.run(() => { this.reads++; const f = this.files.get(name); if (!f) throw new ShareError('botsing'); return f.bytes; }); }
  async write(name: string, bytes: Uint8Array, sha?: string) {
    const b = this.before; this.before = null; await b?.();
    return this.run(() => { if (this.files.get(name)?.sha !== sha) throw new ShareError('botsing'); this.writes++; const s = `v${++this.n}`; this.files.set(name, { sha: s, bytes: new Uint8Array(bytes) }); return s; });
  }
}
class Device {
  id = crypto.randomUUID(); saved = new Map<string, AppRecord>(); link: Shared; seen: unknown[] = [];
  constructor(key: string) { this.link = { token: TOKEN, key, files: {}, own: 0 }; }
  store = {
    load: async () => ({ records: [...this.saved.values()], draft: undefined, session: undefined, share: this.link, deviceId: this.id }),
    addAll: async (rs: unknown[]) => { const added = (rs as AppRecord[]).filter(r => typeof r?.id === 'string' && !this.saved.has(r.id)); for (const r of added) this.saved.set(r.id, r); return added; },
    saveShare: async (s: Shared | null) => { if (s) this.link = s; },
  } as unknown as Store;
  practise(i: number, result: 'goed' | 'deels' | 'fout' = 'goed') { const at = new Date(Date.UTC(2027, 0, 5, 10, i)).toISOString(), id = crypto.randomUUID(); this.saved.set(id, { id, schema: 1, deviceId: this.id, at, type: 'attempt', sessionId: 's', mode: 'practice', startedAt: at, question: makeQuestion({ seed: i, level: ((i % 3) + 1) as 1 | 2 | 3 }), responses: [], result, scorerVersion: 1 }); }
  sync(shelf: Remote, linked = () => true) { return share(this.store, shelf, this.link, this.id, a => { this.seen.push(...a); }, linked, async () => {}); }
  get ids() { return [...this.saved.keys()].sort(); }
}

describe('exchange', () => {
  test('two devices used offline show the same progress afterwards, and nothing is sent twice', async () => {
    const shelf = new Shelf(), key = newKey(), phone = new Device(key), tablet = new Device(key);
    phone.practise(1); phone.practise(2); tablet.practise(3, 'fout');
    await phone.sync(shelf); await tablet.sync(shelf); await phone.sync(shelf);
    expect(phone.ids).toEqual(tablet.ids); expect(phone.ids).toHaveLength(3);
    expect(progress([...phone.saved.values()])).toEqual(progress([...tablet.saved.values()]));
    expect(phone.seen).toHaveLength(1); expect(tablet.seen).toHaveLength(2);
    const { writes, reads } = shelf; await phone.sync(shelf); await tablet.sync(shelf); await phone.sync(shelf);
    expect([shelf.writes, shelf.reads]).toEqual([writes, reads]);
  });

  test.each([7, 19, 83])('40 random histories of three devices with lost connections, lost replies and a wiped device (seed %i)', async seed => {
    let s = seed; const r = (k: number) => { s = (s * 48271) % 2147483647; return s % k; };
    for (let run = 0; run < 40; run++) {
      const shelf = new Shelf(), key = newKey(), devices = [new Device(key), new Device(key), new Device(key)], safe = new Set<string>();
      let made = 0;
      for (let i = 0; i < 24; i++) {
        const k = r(3), d = devices[k];
        if (r(5) < 3) { d.practise(made++, (['goed', 'deels', 'fout'] as const)[r(3)]); continue; }
        shelf.fail = () => (r(6) === 0 ? 'voor' : r(6) === 0 ? 'na' : null);
        if (r(4) === 0) { const other = devices[(k + 1) % 3]; shelf.before = async () => { await kind(other.sync(shelf)); }; }
        if (await kind(d.sync(shelf)) === 'goed') for (const id of d.ids) safe.add(id);
        shelf.before = null;
        if (r(12) === 0) { shelf.fail = () => null; await d.sync(shelf); for (const id of d.ids) safe.add(id); devices[k] = new Device(key); }      // browser data cleared, then linked again
      }
      shelf.fail = () => null;
      for (const d of [...devices, ...devices]) await d.sync(shelf);
      const all = devices.map(d => JSON.stringify([d.ids, progress([...d.saved.values()])]));
      expect(all[1]).toBe(all[0]); expect(all[2]).toBe(all[0]);
      expect(devices[0].saved.size).toBe(made);
      for (const id of safe) expect(devices[0].saved.has(id)).toBe(true);
    }
  }, 30_000);

  test('the same device in two windows: a write in between is merged, not overwritten', async () => {
    const shelf = new Shelf(), a = new Device(newKey()), b = new Device(a.link.key); b.id = a.id;
    a.practise(1); b.practise(2);
    shelf.before = async () => { await b.sync(shelf); };
    await a.sync(shelf); await b.sync(shelf);
    expect(a.ids).toEqual(b.ids); expect(a.ids).toHaveLength(2);
  });

  test('an emptied store is filled again by the devices', async () => {
    const shelf = new Shelf(), key = newKey(), a = new Device(key), b = new Device(key); a.practise(1); b.practise(2);
    for (const d of [a, b, a]) await d.sync(shelf);
    shelf.files.clear(); for (const d of [a, b]) await d.sync(shelf);
    const fresh = new Device(key); await fresh.sync(shelf); expect(fresh.saved.size).toBe(2);
  });

  test('records of a newer app version are passed on untouched', async () => {
    const shelf = new Shelf(), key = newKey(), a = new Device(key), b = new Device(key), x = { id: 'nieuw', schema: 2, deviceId: a.id, at: '2027-01-05T10:00:00.000Z', type: 'iets-nieuws', more: [1, 2] };
    a.saved.set(x.id, x as never); await a.sync(shelf); await b.sync(shelf);
    expect(b.saved.get('nieuw')).toEqual(x); expect(readRecords([...b.saved.values()]).newer).toBe(1);
  });

  test('a file that does not fit is reported and kept, and the other files still arrive', async () => {
    const shelf = new Shelf(), key = newKey(), a = new Device(key), b = new Device(key), stranger = new Device(newKey());
    stranger.practise(1); await stranger.sync(shelf).catch(() => null); a.practise(2); await kind(a.sync(shelf));
    const before = shelf.files.get(`${stranger.id}.bin`);
    expect(await kind(b.sync(shelf))).toBe('sleutel'); expect(b.ids).toEqual(a.ids); expect(shelf.files.get(`${stranger.id}.bin`)).toBe(before);
    expect(await kind(b.sync(shelf))).toBe('sleutel');
    shelf.files.set(`${b.id}.bin`, { sha: 'kapot', bytes: new Uint8Array([1, 2, 3]) }); b.practise(5); await kind(b.sync(shelf));
    expect(shelf.files.get(`${b.id}.bin`)!.sha).toBe('kapot');       // an own file that cannot be read is not overwritten
  });

  test('stopping halfway does not bring the link back, and does not send anything', async () => {
    const shelf = new Shelf(), a = new Device(newKey()), save = vi.spyOn(a.store, 'saveShare'); a.practise(1);
    await a.sync(shelf, () => false); expect(save).not.toHaveBeenCalled(); expect(shelf.writes).toBe(0);
  });

  test('a first device without exercises leaves a file, so that a second one cannot start with another key', async () => {
    const shelf = new Shelf(), a = new Device(newKey()); await a.sync(shelf); expect(shelf.files.size).toBe(1);
    expect(await fits(shelf, a.link.key, shelf.files.keys())).toBe(true); expect(await fits(shelf, newKey(), shelf.files.keys())).toBe(false); expect(await fits(shelf, newKey(), [])).toBe(true);
  });

  test('when writing keeps failing, it stops after four attempts', async () => {
    const shelf = new Shelf(), a = new Device(newKey()); let tries = 0;
    shelf.write = async () => { tries++; throw new ShareError('botsing'); };
    expect(await kind(a.sync(shelf))).toBe('storing'); expect(tries).toBe(4);
  });
});

describe('GitHub', () => {
  afterEach(() => vi.unstubAllGlobals());
  const NAME = '3f0e9b52-1111-4222-8333-444455556666.bin';
  const answer = (status: number, body: unknown = {}, headers: Record<string, string> = {}) => { const f = vi.fn(async (_url: string, _init: RequestInit) => new Response(body instanceof Uint8Array ? new Uint8Array(body) : JSON.stringify(body), { status, headers })); vi.stubGlobal('fetch', f); return f; };

  test('lists only files of devices, and never from the browser cache', async () => {
    const f = answer(200, [{ type: 'file', name: 'README.md', sha: '1' }, { type: 'dir', name: NAME, sha: '2' }, { type: 'file', name: NAME, sha: '3' }]);
    expect([...await github(TOKEN).list()]).toEqual([[NAME, '3']]);
    expect(f.mock.calls[0][0]).toBe('https://api.github.com/repos/stkonings/rekenen-voortgang/contents/');
    expect(f.mock.calls[0][1]).toMatchObject({ cache: 'no-store', headers: { Authorization: `Bearer ${TOKEN}` } });
  });
  test('writes the bytes with the version it replaces, and reads them back', async () => {
    const bytes = crypto.getRandomValues(new Uint8Array(50_000)), f = answer(200, { content: { sha: 'nieuw' } });
    expect(await github(TOKEN).write(NAME, bytes, 'oud')).toBe('nieuw');
    const sent = JSON.parse(f.mock.calls[0][1].body as string); expect(sent.sha).toBe('oud'); expect(Uint8Array.from(atob(sent.content), c => c.charCodeAt(0))).toEqual(bytes);
    await github(TOKEN).write(NAME, bytes); expect(JSON.parse(f.mock.calls[1][1].body as string)).not.toHaveProperty('sha');
    answer(200, bytes); expect(await github(TOKEN).read(NAME)).toEqual(bytes);
  });
  test('names what went wrong', async () => {
    const g = github(TOKEN), b = new Uint8Array(1);
    for (const s of [401, 403, 404]) { answer(s); expect(await kind(g.list())).toBe('toegang'); }
    for (const s of [429, 500, 503]) { answer(s); expect(await kind(g.list())).toBe('storing'); }
    answer(403, {}, { 'x-ratelimit-remaining': '0' }); expect(await kind(g.list())).toBe('storing');
    for (const s of [409, 422]) { answer(s); expect(await kind(g.write(NAME, b))).toBe('botsing'); }
    answer(403); expect(await kind(g.write(NAME, b))).toBe('toegang');
    answer(404); expect(await kind(g.read(NAME))).toBe('botsing');
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); }); expect(await kind(g.list())).toBe('offline');
  });
});
