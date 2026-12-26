import { Q, nl, q } from '../core/q';
export type Tok = { v: Q; dec: number; pct: boolean; money: boolean; cut: boolean; unit: string; factor?: boolean };
type T = { t: 'num'; tok: Tok } | { t: 'op'; op: string } | { t: '=' } | { t: 'pair' } | { t: 'word'; w: string };
export type Node = { k: 'n'; tok: Tok } | { k: 'b'; op: '+' | '-' | 'x' | ':'; a: Node; b: Node };
export type Seg =
  | { kind: 'calc'; expr: Node; toks: Tok[]; stated: Tok; line: number; label?: Tok }
  | { kind: 'pair'; left: Tok; right: Tok; line: number };
export type Parsed = { segs: Seg[]; notes: { line: number; code: string; text: string }[] };
const NUM = /^(?:[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)/;
/** Between a number and a sum these mean the same as '=': '10 broodjes kosten 0,75 x 10 = 7,50'. */
const EQUALS = new Set(['kost', 'kosten', 'is', 'zijn', 'wordt', 'duurt', 'duren', 'afgerond', 'ongeveer']);
/** After a result these start a remark: '= 7,50 voor 10 broodjes'. */
const REMARK = new Set(['voor', 'per', 'bij']);
const VERBS = new Set([...EQUALS, ...REMARK, 'in']);                // words that are never a unit

export function readNumber(s: string): Q | null {
  const c = s.replace(/€|eur(o)?|\s/gi, '').replace(/,-+$/, '').replace(/%$/, '');
  const m = NUM.exec(c); if (!m || m[0].length !== c.length) return null;
  const [w, f = ''] = c.replace(/\./g, '').split(',');
  return new Q(BigInt(w + f), 10n ** BigInt(f.length));
}
function lex(src: string): T[] | string {
  let s = src.normalize('NFKC').toLowerCase().replace(/[−–—]/g, '-').replace(/[×✕*]/g, ' x ').replace(/([a-z])x(?=[\d€])/g, '$1 x ').replace(/÷/g, ':')
    .replace(/≈/g, '=').replace(/→|-+>|=+>/g, '»').replace(/\b(?:ge)?dee?l(?:d|en) door\b/g, ':').replace(/…/g, '...');
  const out: T[] = [];
  let money = false;
  while (s.length) {
    let m: RegExpExecArray | null;
    if ((m = /^\s+/.exec(s))) { s = s.slice(m[0].length); continue; }
    if ((m = /^(€|eur\b)(\/[a-z]+)?/.exec(s))) { money = !m[2]; s = s.slice(m[0].length); continue; }
    if (/^,\d/.test(s) && out[out.length - 1]?.t !== 'num' && out[out.length - 1]?.t !== 'word') s = `0${s}`;      // ',75'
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
      else if (/^(cents?|ct)$/.test(w)) { const p = out[out.length - 1]; if (p?.t === 'num') Object.assign(p.tok, { v: p.tok.v.div(q(100)), dec: p.tok.dec + 2, money: true }); }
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
const amount = (n: Node): number => { if (n.k === 'n') return n.tok.v.num(); const a = amount(n.a), b = amount(n.b); return n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === 'x' ? a * b : a / b; };

export function parseWorking(text: string): Parsed {
  const segs: Seg[] = [], notes: Parsed['notes'] = [];
  text.split(/\n/).forEach((raw, idx) => {
    let line = raw.replace(/^\s*(?:stap\s*\d+\s*[:.)]?|[\da-z][).]|[-•*])\s+/i, '');           // a list: '1) ...', 'stap 1 ...', '- ...'
    const before = segs[segs.length - 1];                            // 'x 10 = 7,50' goes on with the result of the line above, as on a calculator
    if (before?.kind === 'calc' && /^\s*[x×*:/÷]\s*\d/i.test(line)) line = `${nl(before.stated.v, before.stated.dec)}${before.stated.cut ? '...' : ''} ${line}`;
    for (const part of line.replace(/([^.])\.\s+(?=[\d€])/g, '$1;').split(/[;|]|\b(?:dus|want|dan)\b|\ben\b(?=.*=)|,(?=\s)/i)) {
      if (!part.trim()) continue;
      const p = readPart(part, idx + 1); segs.push(...p.segs); notes.push(...p.notes);
    }
  });
  return { segs, notes };
}
/** A description may stand before a sum: 'prijs per kilo: 7,20 : 3 = 2,40' or 'btw = 459,80 - 380 = 79,80'.
 *  The colon is also the division sign, so a reading whose sums come out wins, the one with most sums first. If there is none, a colon written
 *  as punctuation (no space before, a space after) ends the description. */
function readPart(part: string, line: number): Parsed {
  const whole = parsePart(part, line);
  if (/^\s*antwoord\b/i.test(part) && !whole.segs.some(s => s.kind === 'pair') && !/=.*=|[-+x*\/:].*=/.test(part.replace(/^\s*antwoord\s*[:=]?/i, ''))) return { segs: [], notes: [] };
  const eq = part.indexOf('='), options: { rest: string; tight: boolean }[] = [];
  for (let i = part.indexOf(':'); i > 0 && i < eq; i = part.indexOf(':', i + 1)) {
    const label = part.slice(0, i); if (/[a-wyzà-ÿ]|%|\?/i.test(label)) options.push({ rest: part.slice(i + 1), tight: /\S$/.test(label) && /^\s/.test(part.slice(i + 1)) });
  }
  if (part.indexOf('=', eq + 1) > 0 && /[a-zà-ÿ]{2}/i.test(part.slice(0, eq)) && !/\d.*[-+x*×:/÷].*\d/i.test(part.slice(0, eq))) options.push({ rest: part.slice(eq + 1), tight: true });
  if (!options.length) return whole;
  const read = [{ tight: false, p: whole }, ...options.map(o => ({ tight: o.tight, p: parsePart(o.rest, line) }))].map(o => ({ ...o, off: offBy(o.p) }));
  const sums = (o: { p: Parsed }) => o.p.segs.filter(s => s.kind === 'calc').length, close = read.filter(o => o.off < 0.02);
  return close.length ? close.reduce((x, y) => sums(y) > sums(x) || (sums(y) === sums(x) && y.tight && !x.tight) ? y : x).p : read.find(o => o.tight && o.p.segs.some(s => s.kind === 'calc'))?.p ?? whole;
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
  const nums = lx.filter(t => t.t === 'num'), hasOp = lx.some(t => t.t === 'op');
  if (hasOp) lx.forEach((t, i) => { if (t.t === 'word' && EQUALS.has(t.w) && lx.slice(0, i).some(y => y.t === 'num') && lx.slice(i).find(y => y.t !== 'word')?.t === 'num') lx[i] = { t: '=' }; });
  if (lx[0]?.t === '=') lx.shift();                                   // '= 0,75 x 10 = 7,50'
  const hasEq = lx.some(t => t.t === '=');
  if (!nums.length) { notes.push({ line, code: 'uitleg', text: 'Uitleg: niet automatisch nagekeken.' }); return out; }
  if (!hasOp && nums.length === 2) { // 1 mango = 1,20 | 1% -> 0,80 | 6 mango's kosten 7,20
    const [l, r] = nums.map(t => (t as { tok: Tok }).tok); segs.push({ kind: 'pair', left: l, right: r, line }); return out;
  }
  if (!hasOp && !hasEq && nums.length === 1) return out;             // 'dus 6 zakken'
  if (!hasOp && !hasEq) { notes.push({ line, code: 'uitleg', text: 'Uitleg: niet automatisch nagekeken.' }); return out; }
  if (!hasEq) { notes.push({ line, code: 'geen-uitkomst', text: 'Schrijf ook de uitkomst op, met =.' }); return out; }
  const sides: T[][] = [[]]; lx.forEach(t => { if (t.t === '=' || t.t === 'pair') sides.push([]); else sides[sides.length - 1].push(t); });
  const end = sides[sides.length - 1], remark = end.findIndex((t, i) => i > 0 && ((t.t === 'op' && t.op === '(') || (t.t === 'word' && REMARK.has(t.w))));
  if (remark > 0 && end[0].t === 'num' && end.slice(1, remark).every(t => t.t === 'word')) end.splice(remark);
  if (!end.length && sides.slice(0, -1).every(parseExpr)) { notes.push({ line, code: 'geen-uitkomst', text: 'Schrijf ook de uitkomst op, met =.' }); return out; }
  const nodes = sides.map(parseExpr);
  if (nodes.some(n => !n)) { notes.push({ line, code: 'niet-gelezen', text: 'Deze regel kan de app niet lezen.' }); return out; }
  let label: Tok | undefined;
  const away = (x: number, y: number) => Math.abs(x / y - 1), near = (x: number, y: number, by: number) => away(x, y) < by;
  /** The side with the result of a sum. In '4,50 : 6 x 10 = 0,75 x 10 = 7,50' both sums are equal, so for both it is the last number. */
  const result = (i: number): Node => { const next = nodes[i + 1]!; return nodes[i + 2] && near(amount(next), amount(nodes[i]!), 0.005) ? result(i + 1) : next; };
  const tail = nodes[nodes.length - 1]!;
  if (tail.k === 'b') {
    const [head] = nodes;                                            // '7,50 = 0,75 x 10' has its result in front; '10 broodjes = 0,75 x 10' has none
    if (nodes.length === 2 && head!.k === 'n' && near(amount(tail), amount(head!), 0.02)) { markFactors(tail); segs.push({ kind: 'calc', expr: tail, toks: toks(tail), stated: head!.tok, line }); return out; }
    notes.push({ line, code: 'geen-uitkomst', text: 'Schrijf ook de uitkomst op, met =.' });
  }
  nodes.forEach((n, i) => {
    if (n!.k === 'n') { if (i === 0) label = n!.tok; return; }
    const next = nodes[i + 1]; if (!next) return;
    markFactors(n!);
    const end = result(i), off = (t: Tok) => away(t.v.num(), amount(n!)), best = toks(end).reduce((x, y) => off(y) < off(x) ? y : x), stated = off(best) < 0.02 ? best : first(end);           // '4,50 : 6 = 10 x 0,75 = 7,50'
    if (next.k === 'b' && end === next) notes.push({ line, code: 'breiwerk', text: 'Begin na elke uitkomst een nieuwe regel.' });
    segs.push({ kind: 'calc', expr: n!, toks: toks(n!), stated, line, label });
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
