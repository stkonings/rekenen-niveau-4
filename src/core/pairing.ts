/** What a device needs to share: access to the private store, and the key that encrypts the progress before it leaves the device. */
export interface Link { token: string; key: string }

const TOKEN = /^github_pat_[A-Za-z0-9_]{20,250}$/, KEY = /^[A-Za-z0-9_-]{43}$/;      // the key is 32 bytes as base64url
export const pairingCode = (l: Link) => `rekenen4.${l.token}.${l.key}`;

/** The link in the QR code. What comes after # stays in the browser: it is never sent to the web server. */
const MARK = '#koppel=';
export const pairingLink = (page: string, code: string) => page.split('#')[0] + MARK + code;
export const codeInLink = (hash: string): string | null => (hash.startsWith(MARK) ? hash.slice(MARK.length) : null);

/** Reads a pairing code, also as a whole link, or a bare access key for the first device. Other GitHub keys are refused, because they can open every repository of the account. */
export function readPairing(text: string): { token: string; key: string | null } | null {
  const whole = text.replace(/\s+/g, ''), s = codeInLink(whole.slice(Math.max(0, whole.indexOf('#')))) ?? whole, [mark, token, key, ...rest] = s.split('.');
  if (TOKEN.test(s)) return { token: s, key: null };
  return mark === 'rekenen4' && rest.length === 0 && TOKEN.test(token ?? '') && KEY.test(key ?? '') ? { token, key } : null;
}
