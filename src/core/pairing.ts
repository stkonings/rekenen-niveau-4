/** What a device needs to share: access to the private store, and the key that encrypts the progress before it leaves the device. */
export interface Link { token: string; key: string }

const TOKEN = /^github_pat_[A-Za-z0-9_]{20,250}$/, KEY = /^[A-Za-z0-9_-]{43}$/;      // the key is 32 bytes as base64url
export const pairingCode = (l: Link) => `rekenen4.${l.token}.${l.key}`;

/** Reads a pairing code, or a bare access key for the first device. Other GitHub keys are refused, because they can open every repository of the account. */
export function readPairing(text: string): { token: string; key: string | null } | null {
  const s = text.replace(/\s+/g, ''), [mark, token, key, ...rest] = s.split('.');
  if (TOKEN.test(s)) return { token: s, key: null };
  return mark === 'rekenen4' && rest.length === 0 && TOKEN.test(token ?? '') && KEY.test(key ?? '') ? { token, key } : null;
}
