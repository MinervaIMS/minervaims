// =====================================================================
// RECRUITMENT ROUNDS AND THE SCREENING LOCK (Step 122).
// ---------------------------------------------------------------------
// One file, mirrored for the edge functions: src/lib/application-rounds.ts
// and supabase/functions/_shared/application-rounds.ts are kept identical
// (scripts/step122.test.mjs).
//
// A ROUND is the applications received in one stretch of the year,
// whatever the round's own name: Fall from 15 August, Spring from
// 15 January, each up to the start of the next, on Rome's clock. Candidates
// Screening groups its applications by round.
//
// THE LOCK. Closing a semester's membership fee collection locks every
// application received up to the moment it closed, and no later than the
// start of the next round, whose applications are the next batch. Older
// applications not yet locked are locked with them. A locked application
// is kept and read as it is (its documents, notes and emails), and nothing
// about it can change: no status, no division, no priority, no note, no
// invitation, no offer. The lock is read from the collections themselves,
// so reopening a collection lifts it again.
// =====================================================================

export type RoundSeason = 'spring' | 'fall';

export interface Round {
  /** Stable id, as the semesters': '2026-fall'. */
  key: string;
  /** 'Fall 2026'. */
  label: string;
  season: RoundSeason;
  year: number;
  /** The first instant of the round (Rome midnight), ISO. */
  start: string;
  /** The first instant of the next round, ISO (not part of this one). */
  end: string;
  /** Monotonic, for ordering. */
  sort: number;
}

/** When each round starts, on Rome's clock: mid-January and mid-August. */
export const ROUND_STARTS = {
  spring: { month: 1, day: 15 },
  fall: { month: 8, day: 15 },
} as const;

const TZ = 'Europe/Rome';

/** The date on Rome's clock of an instant. */
function romeDate(at: Date): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at);
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: g('year'), m: g('month'), d: g('day') };
}

/** Midnight of a date on Rome's clock, as an instant. */
function romeMidnight(y: number, m: number, d: number): Date {
  const wall = Date.UTC(y, m - 1, d, 0, 0);
  const offsetAt = (ms: number) => {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms));
    const g = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute')) - ms;
  };
  let at = wall - offsetAt(wall);
  at = wall - offsetAt(at);
  return new Date(at);
}

function build(year: number, season: RoundSeason): Round {
  const s = ROUND_STARTS[season];
  const start = romeMidnight(year, s.month, s.day);
  const end = season === 'fall'
    ? romeMidnight(year + 1, ROUND_STARTS.spring.month, ROUND_STARTS.spring.day)
    : romeMidnight(year, ROUND_STARTS.fall.month, ROUND_STARTS.fall.day);
  return {
    key: `${year}-${season}`,
    label: `${season === 'fall' ? 'Fall' : 'Spring'} ${year}`,
    season, year,
    start: start.toISOString(), end: end.toISOString(),
    sort: year * 2 + (season === 'fall' ? 1 : 0),
  };
}

/** The round an instant belongs to (an application's `created_at`). */
export function roundOf(input: string | Date | null | undefined): Round {
  const at = input ? new Date(input) : new Date();
  const { y, m, d } = romeDate(Number.isNaN(at.getTime()) ? new Date() : at);
  const after = (p: { month: number; day: number }) => m > p.month || (m === p.month && d >= p.day);
  if (after(ROUND_STARTS.fall)) return build(y, 'fall');
  if (after(ROUND_STARTS.spring)) return build(y, 'spring');
  return build(y - 1, 'fall');
}

/** The round running now. */
export function currentRound(now: Date = new Date()): Round {
  return roundOf(now);
}

/** The round a semester's name stands for ('Fall 2026', 'Spring 2027'), or null. */
export function roundByLabel(label: string | null | undefined): Round | null {
  const m = /^\s*(fall|spring)\s+(\d{4})\s*$/i.exec(label ?? '');
  if (!m) return null;
  return build(Number(m[2]), m[1].toLowerCase() as RoundSeason);
}

/** The rounds present in a list of dates, newest first. */
export function roundsInData(dates: (string | null | undefined)[]): Round[] {
  const map = new Map<string, Round>();
  for (const d of dates) { if (d) { const r = roundOf(d); map.set(r.key, r); } }
  return [...map.values()].sort((a, b) => b.sort - a.sort);
}

/** A membership fee collection, as the lock reads it (`fee_periods`). */
export interface CollectionForLock {
  semester_label: string;
  closed: boolean;
  closed_at: string | null;
}

/** Where the lock stands: everything received before `at` is locked. */
export interface ApplicationLock {
  /** The first instant not locked, ISO. */
  at: string;
  /** The collection whose closing set it ('Fall 2026'). */
  collection: string;
  /** When that collection closed, ISO (its round's end if the time was not recorded). */
  closedAt: string;
}

/**
 * The lock the closed collections set: the latest of, for each closed
 * collection, the moment it closed or the start of the round after its
 * own, whichever is earlier. Null while no collection has closed.
 */
export function applicationLock(collections: readonly CollectionForLock[] | null | undefined): ApplicationLock | null {
  let best: ApplicationLock | null = null;
  for (const c of collections ?? []) {
    if (!c || !c.closed) continue;
    const round = roundByLabel(c.semester_label);
    if (!round) continue;
    const closed = c.closed_at ? new Date(c.closed_at) : null;
    const closedOk = closed && !Number.isNaN(closed.getTime()) ? closed : null;
    const end = new Date(round.end);
    const cut = closedOk && closedOk < end ? closedOk : end;
    if (!best || cut.getTime() > new Date(best.at).getTime()) {
      best = { at: cut.toISOString(), collection: round.label, closedAt: (closedOk ?? end).toISOString() };
    }
  }
  return best;
}

/**
 * The closed collection whose closing locked an application received at
 * `createdAt`: the first one to close after it arrived. Null if none has.
 */
export function lockingCollection(createdAt: string | null | undefined, collections: readonly CollectionForLock[] | null | undefined): ApplicationLock | null {
  if (!createdAt) return null;
  const at = new Date(createdAt).getTime();
  if (Number.isNaN(at)) return null;
  let first: ApplicationLock | null = null;
  for (const c of collections ?? []) {
    const one = applicationLock([c]);
    if (one && at < new Date(one.at).getTime() && (!first || new Date(one.at).getTime() < new Date(first.at).getTime())) first = one;
  }
  return first;
}

/** Is an application received at `createdAt` locked? */
export function isApplicationLocked(createdAt: string | null | undefined, lock: ApplicationLock | null | undefined): boolean {
  if (!lock || !createdAt) return false;
  const at = new Date(createdAt).getTime();
  return !Number.isNaN(at) && at < new Date(lock.at).getTime();
}

/** A date as the workspace writes it: 20 November 2026 (Rome). */
export function lockDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}

/** What a reader is told when a change to a locked application is refused. */
export function lockedMessage(lock: ApplicationLock): string {
  return `This application is locked: the ${lock.collection} membership fee collection closed on ${lockDate(lock.closedAt)}, so the applications received up to then are kept as they are. They can be read and downloaded, but nothing about them can change.`;
}
