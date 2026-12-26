import { describe, expect, test } from 'vitest';
import { codeInLink, pairingCode, pairingLink, readPairing } from './pairing';
import { qr } from './qr';

const link = { token: `github_pat_${'aB3_'.repeat(20)}xy`, key: 'k-_9'.repeat(10) + 'abc' }, code = pairingCode(link);

describe('the link in the QR code', () => {
  test('goes to the page itself and gives the same code back', () => {
    for (const page of ['https://voorbeeld.nl/app/', 'https://voorbeeld.nl/app/#iets', 'https://voorbeeld.nl/app/#koppel=oud']) {
      const url = pairingLink(page, code); expect(url).toBe(`https://voorbeeld.nl/app/#koppel=${code}`);
      expect(codeInLink(new URL(url).hash)).toBe(code); expect(readPairing(url)).toEqual(link); expect(encodeURI(url)).toBe(url);
    }
    expect(readPairing(code)).toEqual(link); expect(readPairing(` ${code.slice(0, 50)}\n${code.slice(50)} `)).toEqual(link); expect(readPairing(link.token)).toEqual({ token: link.token, key: null });
  });
  test('anything else is no code', () => {
    for (const hash of ['', '#', '#anders', '#koppel', 'koppel=x']) expect(codeInLink(hash)).toBeNull();
    for (const bad of ['', '#koppel=', `#koppel=${code.slice(0, -1)}`, `https://voorbeeld.nl/#koppel=${code}x`, `https://voorbeeld.nl/${code}`]) expect(readPairing(bad), bad).toBeNull();
  });
});

/** Reads a drawn code back in its own way: format, mask, order of the modules, blocks and check bytes. */
function read(m: boolean[][]): string {
  const n = m.length, v = (n - 17) / 4, bit = (r: number, c: number) => (m[r][c] ? 1 : 0), blocks: Record<number, [number, number, number]> = { 2: [1, 28, 16], 10: [5, 43, 26] };
  const format = [0, 1, 2, 3, 4, 5, 7].map(c => bit(8, c)).join(''), k = (parseInt(format.slice(0, 5), 2) ^ 0b10101) & 7;
  const mask = [(r: number, c: number) => (r + c) % 2, (r: number) => r % 2, (_: number, c: number) => c % 3, (r: number, c: number) => (r + c) % 3, (r: number, c: number) => ((r >> 1) + Math.floor(c / 3)) % 2,
    (r: number, c: number) => ((r * c) % 2) + ((r * c) % 3), (r: number, c: number) => (((r * c) % 2) + ((r * c) % 3)) % 2, (r: number, c: number) => (((r + c) % 2) + ((r * c) % 3)) % 2][k];
  const align = v === 2 ? [6, 18] : [6, 28, 50], near = (r: number, c: number) => align.some((y, i) => align.some((x, j) => !((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (j === 0 && i === align.length - 1)) && Math.abs(r - y) < 3 && Math.abs(c - x) < 3));
  const fixed = (r: number, c: number) => r === 6 || c === 6 || (r < 9 && c < 9) || (r < 9 && c > n - 9) || (r > n - 9 && c < 9) || near(r, c) || (v > 6 && ((r < 6 && c > n - 12) || (c < 6 && r > n - 12)));
  let bits = '';
  for (let right = n - 1, up = true; right > 0; right -= right === 8 ? 3 : 2, up = !up) for (let i = 0; i < n; i++) for (const c of [right, right - 1]) { const r = up ? n - 1 - i : i; if (!fixed(r, c)) bits += bit(r, c) ^ (mask(r, c) === 0 ? 1 : 0); }
  const words = (bits.match(/.{8}/g) ?? []).map(b => parseInt(b, 2)), [count, size, check] = blocks[v], long = v === 10 ? 1 : 0, parts = Array.from({ length: count }, () => [] as number[]);      // in version 10 the last block has one byte more
  let at = 0; for (let i = 0; i < size + long; i++) parts.forEach((p, j) => { if (i < size || j === count - 1) p.push(words[at++]); });
  const data = parts.flat(); for (let i = 0; i < check; i++) parts.forEach(p => p.push(words[at++]));
  const times = (a: number, b: number) => { let s = 0; for (; b; b >>= 1) { if (b & 1) s ^= a; a = (a << 1) ^ (a > 127 ? 0x11d : 0); } return s; };
  for (const p of parts) for (let i = 0, x = 1; i < check; i++, x = times(x, 2)) expect(p.reduce((s, w) => times(s, x) ^ w, 0)).toBe(0);
  const all = data.map(w => w.toString(2).padStart(8, '0')).join(''), wide = v > 9 ? 16 : 8, length = parseInt(all.slice(4, 4 + wide), 2);
  expect(all.slice(0, 4)).toBe('0100');
  return Array.from({ length }, (_, i) => String.fromCharCode(parseInt(all.slice(4 + wide + i * 8, 12 + wide + i * 8), 2))).join('');
}

describe('QR code', () => {
  test('reads back as the same link, with every mask', () => {
    const url = pairingLink('https://stkonings.github.io/rekenen-niveau-4/', `rekenen4.github_pat_${'a'.repeat(82)}.${'b'.repeat(43)}`);
    expect(qr(url)).toHaveLength(57);
    for (const mask of [undefined, 0, 1, 2, 3, 4, 5, 6, 7]) { expect(read(qr(url, mask))).toBe(url); expect(read(qr('https://voorbeeld.nl/', mask))).toBe('https://voorbeeld.nl/'); }
  });
  test('uses the smallest size, and refuses what does not fit', () => {
    expect([1, 14, 15, 26, 27, 180, 181, 213, 214, 412].map(n => (qr('x'.repeat(n)).length - 17) / 4)).toEqual([1, 1, 2, 2, 3, 9, 10, 10, 11, 15]);
    expect(() => qr('x'.repeat(413))).toThrow('Te lang');
  });
});
