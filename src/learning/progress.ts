import { byTime, type AppRecord, type AttemptRecord } from '../core/records';
import { makeQuestion, type Level, type TableQuestion } from '../content/tables';

export const SESSION_SIZE = 5;
export const START_SETTING = 'begin:VH-01';      // '1' = first an example, '3' = try it yourself
/** Level 4 (from text to table) comes in build step 2. Old records are replayed then, so nothing has to be converted. */
const TOP_LEVEL = 3;

export interface Progress { level: Level | null; attempts: AttemptRecord[]; next: { hide: 'eind' | 'tussen'; endless: boolean } }

/** Progress is a replay of all records by time. The same records give the same result on every device. */
export function progress(records: AppRecord[]): Progress {
  const sorted = [...new Map(records.map(r => [r.id, r])).values()].sort(byTime);
  let level: Level | null = null, atTwo = 0, rightAtThree = 0, sinceEndless = 1;
  const attempts: AttemptRecord[] = [];
  for (const r of sorted) {
    if (r.type === 'setting') {
      if (r.key === START_SETTING && level === null) level = r.value === '3' ? 3 : 1;
      continue;
    }
    attempts.push(r);
    const done = r.question.level;
    if (done === 1) level = Math.max(level ?? 1, 2) as Level;                    // an extra example never lowers the level
    else if (done === 2) { atTwo++; level = r.result === 'goed' ? 3 : 2; }
    else {
      level = r.result === 'fout' ? 2 : TOP_LEVEL;
      if (r.result === 'goed') rightAtThree++;
      sinceEndless = r.question.endless ? 0 : sinceEndless + 1;
    }
  }
  return { level, attempts, next: { hide: atTwo % 2 ? 'tussen' : 'eind', endless: rightAtThree >= 2 && sinceEndless >= 1 } };
}

/** The same progress and seed always give the same question. The last situations used are avoided. */
export function nextQuestion(p: Progress, seed: number, level: Level = p.level ?? 1): TableQuestion {
  const avoid = p.attempts.slice(-SESSION_SIZE).map(a => a.question.contextId);
  return makeQuestion({ seed, level, avoid, hide: p.next.hide, endless: level === 3 && p.next.endless });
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
  const full = (list: AttemptRecord[]) => list.filter(a => a.question.level === 3 && a.result === 'goed').length;
  const right = mine.filter(a => a.question.level > 1 && a.result === 'goed').length, clean = (step: string) => mine.filter(a => a.responses.some(r => r.stepId === step && !r.shown && r.hintsUsed < 2 && r.tries.length === 1 && r.tries[0].right)).length;
  if (full(mine) && !full(before)) return 'Je hebt voor het eerst een hele tabel zelf ingevuld, met elke stap in één keer goed.';
  if (right > 1) return `Bij ${right} van de ${mine.length} oefeningen was elke stap in één keer goed.`;
  if (clean('naar-1') > 0) return `De stap terug naar 1 had je ${clean('naar-1') === 1 ? 'één keer' : `${clean('naar-1')} keer`} meteen goed.`;
  if (right === 1) return 'Bij één oefening was elke stap in één keer goed.';
  return 'Je hebt alle stappen van de tabel geoefend: eerst naar 1, dan naar wat je zoekt.';
}
