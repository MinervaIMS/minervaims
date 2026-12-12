import { supabase } from '@/integrations/supabase/client';
import { friendlyError } from '@/lib/errors';

// =====================================================================
// SETTINGS, SYSTEM HEALTH (Step 131, decisions D5 and D8).
// ---------------------------------------------------------------------
// What runs behind the scenes, read in one call to `system_health()`
// (migration 20270319090000), which answers the association account,
// the President, the Vice President and the Head of Operations, and
// refuses anybody else: the scheduled jobs and their failures, the
// emails set aside, held or waiting, and the errors people met on the
// website and in the Workspace (kept thirty days, with no name, email
// address or account). Counts, job names and email kinds only.
// =====================================================================

/** The roles that open the page: the same four the database lets read it. */
export const SYSTEM_HEALTH_ROLES = ['admin', 'president', 'vice_president', 'head_of_operations'] as const;

export interface HealthJob {
  name: string;
  schedule: string;
  active: boolean;
  last_run: string | null;
  last_status: string | null;
  runs_24h: number;
  failed_24h: number;
  failed_7d: number;
}

export interface HealthQueue { name: string; waiting: number; oldest_minutes: number }
export interface HealthSetAside { template: string; count_24h: number; count_7d: number }

export interface HealthError {
  message: string;
  page: string;
  browser: string;
  area: 'website' | 'workspace';
  kind: 'error' | 'rejection' | 'render';
  occurrences: number;
  first_seen: string;
  last_seen: string;
}

export interface SystemHealth {
  generated_at: string;
  jobs: HealthJob[];
  jobs_known: boolean;
  /** How far back the scheduler's log was read (Step 132); null when all of it was. */
  jobs_since: string | null;
  emails: {
    set_aside: HealthSetAside[];
    failed_24h: number;
    held: number;
    next_release: string | null;
    queues: HealthQueue[];
    queues_known: boolean;
  };
  errors: HealthError[];
  errors_total: number;
  errors_24h: number;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** The answer, with every part present even if the database left one out. */
export function readHealth(raw: unknown): SystemHealth {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const e = (o.emails && typeof o.emails === 'object' ? o.emails : {}) as Record<string, unknown>;
  return {
    generated_at: typeof o.generated_at === 'string' ? o.generated_at : new Date().toISOString(),
    jobs: arr<HealthJob>(o.jobs).map((j) => ({ ...j, runs_24h: num(j.runs_24h), failed_24h: num(j.failed_24h), failed_7d: num(j.failed_7d) })),
    jobs_known: o.jobs_known === true,
    jobs_since: typeof o.jobs_since === 'string' ? o.jobs_since : null,
    emails: {
      set_aside: arr<HealthSetAside>(e.set_aside).map((s) => ({ ...s, count_24h: num(s.count_24h), count_7d: num(s.count_7d) })),
      failed_24h: num(e.failed_24h),
      held: num(e.held),
      next_release: typeof e.next_release === 'string' ? e.next_release : null,
      queues: arr<HealthQueue>(e.queues).map((q) => ({ ...q, waiting: num(q.waiting), oldest_minutes: num(q.oldest_minutes) })),
      queues_known: e.queues_known === true,
    },
    errors: arr<HealthError>(o.errors).map((x) => ({ ...x, occurrences: num(x.occurrences) })),
    errors_total: num(o.errors_total),
    errors_24h: num(o.errors_24h),
  };
}

/** Read System health. Throws a plain sentence on failure. */
export async function loadSystemHealth(): Promise<SystemHealth> {
  const { data, error } = await supabase.rpc('system_health' as never);
  if (error) throw new Error(friendlyError(error, 'System health could not be read.'));
  return readHealth(data);
}

/** The three figures at the top of the page. */
export function healthSummary(h: SystemHealth) {
  const failingJobs = h.jobs.filter((j) => j.failed_24h > 0).length;
  const setAside24 = h.emails.set_aside.reduce((n, s) => n + s.count_24h, 0);
  return { failingJobs, setAside24, errors24: h.errors_24h };
}

/** A day on Rome's clock: "9 Dec". */
export function romeDay(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { timeZone: 'Europe/Rome', day: 'numeric', month: 'short' });
}

/**
 * The scheduler's log is read from its newest line back, and no further
 * than 60,000 lines (Step 132: the email queue alone writes one every
 * five seconds). `since` is where that reading stopped, when it stopped
 * short of 7 days; null when the 7 days are all there.
 */
export function jobsWindow(h: Pick<SystemHealth, 'jobs_since' | 'generated_at'>): { since: string | null; label: string } {
  const read = h.jobs_since ? new Date(h.jobs_since).getTime() : NaN;
  const week = new Date(h.generated_at).getTime() - 7 * 24 * 60 * 60 * 1000;
  const short = Number.isFinite(read) && read > week;
  return short ? { since: h.jobs_since, label: `Failed since ${romeDay(h.jobs_since)}` } : { since: null, label: 'Failed, 7 days' };
}

/** A job's last result, in words. `since` is where the log's reading stopped, if short of 7 days. */
export function jobResult(j: HealthJob, since: string | null = null): string {
  if (!j.active) return 'Paused';
  switch (j.last_status) {
    case 'succeeded': return 'Succeeded';
    case 'failed': return 'Failed';
    case 'running': case 'starting': return 'Running';
    case null: case undefined: case '': return since ? `No run since ${romeDay(since)}` : 'No run in 7 days';
    default: return j.last_status.charAt(0).toUpperCase() + j.last_status.slice(1);
  }
}

/** An email kind as people read it: "ws_fee_reminder" becomes "Fee reminder". */
export function templateName(key: string): string {
  const plain = key.replace(/^(ws|app|auth|staff)_/, '').replace(/[_-]+/g, ' ').trim();
  return plain ? plain.charAt(0).toUpperCase() + plain.slice(1) : key;
}

/** What failed, in words. */
export const ERROR_KIND_LABEL: Record<HealthError['kind'], string> = {
  error: 'Error',
  rejection: 'Unanswered request',
  render: 'Page not drawn',
};

/** A time on Rome's clock, as the Workspace writes it. */
export function romeTime(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', { timeZone: 'Europe/Rome', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
