import type { CSSProperties, ReactNode } from 'react';
import { SESSION_SIZE } from '../learning/progress';

/** One flat picture per situation, on a colour of its own. Bright yellow is left out: that colour only ever means "1". */
const K = '#173e4a', W = '#fff', T = '#e2583b', C = '#d98d4b', L = '#f1bd86', G = '#2f8059', M = '#86c49c', S = '#5f9fc6', P = '#f2a496', B = '#8a5535', N = '#c3d3d8';
const line = (d: string, stroke: string, width = 3) => <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
const SITUATIONS: Record<string, [tint: string, picture: ReactNode]> = {
  broodjes: ['#fbe0cd', <>
    <path d="M27 62c0-16 10-25 24-25s24 9 24 25z" fill={C} />{line('M43 46l4 9M53 44l4 9', '#fff1df')}
    <path d="M5 87c0-17 10-26 24-26s24 9 24 26z" fill={L} />{line('M21 70l4 9M31 68l4 9', '#fff8ee')}
    <path d="M49 87c0-17 10-26 24-26s23 9 23 26z" fill="#e6a262" />{line('M65 70l4 9M75 68l4 9', '#fff1df')}
    <rect x="2" y="86" width="96" height="7" rx="3.5" fill={B} /></>],
  museum: ['#f8d9d6', <>
    <path d="M46 12l40 23H6z" fill={K} /><circle cx="46" cy="27" r="4.5" fill={P} /><path d="M10 35h72v7H10z" fill={W} /><path d="M12 42h68v38H12z" fill="#b9d3da" />
    <path d="M14 42h9v38h-9zM32 42h9v38h-9zM51 42h9v38h-9zM69 42h9v38h-9z" fill={W} /><path d="M5 80h82v6H5zM1 86h90v7H1z" fill={K} />
    <g transform="rotate(-14 74 72)"><path d="M54 60h42v8a4 4 0 0 0 0 8v8H54v-8a4 4 0 0 0 0-8z" fill={T} />{line('M64 68h16M64 76h10', '#ffe3da')}</g></>],
  soep: ['#d3e9dc', <>
    {line('M32 34c-5-5 5-9 0-15M47 32c-5-6 5-11 0-18M62 34c-5-5 5-9 0-15', W, 3.5)}<path d="M66 44L88 16" stroke={B} strokeWidth="5" strokeLinecap="round" />
    <path d="M12 50h70v24a17 17 0 0 1-17 17H29a17 17 0 0 1-17-17z" fill={K} /><path d="M2 56h12v7H2zM80 56h12v7H80z" fill={K} /><rect x="9" y="43" width="76" height="9" rx="4.5" fill={T} />{line('M22 60v13', '#5d8791', 4)}
    <circle cx="80" cy="81" r="12" fill={T} /><path d="M80 72l3-5 1 5 5-1-4 4-5 1-5-1-4-4 5 1 1-5z" fill={G} /></>],
  verf: ['#cfe4f4', <>
    {line('M20 44C20 6 72 6 72 44', K)}<path d="M16 42h60l-6 50H22z" fill={W} /><path d="M20 72h52l-2 14H22z" fill={N} /><ellipse cx="46" cy="42" rx="30" ry="8" fill={T} />
    <path d="M24 45h22v14a4.5 4.5 0 0 1-9 0v-4a3 3 0 0 0-6 0v11a3.5 3.5 0 0 1-7 0z" fill={T} />
    <g transform="rotate(18 86 70)"><rect x="81" y="34" width="8" height="28" rx="4" fill={C} /><path d="M75 60h20v10H75z" fill={K} /><path d="M75 70h20v14l-5-3-5 5-5-5-5 3z" fill={T} /></g></>],
  loon: ['#dbe8cf', <>
    <circle cx="36" cy="38" r="30" fill={K} /><circle cx="36" cy="38" r="23" fill={W} />{line('M36 23v16l10 7', T, 4)}
    <g transform="rotate(-9 62 72)"><rect x="28" y="58" width="66" height="32" rx="4" fill={G} /><rect x="33" y="63" width="56" height="22" rx="2" fill={M} /><circle cx="61" cy="74" r="8" fill={G} /></g>
    <circle cx="24" cy="83" r="10" fill={C} /><circle cx="24" cy="83" r="5.5" fill={L} /></>],
  benzine: ['#d9e3ee', <>
    <path d="M4 78V64c0-6 4-9 9-10l13-2 12-17c2-3 5-4 9-4h19c4 0 7 2 9 5l9 16 6 1c5 1 8 4 8 9v16z" fill={T} /><path d="M33 52l9-13c1-2 3-2 5-2h6v15zM58 37h8c2 0 3 1 4 2l8 13H58z" fill="#d9f0f5" />
    {line('M58 60h7', K)}<path d="M90 60h8v6h-8z" fill={L} /><circle cx="26" cy="79" r="11" fill={K} /><circle cx="26" cy="79" r="4.5" fill={N} /><circle cx="76" cy="79" r="11" fill={K} /><circle cx="76" cy="79" r="4.5" fill={N} />
    {line('M2 92h96', '#8fa7b8')}</>],
  stof: ['#f6d8e0', <>
    <path d="M22 34h64v50c-8 7-14-3-22 3s-13-4-21 2-13-3-21 1z" fill={S} /><path d="M33 34h7v54c-3 1-5 2-7 1zM55 34h7v54c-3 0-5-2-7-2zM76 34h6v53c-2 1-4 1-6 0z" fill="#d5eaf5" />
    <rect x="12" y="16" width="78" height="24" rx="12" fill={K} /><rect x="16" y="16" width="74" height="24" rx="12" fill={S} /><path d="M33 16h7v24h-7zM55 16h7v24h-7z" fill="#d5eaf5" /><circle cx="20" cy="28" r="12" fill={W} />{line('M20 28c0-3 5-2 5 2s-9 6-11-1 5-10 10-7', K, 2)}</>],
  appels: ['#d8ecd2', <>
    <circle cx="30" cy="47" r="19" fill={T} /><circle cx="70" cy="47" r="19" fill={T} /><circle cx="50" cy="41" r="20" fill={M} />{line('M30 30l2-7M70 30l-2-7M50 24l1-9', B)}<path d="M51 17c3-8 11-9 16-7-2 7-9 10-16 7z" fill={G} />{line('M19 45c1-5 4-8 8-9M59 45c1-5 4-8 7-9', '#f6b3a3')}
    <path d="M6 54h88v11H6zM9 68h82v11H9zM12 82h76v11H12z" fill={C} /><path d="M10 54h9l3 39h-9zM81 54h9l-3 39h-9z" fill={B} /></>],
  planten: ['#f9dfcf', <>
    {line('M50 66V30M50 58C42 50 38 48 30 47M50 52c8-8 12-10 20-11', G)}<path d="M50 36c-11-9-10-22 0-32 10 10 11 23 0 32z" fill={G} /><path d="M35 50C21 53 11 46 8 33c13-2 25 4 27 17z" fill={M} /><path d="M64 44c0-14 11-22 27-21 0 15-12 23-27 21z" fill={M} />{line('M50 14v14M15 38l13 8M84 28L71 40', '#d8efdf', 2)}
    <path d="M27 60h46v10H27z" fill="#b9432a" /><path d="M31 70h38l-5 23H36z" fill={T} /></>],
  hond: ['#cde7ea', <>
    <path d="M16 93c-3-24 6-38 23-38s25 14 23 38z" fill={C} /><path d="M29 93V76M49 93V76" stroke={B} strokeWidth="2.5" strokeLinecap="round" /><path d="M20 58h38v7H20z" fill={T} /><rect x="16" y="14" width="46" height="46" rx="21" fill={C} /><path d="M20 20C8 20 4 36 9 50c8 1 14-8 15-18zM58 20c12 0 16 16 11 30-8 1-14-8-15-18z" fill={B} />
    <ellipse cx="39" cy="47" rx="12" ry="10" fill="#fff1e2" /><path d="M33 41h12l-6 6z" fill={K} stroke={K} strokeWidth="2" strokeLinejoin="round" /><circle cx="31" cy="33" r="2.8" fill={K} /><circle cx="47" cy="33" r="2.8" fill={K} />
    <path d="M70 79c2-8 24-8 26 0z" fill={B} /><path d="M66 78h34l-5 15H71z" fill={W} /></>],
  printer: ['#dde6e4', <>
    <path d="M27 10h46v36H27z" fill={W} />{line('M35 20h30M35 28h30', N)}<rect x="8" y="38" width="84" height="40" rx="8" fill={K} /><path d="M8 58h84v12a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" fill="#2c5f6e" /><circle cx="80" cy="48" r="3.5" fill={M} /><circle cx="70" cy="48" r="3.5" fill={P} />
    <path d="M22 62h56v31H22z" fill={W} />{line('M30 71h26M30 78h34', N)}<path d="M30 83h14v5H30z" fill={T} /></>],
  schoonmaak: ['#cbeae4', <>
    <path d="M8 56h48l-5 37H13z" fill={S} /><path d="M8 56h48v7H8z" fill={K} /><circle cx="18" cy="50" r="9" fill={W} /><circle cx="33" cy="46" r="11" fill={W} /><circle cx="47" cy="51" r="8" fill={W} /><circle cx="22" cy="31" r="4" fill={W} /><circle cx="42" cy="24" r="3" fill={W} />
    <path d="M71 34h13v11c8 4 10 10 10 18v26a4 4 0 0 1-4 4H65a4 4 0 0 1-4-4V63c0-8 2-14 10-18z" fill={T} /><path d="M64 62h27v17H64z" fill={W} />{line('M70 70h15', P)}<path d="M66 16h22c5 0 8 5 8 11h-9v8H68v-9l-8 4v-9z" fill={K} />{line('M52 18l-6-3M52 25h-7', W)}</>],
};
export const tint = (id: string) => SITUATIONS[id]?.[0] ?? '#dbe8ea';
/** The colour of the situation runs through the whole exercise. */
export const inTint = (id: string) => ({ '--tint': tint(id) }) as CSSProperties;
export const Picture = ({ id }: { id: string }) => SITUATIONS[id] ? <svg className="pic" viewBox="0 0 100 100" aria-hidden="true">{SITUATIONS[id][1]}</svg> : null;

/** The five stops of a session. As in the table: solid is done, dashed is still to do. A stop that is done shows its picture. */
export function Route({ done, seen, small }: { done: number; seen?: string[]; small?: boolean }) {
  return (
    <span className={`route ${small ? 'mini' : ''}`} aria-hidden="true">{Array.from({ length: SESSION_SIZE }, (_, i) => (
      <i key={i} className={i < done ? 'done' : i === done ? 'cur' : ''}><span style={i < done && seen?.[i] ? { background: tint(seen[i]) } : undefined}>{small ? '' : i < done && seen?.[i] ? <Picture id={seen[i]} /> : i + 1}</span></i>
    ))}</span>
  );
}
