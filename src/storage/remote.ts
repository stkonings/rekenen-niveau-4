import { toBase64 } from './seal';

/** offline: no connection; toegang: the access key is refused; sleutel: a file does not fit the pairing code; storing: GitHub cannot do it now. */
export type Trouble = 'offline' | 'toegang' | 'sleutel' | 'storing';
export class ShareError extends Error { constructor(readonly kind: Trouble | 'botsing') { super(kind); } }      // botsing: another device was writing at the same moment

/** The shared store: files with a version mark (`sha`). A file is only replaced if the given version is still the current one. */
export interface Remote {
  list(): Promise<Map<string, string>>;
  read(name: string): Promise<Uint8Array<ArrayBuffer>>;
  write(name: string, bytes: Uint8Array, sha?: string): Promise<string>;
}

export const STORE = 'stkonings/rekenen-voortgang';
const FILE = /^[0-9a-f-]{36}\.bin$/;

export function github(token: string): Remote {
  const call = async (path: string, init: RequestInit = {}, accept = 'application/vnd.github+json') => {
    let r: Response;
    // Without no-store the browser repeats answers of up to a minute old, and misses what another device just wrote.
    try { r = await fetch(`https://api.github.com/repos/${STORE}/contents/${path}`, { ...init, cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20_000), headers: { Authorization: `Bearer ${token}`, Accept: accept } }); }
    catch { throw new ShareError('offline'); }
    if (r.ok) return r;
    if (r.status === 409 || (init.method === 'PUT' && r.status === 422) || (path && !init.method && r.status === 404)) throw new ShareError('botsing');
    const busy = r.status === 429 || r.status >= 500 || r.headers.get('x-ratelimit-remaining') === '0' || r.headers.has('retry-after');
    throw new ShareError(!busy && [401, 403, 404].includes(r.status) ? 'toegang' : 'storing');
  };
  const body = async <T>(read: () => Promise<T>) => { try { return await read(); } catch { throw new ShareError('offline'); } };      // the connection was lost halfway
  return {
    async list() {
      const r = await call(''), files = await body(() => r.json()) as { type: string; name: string; sha: string }[];
      return new Map(files.filter(f => f.type === 'file' && FILE.test(f.name)).map(f => [f.name, f.sha]));
    },
    async read(name) { const r = await call(name, {}, 'application/vnd.github.raw+json'); return new Uint8Array(await body(() => r.arrayBuffer())); },
    async write(name, bytes, sha) {
      const r = await call(name, { method: 'PUT', body: JSON.stringify({ message: 'Voortgang bijgewerkt', content: toBase64(bytes), ...(sha ? { sha } : {}) }) });
      return (await body(() => r.json()) as { content: { sha: string } }).content.sha;
    },
  };
}
