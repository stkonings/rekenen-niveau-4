// Exact fractions on BigInt: no floating point anywhere in a solution.
const gcd = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a || 1n; };
export class Q {
  readonly n: bigint; readonly d: bigint;
  constructor(n: bigint | number, d: bigint | number = 1n) {
    let a = BigInt(n), b = BigInt(d);
    if (b === 0n) throw new Error('deling door 0');
    if (b < 0n) { a = -a; b = -b; }
    const g = gcd(a, b); this.n = a / g; this.d = b / g;
  }
  add(o: Q) { return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o: Q) { return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o: Q) { return new Q(this.n * o.n, this.d * o.d); }
  div(o: Q) { return new Q(this.n * o.d, this.d * o.n); }
  cmp(o: Q) { const x = this.n * o.d - o.n * this.d; return x < 0n ? -1 : x > 0n ? 1 : 0; }
  eq(o: Q) { return this.n === o.n && this.d === o.d; }
  abs() { return this.n < 0n ? new Q(-this.n, this.d) : this; }
  isInt() { return this.d === 1n; }
  floor() { let r = this.n / this.d; if (this.n < 0n && r * this.d !== this.n) r -= 1n; return new Q(r); }
  ceil() { const f = this.floor(); return f.eq(this) ? f : f.add(new Q(1)); }
  round(dec: number) { const p = 10n ** BigInt(dec); return new Q(this.mul(new Q(p)).add(new Q(1, 2)).floor().n, p); } // half up, positive values
  cut(dec: number) { const p = 10n ** BigInt(dec); return new Q(this.mul(new Q(p)).floor().n, p); }
  fits(dec: number) { return this.round(dec).eq(this); }   // exact within dec decimals?
  num() { return Number(this.n) / Number(this.d); }        // only for the float cross-check
}
export const q = (n: number | bigint, d: number | bigint = 1) => new Q(n, d);
export const near = (x: Q, y: Q, promille = 1) => x.sub(y).abs().cmp(y.abs().mul(q(promille, 1000))) <= 0;
/** Dutch notation: decimal comma, thousands point. */
export function nl(x: Q, dec?: number): string {
  let k = dec ?? 0;
  if (dec === undefined) while (k < 6 && !x.fits(k)) k++;
  const r = x.round(k), p = 10n ** BigInt(k);
  const whole = (r.n * p) / r.d; const s = (whole / p).toString().replace(/\B(?=(\d{3})+$)/g, '.');
  return k ? `${s},${(whole % p).toString().padStart(k, '0')}` : s;
}
export const euro = (x: Q) => `€ ${x.isInt() ? nl(x, 0) : nl(x, 2)}`;

/** Stored form: whole numbers, because a BigInt cannot be written to a file as JSON. */
export type Fraction = { n: number; d: number };
export const toFraction = (x: Q): Fraction => ({ n: Number(x.n), d: Number(x.d) });
export const fromFraction = (f: Fraction) => new Q(f.n, f.d);
