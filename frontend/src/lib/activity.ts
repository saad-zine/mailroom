import type { Run } from './api';

const KEY = 'mailroom_runs';
const LIMIT = 20;

export type StoredRun = Run & { emails: number };

export function recordRun(run: Run, emails = 0) {
  try {
    const counted = run.steps.filter((step) => step.node === 'load_inbox_emails').length;
    const total = Math.max(emails, counted);
    if (total === 0) return;
    const current = listRuns().filter((entry) => entry.run_id !== run.run_id);
    const next = [{ ...run, emails: total }, ...current].slice(0, LIMIT);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
}

export function listRuns(): StoredRun[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as StoredRun[]).filter((entry) => entry.emails > 0);
  } catch {
    return [];
  }
}
