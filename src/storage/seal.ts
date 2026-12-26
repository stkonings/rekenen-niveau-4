/** Compresses and encrypts what leaves the device (gzip, then AES-256-GCM). The file name is part of the check, so files cannot be swapped. */
type Bytes = Uint8Array<ArrayBuffer>;
const VERSION = 1, IV = 12;

export const toBase64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
export const newKey = () => toBase64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const importKey = (key: string) => crypto.subtle.importKey('raw', Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), 'AES-GCM', false, ['encrypt', 'decrypt']);
const through = async (b: Bytes, t: CompressionStream | DecompressionStream): Promise<Bytes> => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(t)).arrayBuffer());

export async function seal(data: unknown, key: string, name: string): Promise<Bytes> {
  const iv = crypto.getRandomValues(new Uint8Array(IV)), text = new TextEncoder();
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(name) }, await importKey(key), await through(text.encode(JSON.stringify(data)), new CompressionStream('gzip'))));
  const out = new Uint8Array(1 + IV + body.length);
  out[0] = VERSION; out.set(iv, 1); out.set(body, 1 + IV);
  return out;
}

/** Fails if the key or the name does not fit, or if a single bit was changed. */
export async function unseal(b: Bytes, key: string, name: string): Promise<unknown> {
  if (b[0] !== VERSION) throw new Error('Onbekend bestand');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(1, 1 + IV), additionalData: new TextEncoder().encode(name) }, await importKey(key), b.slice(1 + IV));
  return JSON.parse(new TextDecoder().decode(await through(new Uint8Array(plain), new DecompressionStream('gzip'))));
}
