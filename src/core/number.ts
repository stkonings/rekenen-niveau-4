import { Q } from './q';

/** Reading a number the way it is typed in Dutch: comma for decimals, point only between thousands. */
export type Read =
  | { kind: 'leeg' }
  | { kind: 'fout' }
  | { kind: 'punt'; value: Q; fixed: string }                                    // 7.50: understood, but the exam marks it wrong
  | { kind: 'ok'; value: Q; dec: number; cut: boolean; grouped: boolean };       // cut: typed with dots, 1,3333...

const toQ = (whole: string, decimals: string) => new Q(BigInt((whole || '0') + decimals), 10n ** BigInt(decimals.length));

export function readCell(raw: string): Read {
  let s = raw.replace(/[€\s]/g, '').replace(/…/g, '...');
  if (!s) return { kind: 'leeg' };
  const cut = /\.{2,}$/.test(s);
  s = s.replace(/\.{2,}$/, '');
  let m: RegExpExecArray | null;
  if ((m = /^([1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d+))?$/.exec(s))) {
    return { kind: 'ok', value: toQ(m[1].replace(/\./g, ''), m[2] ?? ''), dec: (m[2] ?? '').length, cut, grouped: true };
  }
  if ((m = /^(\d*),(\d+)$/.exec(s)) || (m = /^(\d+)$/.exec(s))) {
    return { kind: 'ok', value: toQ(m[1], m[2] ?? ''), dec: (m[2] ?? '').length, cut, grouped: false };
  }
  if ((m = /^(\d*)\.(\d+)$/.exec(s))) return { kind: 'punt', value: toQ(m[1], m[2]), fixed: `${m[1] || '0'},${m[2]}` };
  return { kind: 'fout' };
}

export type Sign = ':' | 'x' | '+' | '-' | '';
/** The text on an arrow: ": 6", "x 10". */
export function readOperation(raw: string): { sign: Sign; number: Read } {
  const m = /^\s*([:x+-])?\s*(.*)$/.exec(raw)!;
  return { sign: (m[1] ?? '') as Sign, number: readCell(m[2]) };
}

/** Puts the last typed sign in front and accepts the signs of a keyboard. `before` is the text before this change. */
export function tidyOperation(raw: string, before: string): string {
  const s = raw.replace(/[/÷]/g, ':').replace(/[*×X]/g, 'x').replace(/[−–]/g, '-');
  const signs = s.match(/[:x+-]/g), digits = s.replace(/[^\d.,]/g, '');
  if (!digits && before && !/\d/.test(before) && s.length < before.length) return '';
  return (signs ? signs[signs.length - 1] + ' ' : '') + digits;
}
