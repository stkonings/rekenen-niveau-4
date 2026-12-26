import { byTime, type AppRecord, type AttemptRecord } from '../core/records';
import { makeQuestion, type Level, type TableQuestion } from '../content/tables';

export const SESSION_SIZE = 5;
export const START_SETTING = 'begin:VH-01';      // '1' = first an example, '3' = try it yourself
export const LEVEL_SETTING = 'niveau:VH-01';     // '1' to '4', chosen by herself at any time. From there the results move the level again.

export interface Progress { level: Level | null; attempts: AttemptRecord[]; next: { hide: 'eind' | 'tussen'; endless: boolean } }

/** Progress is a replay of all records by time. The same records give the same result on every device. */
export function progress(records: AppRecord[]): Progress {
  const sorted = [...new Map(records.map(r => [r.id, r])).values()].sort(byTime);
  let level: Level | null = null, atTwo = 0, rightTables = 0, sinceEndless = 1;
  const attempts: AttemptRecord[] = [];
  for (const r of sorted) {
    if (r.type === 'setting') {
      if (r.key === START_SETTING && level === null) level = r.value === '3' ? 3 : 1;
      if (r.key === LEVEL_SETTING && /^[1-4]$/.test(r.value)) level = Number(r.value) as Level;
      continue;
    }
    attempts.push(r);
    const done = r.question.level;
    if (done === 1) level = Math.max(level ?? 1, 2) as Level;                    // an extra example never lowers the level
    else if (done === 2) { atTwo++; level = r.result === 'goed' ? 3 : 2; }
    else {
      level = done === 4 ? (r.result === 'fout' ? 3 : 4) : r.result === 'fout' ? 2 : r.result === 'goed' ? 4 : 3;
      if (r.result === 'goed') rightTables++;
      sinceEndless = r.question.endless ? 0 : sinceEndless + 1;
    }
  }
  return { level, attempts, next: { hide: atTwo % 2 ? 'tussen' : 'eind', endless: rightTables >= 2 && sinceEndless >= 1 } };
}

/** The same progress and seed always give the same question. The last situations used are avoided. */
export function nextQuestion(p: Progress, seed: number, level: Level = p.level ?? 1): TableQuestion {
  const avoid = p.attempts.slice(-SESSION_SIZE).map(a => a.question.contextId);
  return makeQuestion({ seed, level, avoid, hide: p.next.hide, endless: level >= 3 && p.next.endless });
}

export const inSession = (p: Progress, sessionId: string) => p.attempts.filter(a => a.sessionId === sessionId);

/** Sessions and exercises since Monday, in local time. */
export function thisWeek(p: Progress, now: Date): { sessions: number; exercises: number } {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const mine = p.attempts.filter(a => new Date(a.at) >= monday);
  return { sessions: new Set(mine.map(a => a.sessionId)).size, exercises: mine.length };
}

/** One fact about what worked in this session. Never a grade or a percentage. */
export function sessionFact(p: Progress, sessionId: string): string {
  const mine = inSession(p, sessionId), before = p.attempts.filter(a => a.sessionId !== sessionId);
  const full = (list: AttemptRecord[], level: Level) => list.some(a => a.question.level === level && a.result === 'goed');
  const right = mine.filter(a => a.question.level > 1 && a.result === 'goed').length, clean = (step: string) => mine.filter(a => a.responses.some(r => r.stepId === step && !r.shown && r.hintsUsed < 2 && r.tries.length === 1 && r.tries[0].right)).length;
  if (full(mine, 4) && !full(before, 4)) return 'Je hebt voor het eerst zelf een tabel bij een tekst gemaakt, met elke stap in één keer goed.';
  if (full(mine, 3) && !full(before, 3)) return 'Je hebt voor het eerst een hele tabel zelf ingevuld, met elke stap in één keer goed.';
  if (right > 1) return `Bij ${right} van de ${mine.length} oefeningen was elke stap in één keer goed.`;
  if (clean('naar-1') > 0) return `De stap terug naar 1 had je ${clean('naar-1') === 1 ? 'één keer' : `${clean('naar-1')} keer`} meteen goed.`;
  if (right === 1) return 'Bij één oefening was elke stap in één keer goed.';
  return 'Je hebt alle stappen van de tabel geoefend: eerst naar 1, dan naar wat je zoekt.';
}
