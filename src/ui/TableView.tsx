import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Field } from '../learning/exercise';

/** The verhoudingstabel with arrows. A slot is a fixed text, a field to fill in, or still empty. */
export type Slot = { text?: string; field?: Field };
export interface TableSlots { a: Slot; b: Slot; c: Slot; op1t: Slot; op1b: Slot; m: Slot; op2t: Slot; op2b: Slot; x: Slot }
type ArrowState = 'todo' | 'now' | 'done';
interface Props {
  rows: [string, string]; slots: TableSlots; arrows: [ArrowState, ArrowState]; small?: boolean; plain?: boolean;   // plain: without arrows
  renderField?: (field: Field, label: string) => ReactNode;
}

export function TableView({ rows, slots, arrows, small, plain, renderField }: Props) {
  const box = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null), [first, second] = arrows;
  useLayoutEffect(() => {
    const vt = box.current!, draw = () => { if (svg.current) svg.current.innerHTML = arrowPaths(vt, [first, second]); };
    draw();
    const watch = new ResizeObserver(draw);
    watch.observe(vt);
    return () => watch.disconnect();
  });
  const names: Partial<Record<Field, string>> = {
    a: `${rows[0]}, linker kolom`, b: `${rows[1]}, linker kolom`, c: `${rows[0]}, rechter kolom`,
    op1t: 'Pijl boven, naar 1', op1b: 'Pijl onder, naar 1', m: `${rows[1]} bij 1`,
    op2t: 'Pijl boven, van 1 naar rechts', op2b: 'Pijl onder, van 1 naar rechts', x: `${rows[1]}, rechter kolom`,
  };
  const slot = (s: Slot, cls: string) => (
    <div className={cls}>{s.field && renderField ? renderField(s.field, names[s.field] ?? '') : <span className={`val ${s.text ? '' : 'wait'}`}>{s.text ?? ''}</span>}</div>
  );
  return (
    <div className={`vt ${small ? 'small' : ''} ${plain ? 'plain' : ''}`} role="group" aria-label="Verhoudingstabel" ref={box}>
      <div className="one-bg" style={{ gridColumn: '4/6' }} />
      <svg aria-hidden="true" ref={svg} />
      <div className="lab" style={{ gridArea: '2/1' }}>{rows[0]}</div><div className="lab" style={{ gridArea: '3/1' }}>{rows[1]}</div>
      <div className="bar-h" style={{ gridColumn: '2/8' }} /><div className="rule" style={{ gridColumn: '2/8' }} />
      {slot(slots.a, 'cell top cA')}{slot(slots.b, 'cell low cA')}{slot(slots.c, 'cell top cB')}
      <div className="cell top c1"><span className="fixed-one">1<small>tussenstap</small></span></div>
      {slot(slots.op1t, 'op top o1')}{slot(slots.op1b, 'op low o1')}{slot(slots.m, 'cell low c1')}
      {slot(slots.op2t, 'op top o2')}{slot(slots.op2b, 'op low o2')}{slot(slots.x, 'cell low cB')}
    </div>
  );
}

/** Arrows follow the measured cells, so they fit every width. Dashed = still to do. */
function arrowPaths(vt: HTMLElement, states: ArrowState[]): string {
  const box = vt.getBoundingClientRect();
  const at = (sel: string) => {
    const r = vt.querySelector(sel)!.getBoundingClientRect();
    return { l: r.left - box.left, r: r.right - box.left, t: r.top - box.top, b: r.bottom - box.top, x: (r.left + r.right) / 2 - box.left, y: (r.top + r.bottom) / 2 - box.top };
  };
  let d = '';
  for (const low of [false, true]) {
    const row = low ? '.low' : '.top', cells = ['.cA', '.c1', '.cB'].map(c => at(`.cell${row}${c}`));
    states.forEach((state, i) => {
      const sel = `.op${row}.o${i + 1} > *`, op = at(sel), from = cells[i], to = cells[i + 1];
      if (vt.querySelector(sel)!.matches('.wait')) op.l = op.r = op.x;            // nothing on the arrow, so no gap in it
      const off = Math.min(12, (to.x - from.x) * 0.07), y = low ? from.b : from.t, dir = low ? 1 : -1, tip = y + dir * 4;
      const x1 = from.x + (i ? off : 0), x2 = to.x - (i ? 0 : off);
      d += `<path class="${state}" d="M${x1} ${y}Q${x1} ${op.y} ${op.l} ${op.y}"/><path class="${state}" d="M${op.r} ${op.y}Q${x2} ${op.y} ${x2} ${tip}"/>`
        + `<path class="head ${state}" d="M${x2 - 5} ${tip + dir * 7}L${x2} ${tip}L${x2 + 5} ${tip + dir * 7}"/>`;
    });
  }
  return d;
}
