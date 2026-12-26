import type { ReactNode } from 'react';
import { DeleteIcon, NextIcon } from './icons';

/** Own number keys for touch. Digits stand as on a calculator and never move between steps. */
export type KeyName = string;
interface Props { mode: 'tabel' | 'regel'; isArrow: boolean; onKey: (key: KeyName) => void }
export function Keys({ mode, isArrow, onKey }: Props) {
  const key = (name: KeyName, area: string, cls = '', label?: string, face: ReactNode = name, off = false) => (
    <button key={name} type="button" className={`key ${cls}`} tabIndex={-1} style={{ gridArea: area }} aria-label={label} disabled={off}
      onMouseDown={e => e.preventDefault()} onClick={() => onKey(name)}>{face}</button>
  );
  const table = mode === 'tabel';
  return (
    <div className="pad" role="group" aria-label="Rekentoetsen">
      {[7, 8, 9, 4, 5, 6, 1, 2, 3].map((n, i) => key(String(n), `${Math.floor(i / 3) + 1}/${(i % 3) + 1}`))}
      {key('0', '4/1/5/3')}{key(',', '4/3', '', 'komma', ',', table && isArrow)}
      {key(':', '1/4', 'sign', 'delen door', ':', table && !isArrow)}{key('x', '2/4', 'sign', 'keer', 'x', table && !isArrow)}
      {table ? <>
        {key('del', '1/5/3/6', 'sign', 'wissen', <DeleteIcon />)}{key('...', '3/4/4/6', 'sign', 'puntjes', '…', isArrow)}{key('next', '4/4/5/6', 'word', 'volgend vak', <>Volgend vak<NextIcon /></>)}
      </> : <>
        {key('+', '3/4', 'sign', 'plus')}{key('-', '4/4', 'sign', 'min')}
        {key('del', '1/5', 'sign', 'wissen', <DeleteIcon />)}{key('=', '2/5', 'sign', 'is')}{key('...', '3/5', 'sign', 'puntjes', '…')}{key('next', '4/5', 'word', 'volgende regel', 'nieuwe regel')}
      </>}
    </div>
  );
}
