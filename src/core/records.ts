import type { TableQuestion } from '../content/tables';

/** Everything that counts is a separate record with its own ID that is never changed. Progress is calculated from the records. */
export type Result = 'goed' | 'deels' | 'fout';
export interface Try { raw: Record<string, string>; at: string; right: boolean; wrong?: string[]; code?: string; kind?: string }   // wrong: the fields that were not right
export interface Response { stepId: string; tries: Try[]; hintsUsed: number; shown: boolean }     // shown: the app gave the solution

interface RecordBase { id: string; schema: 1; deviceId: string; at: string }                       // UUID, UTC time
export interface AttemptRecord extends RecordBase {
  type: 'attempt'; sessionId: string; mode: 'practice'; startedAt: string;
  question: TableQuestion; responses: Response[]; result: Result; scorerVersion: number;
}
export interface SettingRecord extends RecordBase { type: 'setting'; key: string; value: string }  // the latest one applies
export type AppRecord = AttemptRecord | SettingRecord;

export const byTime = (x: { at: string; id: string }, y: { at: string; id: string }) => (x.at < y.at ? -1 : x.at > y.at ? 1 : x.id < y.id ? -1 : x.id > y.id ? 1 : 0);

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isFraction = (x: unknown) => isObject(x) && Number.isSafeInteger(x.n) && Number.isSafeInteger(x.d) && (x.d as number) > 0 && (x.n as number) > 0;
const isTime = (x: unknown) => typeof x === 'string' && !Number.isNaN(Date.parse(x));

const TOP_LEVEL = 4, RESULTS = ['goed', 'deels', 'fout'];
export function isQuestion(x: unknown): x is TableQuestion {
  return isObject(x) && x.templateId === 'vh-tabel' && [1, 2, 3, 4].includes(x.level as number) && isFraction(x.a) && isFraction(x.b) && isFraction(x.c)
    && ['text', 'ask', 'one', 'many', 'unit', 'contextId'].every(k => typeof x[k] === 'string') && typeof x.money === 'boolean' && typeof x.endless === 'boolean'
    && Array.isArray(x.rows) && x.rows.length === 2
    && (x.level !== 4 || (isObject(x.spare) && isFraction(x.spare.value) && typeof x.spare.label === 'string'));
}
/** An exercise made by a version that knows more than this one: another question type, a higher level or another result. */
const isLater = (x: Record<string, unknown>) => (isObject(x.question) && (x.question.templateId !== 'vh-tabel' || (Number.isInteger(x.question.level) && (x.question.level as number) > TOP_LEVEL)))
  || (typeof x.result === 'string' && !RESULTS.includes(x.result));
export const isResponses = (x: unknown): x is Response[] => Array.isArray(x) && x.every(r => isObject(r) && typeof r.stepId === 'string' && Array.isArray(r.tries) && typeof r.hintsUsed === 'number' && typeof r.shown === 'boolean');

/** Sorts stored data into what this version can use, what a newer version wrote, and what cannot be read. The last two stay in storage untouched. */
export function readRecords(stored: unknown[]): { records: AppRecord[]; newer: number; unreadable: number } {
  const records: AppRecord[] = [];
  let newer = 0, unreadable = 0;
  for (const x of stored) {
    if (!isObject(x) || typeof x.id !== 'string' || !isTime(x.at)) unreadable++;
    else if (typeof x.schema === 'number' && x.schema > 1) newer++;
    else if (x.type === 'setting' && typeof x.key === 'string' && typeof x.value === 'string') records.push(x as unknown as SettingRecord);
    else if (x.type === 'attempt' && isLater(x)) newer++;
    else if (x.type === 'attempt' && isQuestion(x.question) && isResponses(x.responses) && RESULTS.includes(x.result as string) && typeof x.sessionId === 'string') records.push(x as unknown as AttemptRecord);
    else if (x.type !== 'attempt' && x.type !== 'setting') newer++;
    else unreadable++;
  }
  return { records: records.sort(byTime), newer, unreadable };
}
