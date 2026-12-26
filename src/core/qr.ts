/** Draws a link as a QR code (ISO/IEC 18004): plain characters only, as bytes, error correction level M, the smallest version from 1 to 15 that fits (412 bytes). */
const CHECK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24];       // level M: check bytes per block, by version
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10];                     // level M: number of blocks, by version

// Arithmetic in the field of 256 elements that the check bytes use.
const EXP = new Uint8Array(510), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x > 127 ? 0x11d : 0); }
const times = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function checkBytes(data: number[], n: number): number[] {
  let g = [1];
  for (let i = 0; i < n; i++) g = [...g, 0].map((x, j) => x ^ (j ? times(g[j - 1], EXP[i]) : 0));
  const rest = [...data, ...new Array<number>(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rest[i]; if (f) g.forEach((x, j) => { rest[i + j] ^= times(x, f); }); }
  return rest.slice(data.length);
}

const alignments = (v: number) => {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
  return [6, ...Array.from({ length: n - 1 }, (_, i) => v * 4 + 10 - (n - 2 - i) * step)];
};
/** Modules left for data and check bits after all fixed patterns. */
const room = (v: number) => { const n = Math.floor(v / 7) + 2; return (16 * v + 128) * v + 64 - (v > 1 ? (25 * n - 10) * n - 55 : 0) - (v > 6 ? 36 : 0); };
const dataBytes = (v: number) => (room(v) >> 3) - CHECK[v - 1] * BLOCKS[v - 1];
const lengthBits = (v: number) => (v < 10 ? 8 : 16);

/** All bytes in the order in which they are drawn: the blocks take turns, first their data and then their check bytes. */
function codewords(bytes: number[], v: number): number[] {
  const total = dataBytes(v), bits: number[] = [], put = (x: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1); };
  put(4, 4); put(bytes.length, lengthBits(v)); bytes.forEach(b => put(b, 8));
  put(0, Math.min(4, total * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((s, b) => s * 2 + b, 0));
  for (let pad = 0xec; data.length < total; pad ^= 0xec ^ 0x11) data.push(pad);
  const n = BLOCKS[v - 1], short = Math.floor(total / n), longer = total % n, blocks: number[][] = [];
  for (let i = 0, at = 0; i < n; i++) { const size = short + (i >= n - longer ? 1 : 0); blocks.push(data.slice(at, at += size)); }
  const checks = blocks.map(b => checkBytes(b, CHECK[v - 1])), turns = (list: number[][]) => Array.from({ length: Math.max(...list.map(b => b.length)) }, (_, i) => list.flatMap(b => (i < b.length ? [b[i]] : []))).flat();
  return [...turns(blocks), ...turns(checks)];
}

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0, r => r % 2 === 0, (_, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => (r * c) % 2 + (r * c) % 3 === 0,
  (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0,
];

/** How hard a pattern is to read: long runs, blocks, shapes that look like a corner square, and too much dark or light. */
function penalty(m: boolean[][]): number {
  const n = m.length, lines = [...m, ...m.map((_, c) => m.map(row => row[c]))]; let sum = 0;
  for (const line of lines) {
    const s = line.map(x => (x ? '1' : '0')).join('');
    for (const run of s.match(/0{5,}|1{5,}/g) ?? []) sum += run.length - 2;
    for (let i = 0; i + 11 <= n; i++) { const part = s.slice(i, i + 11); if (part === '10111010000' || part === '00001011101') sum += 40; }
  }
  for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) if (m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) sum += 3;
  const dark = m.flat().filter(Boolean).length;
  return sum + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}

/** Rows of modules, true is dark. Leave four light modules around it. `mask` is only for checking one pattern; normally the best is chosen. */
export function qr(text: string, mask?: number): boolean[][] {
  const bytes = Array.from(text, c => c.charCodeAt(0)), v = CHECK.findIndex((_, i) => bytes.length * 8 + 4 + lengthBits(i + 1) <= dataBytes(i + 1) * 8) + 1;
  if (!v) throw new Error('Te lang voor een QR-code');
  if (bytes.some(b => b > 127)) throw new Error('Alleen gewone tekens in een QR-code');
  const n = v * 4 + 17, base = Array.from({ length: n }, () => new Array<boolean>(n).fill(false)), fixed = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const set = (r: number, c: number, dark: boolean) => { if (r >= 0 && c >= 0 && r < n && c < n) { base[r][c] = dark; fixed[r][c] = true; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [r, c] of [[3, 3], [3, n - 4], [n - 4, 3]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const far = Math.max(Math.abs(x), Math.abs(y)); set(r + y, c + x, far !== 2 && far !== 4); }
  const at = alignments(v), last = at.length - 1;
  at.forEach((r, i) => at.forEach((c, j) => { if ((i || j) && (i || j !== last) && (i !== last || j)) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(r + y, c + x, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
  if (v > 6) {
    let rest = v; for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >> 11) * 0x1f25);
    for (let i = 0, code = (v << 12) | rest; i < 18; i++) { const dark = ((code >> i) & 1) === 1, a = n - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, dark); set(b, a, dark); }
  }
  const format = (k: number) => {                                                  // level M is 00, so only the mask number is left
    let rest = k; for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >> 9) * 0x537);
    const code = ((k << 10) | rest) ^ 0x5412, bit = (i: number) => ((code >> i) & 1) === 1;
    for (let i = 0; i < 15; i++) {
      set(i < 6 ? i : i < 8 ? i + 1 : n - 15 + i, 8, bit(i));
      set(8, i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i, bit(i));
    }
    set(n - 8, 8, true);
  };
  format(0);
  const words = codewords(bytes, v), spots: [number, number][] = [];
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i++) for (const c of [right, right - 1]) { const r = up ? n - 1 - i : i; if (!fixed[r][c]) spots.push([r, c]); }
  }
  const draw = (k: number) => {
    format(k);
    const m = base.map(row => [...row]);
    spots.forEach(([r, c], i) => { m[r][c] = (((words[i >> 3] ?? 0) >> (7 - (i & 7))) & 1) === 1 !== MASKS[k](r, c); });
    return m;
  };
  if (mask !== undefined) return draw(mask);
  return MASKS.map((_, k) => draw(k)).map(m => ({ m, p: penalty(m) })).reduce((a, b) => (b.p < a.p ? b : a)).m;
}
