import { Q, q } from '../core/q';
export type Tok = { v: Q; dec: number; pct: boolean; money: boolean; cut: boolean; unit: string; factor?: boolean };
type T = { t: 'num'; tok: Tok } | { t: 'op'; op: string } | { t: '=' } | { t: 'pair' } | { t: 'word'; w: string };
export type Node = { k: 'n'; tok: Tok } | { k: 'b'; op: '+' | '-' | 'x' | ':'; a: Node; b: Node };
export type Seg =
  | { kind: 'calc'; expr: Node; toks: Tok[]; stated: Tok; line: number; label?: Tok }
  | { kind: 'pair'; left: Tok; right: Tok; line: number };
export type Parsed = { segs: Seg[]; notes: { line: number; code: string; text: string }[] };
const NUM = /^(?:[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)/;
const VERBS = new Set(['kost', 'kosten', 'is', 'zijn', 'in', 'voor', 'duurt']);

export function readNumber(s: string): Q | null {
  const c = s.replace(/€|eur(o)?|\s/gi, '').replace(/,-+$/, '').replace(/%$/, '');
  const m = NUM.exec(c); if (!m || m[0].length !== c.length) return null;
  const [w, f = ''] = c.replace(/\./g, '').split(',');
  return new Q(BigInt(w + f), 10n ** BigInt(f.length));
}
function lex(src: string): T[] | string {
  let s = src.normalize('NFKC').toLowerCase().replace(/[−–—]/g, '-').replace(/[×✕*]/g, 'x').replace(/÷/g, ':')
    .replace(/≈/g, '=').replace(/→|->|=>/g, '»').replace(/…/g, '...');
  const out: T[] = [];
  let money = false;
  while (s.length) {
    let m: RegExpExecArray | null;
    if ((m = /^\s+/.exec(s))) { s = s.slice(m[0].length); continue; }
    if ((m = /^(€|eur\b)(\/[a-z]+)?/.exec(s))) { money = !m[2]; s = s.slice(m[0].length); continue; }
    if (/^\d/.test(s)) {
      m = NUM.exec(s)!; let rest = s.slice(m[0].length);
      if (/^\.\d/.test(rest)) return 'punt';                       // 35.85: point used as decimal sign
      const tok: Tok = { v: readNumber(m[0])!, dec: (m[0].split(',')[1] ?? '').length, pct: false, money, cut: false, unit: '' };
      money = false;
      let x: RegExpExecArray | null;
      if ((x = /^,-+/.exec(rest))) { tok.money = true; rest = rest.slice(x[0].length); }
      if ((x = /^\.{2,}/.exec(rest))) { tok.cut = true; rest = rest.slice(x[0].length); }
      if ((x = /^\s*%/.exec(rest))) { tok.pct = true; rest = rest.slice(x[0].length); }
      out.push({ t: 'num', tok }); s = rest; continue;
    }
    if (/^x(?![a-zà-ÿ])/.test(s)) { out.push({ t: 'op', op: 'x' }); s = s.slice(1); continue; }
    if ((m = /^[a-zà-ÿ']+[23]?(\/[a-z]+)?/.exec(s))) {
      const w = m[0]; s = s.slice(w.length);
      if (w === 'x' || w === 'keer' || w === 'maal') out.push({ t: 'op', op: 'x' });
      else if (w === 'van') { const p = out[out.length - 1]; if (p?.t === 'num' && p.tok.pct) out.push({ t: 'op', op: 'x' }); }
      else if (w === 'euro') { const p = out[out.length - 1]; if (p?.t === 'num') p.tok.money = true; }
      else { const p = out[out.length - 1]; if (p?.t === 'num' && !p.tok.unit && !VERBS.has(w)) p.tok.unit = w; else out.push({ t: 'word', w }); }
      continue;
    }
    const c = s[0]; s = s.slice(1);
    if (c === '=') out.push({ t: '=' }); else if (c === '»') out.push({ t: 'pair' });
    else if (c === '/' || c === ':') out.push({ t: 'op', op: ':' });
    else if ('+-()'.includes(c)) out.push({ t: 'op', op: c });
    else if (c === ',' || c === '.' || c === '?' || c === '!' || c === '"') continue;
    else return 'teken';
  }
  return out;
}
function parseExpr(ts: T[]): Node | null {
  let i = 0;
  const peek = () => { while (ts[i]?.t === 'word') i++; const t = ts[i]; return t?.t === 'op' ? t.op : t ? t.t : ''; };
  const atom = (): Node | null => {
    const p = peek();
    if (p === '(') { i++; const e = sum(); if (peek() !== ')') return null; i++; return e; }
    const t = ts[i]; if (t?.t === 'num') { i++; return { k: 'n', tok: t.tok }; } return null;
  };
  const prod = (): Node | null => { let a = atom(); while (a && (peek() === 'x' || peek() === ':')) { const op = peek() as 'x' | ':'; i++; const b = atom(); if (!b) return null; a = { k: 'b', op, a, b }; } return a; };
  const sum = (): Node | null => { let a = prod(); while (a && (peek() === '+' || peek() === '-')) { const op = peek() as '+' | '-'; i++; const b = prod(); if (!b) return null; a = { k: 'b', op, a, b }; } return a; };
  const e = sum(); return e && peek() === '' ? e : null;
}
export const toks = (n: Node): Tok[] => n.k === 'n' ? [n.tok] : [...toks(n.a), ...toks(n.b)];
function markFactors(n: Node) { if (n.k === 'b') { if (n.op === 'x') { if (n.a.k === 'n') n.a.tok.factor = true; if (n.b.k === 'n') n.b.tok.factor = true; } if (n.op === ':' && n.b.k === 'n') n.b.tok.factor = true; markFactors(n.a); markFactors(n.b); } }
const first = (n: Node): Tok => n.k === 'n' ? n.tok : first(n.a);

export function parseWorking(text: string): Parsed {
  const segs: Seg[] = [], notes: Parsed['notes'] = [];
  text.split(/\n/).forEach((raw, idx) => {
    for (const part of raw.split(/;|\bdus\b|,(?=\s)/i)) {
      if (!part.trim()) continue;
      const p = readPart(part, idx + 1); segs.push(...p.segs); notes.push(...p.notes);
    }
  });
  return { segs, notes };
}
/** A description may stand before a sum: 'prijs per kilo: 7,20 : 3 = 2,40' or 'btw = 459,80 - 380 = 79,80'.
 *  The colon is also the division sign, so the reading whose sum comes closest wins. If none is close, a colon written
 *  as punctuation (no space before, a space after) ends the description. */
function readPart(part: string, line: number): Parsed {
  const whole = parsePart(part, line);
  if (/^\s*antwoord\b/i.test(part) && !whole.segs.some(s => s.kind === 'pair') && !/=.*=|[-+x*\/:].*=/.test(part.replace(/^\s*antwoord\s*[:=]?/i, ''))) return { segs: [], notes: [] };
  const eq = part.indexOf('='), options: { rest: string; tight: boolean }[] = [];
  for (let i = part.indexOf(':'); i > 0 && i < eq; i = part.indexOf(':', i + 1)) {
    const label = part.slice(0, i); if (/[a-zà-ÿ]{2}|%|\?/i.test(label)) options.push({ rest: part.slice(i + 1), tight: /\S$/.test(label) && /^\s/.test(part.slice(i + 1)) });
  }
  if (part.indexOf('=', eq + 1) > 0 && /[a-zà-ÿ]{2}/i.test(part.slice(0, eq))) options.push({ rest: part.slice(eq + 1), tight: true });
  if (!options.length) return whole;
  const read = [{ tight: false, p: whole }, ...options.map(o => ({ tight: o.tight, p: parsePart(o.rest, line) }))].map(o => ({ ...o, off: offBy(o.p) }));
  const best = read.reduce((x, y) => y.off < x.off ? y : x);
  return best.off < 0.02 ? best.p : read.find(o => o.tight && o.p.segs.some(s => s.kind === 'calc'))?.p ?? whole;
}
/** Largest relative difference between a sum and its typed result; only used to choose a reading, never to score. */
const offBy = (p: Parsed): number => {
  const cs = p.segs.filter((s): s is Extract<Seg, { kind: 'calc' }> => s.kind === 'calc');
  return cs.length ? Math.max(...cs.map(s => { const w = s.stated.v.num() || 1e-9; return Math.min(Infinity, ...readings(s.expr, () => undefined).flatMap(x => s.stated.pct ? [x.num(), x.num() * 100] : [x.num()]).map(x => Math.abs(x - w) / Math.abs(w))); })) : Infinity;
};
function parsePart(part: string, line: number): Parsed {
  const segs: Seg[] = [], notes: Parsed['notes'] = [], out = { segs, notes };
  const lx = lex(part);
  if (lx === 'punt') { notes.push({ line, code: 'punt', text: 'Gebruik een komma: 35,85 en niet 35.85.' }); return out; }
  if (typeof lx === 'string') { notes.push({ line, code: 'niet-gelezen', text: 'Deze regel kan de app niet lezen.' }); return out; }
  const nums = lx.filter(t => t.t === 'num'), hasOp = lx.some(t => t.t === 'op'), hasEq = lx.some(t => t.t === '=');
  if (!nums.length) { notes.push({ line, code: 'uitleg', text: 'Uitleg: niet automatisch nagekeken.' }); return out; }
  if (!hasOp && nums.length === 2) { // 1 mango = 1,20 | 1% -> 0,80 | 6 mango's kosten 7,20
    const [l, r] = nums.map(t => (t as { tok: Tok }).tok); segs.push({ kind: 'pair', left: l, right: r, line }); return out;
  }
  if (!hasOp && !hasEq && nums.length === 1) return out;             // 'dus 6 zakken'
  if (!hasEq) { notes.push({ line, code: 'geen-uitkomst', text: 'Schrijf ook de uitkomst op, met =.' }); return out; }
  const sides: T[][] = [[]]; lx.forEach(t => { if (t.t === '=' || t.t === 'pair') sides.push([]); else sides[sides.length - 1].push(t); });
  const nodes = sides.map(parseExpr);
  if (nodes.some(n => !n)) { notes.push({ line, code: 'niet-gelezen', text: 'Deze regel kan de app niet lezen.' }); return out; }
  let label: Tok | undefined;
  nodes.forEach((n, i) => {
    if (n!.k === 'n') { if (i === 0) label = n!.tok; return; }
    const next = nodes[i + 1]; if (!next) return;
    if (next.k === 'b') notes.push({ line, code: 'breiwerk', text: 'Begin na elke uitkomst een nieuwe regel.' });
    markFactors(n!);
    segs.push({ kind: 'calc', expr: n!, toks: toks(n!), stated: first(next), line, label });
  });
  if (toksPctAdd(nodes as Node[])) notes.push({ line, code: 'plus-procent', text: 'Schrijf eerst op hoeveel dat percentage is.' });
  return out;
}
function toksPctAdd(ns: Node[]): boolean { const f = (n: Node): boolean => n.k === 'b' && (((n.op === '+' || n.op === '-') && n.b.k === 'n' && n.b.tok.pct && !toks(n.a).some(t => t.pct)) || f(n.a) || f(n.b)); return ns.some(f); }
/** All sensible readings of a typed expression: percent sign as :100 or as plain number; typed value or unrounded earlier result. */
export function readings(n: Node, carry: (t: Tok) => Q | undefined): Q[] {
  const ev = (m: Node, pct: boolean, full: boolean): Q => {
    if (m.k === 'n') { const b = (full && carry(m.tok)) || m.tok.v; return pct && m.tok.pct ? b.div(q(100)) : b; }
    const a = ev(m.a, pct, full), b = ev(m.b, pct, full);
    return m.op === '+' ? a.add(b) : m.op === '-' ? a.sub(b) : m.op === 'x' ? a.mul(b) : a.div(b);
  };
  const out: Q[] = [];
  for (const p of [false, true]) for (const f of [false, true]) try { out.push(ev(n, p, f)); } catch { /* deling door 0 */ }
  return out;
}
