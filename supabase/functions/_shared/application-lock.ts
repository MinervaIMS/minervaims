/* eslint-disable @typescript-eslint/no-explicit-any */
import { applicationLock, isApplicationLocked, lockedMessage, type ApplicationLock, type CollectionForLock } from './application-rounds.ts';

// =====================================================================
// THE SCREENING LOCK AND AN APPLICANT'S EARLIER APPLICATIONS (Step 122).
// ---------------------------------------------------------------------
// The rule itself is in application-rounds.ts (mirrored in src/lib): a
// closed membership fee collection locks every application received up
// to its closing. This file reads the collections with the service role
// and gives the refusal a locked application meets, in the functions that
// change applications (admin-applications, recruiting-calls).
//
// It also links the applications of one person across rounds: the same
// email address, the same Bocconi ID or the same account. A name alone is
// never enough, because two applicants can share one. Only what is still
// kept is linked: an application deleted under the retention periods of
// the Privacy Policy (section 15) is simply not there to be found.
// =====================================================================

/** The closed membership fee collections, as the lock reads them. */
export async function readClosedCollections(supabase: any): Promise<CollectionForLock[]> {
  const { data, error } = await supabase.from('fee_periods').select('semester_label, closed, closed_at').eq('closed', true);
  if (error) throw new Error('Could not check whether the application is locked. Please try again.');
  return (data ?? []) as CollectionForLock[];
}

/** The lock the closed membership fee collections set, or null. */
export async function readApplicationLock(supabase: any): Promise<ApplicationLock | null> {
  return applicationLock(await readClosedCollections(supabase));
}

/** The refusal for a change to a locked application, or null when it may change. */
export function lockRefusal(app: { created_at?: string | null } | null | undefined, lock: ApplicationLock | null): string | null {
  if (!app || !lock) return null;
  return isApplicationLocked(app.created_at, lock) ? lockedMessage(lock) : null;
}

export interface ApplicantIdentity {
  id: string;
  email?: string | null;
  bocconi_id?: string | null;
  user_id?: string | null;
  created_at: string;
}

/** The keys that say two applications are one person's. */
export function applicantKeys(a: ApplicantIdentity): string[] {
  const keys: string[] = [];
  const email = (a.email ?? '').trim().toLowerCase();
  if (email.includes('@')) keys.push(`e:${email}`);
  const id = (a.bocconi_id ?? '').replace(/\D/g, '');
  if (id.length >= 5) keys.push(`b:${id}`);
  if (a.user_id) keys.push(`u:${a.user_id}`);
  return keys;
}

/**
 * For each application, the other applications of the same person: those
 * received before it (newest first) and those received after it (oldest
 * first). Linked through any shared key, so an applicant who changed one
 * detail between rounds is still recognised by another.
 */
export function applicationHistory(rows: readonly ApplicantIdentity[]): Map<string, { earlier: string[]; later: string[] }> {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = x;
    while (parent.get(c) !== r) { const n = parent.get(c)!; parent.set(c, r); c = n; }
    return r;
  };
  const union = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const byKey = new Map<string, string>();
  for (const r of rows) {
    parent.set(r.id, r.id);
    for (const k of applicantKeys(r)) {
      const seen = byKey.get(k);
      if (seen) union(r.id, seen); else byKey.set(k, r.id);
    }
  }
  const groups = new Map<string, ApplicantIdentity[]>();
  for (const r of rows) {
    const g = find(r.id);
    (groups.get(g) ?? groups.set(g, []).get(g)!).push(r);
  }
  const out = new Map<string, { earlier: string[]; later: string[] }>();
  const time = (r: ApplicantIdentity) => new Date(r.created_at).getTime();
  for (const members of groups.values()) {
    for (const r of members) {
      const others = members.filter((o) => o.id !== r.id);
      out.set(r.id, {
        earlier: others.filter((o) => time(o) < time(r)).sort((x, y) => time(y) - time(x)).map((o) => o.id),
        later: others.filter((o) => time(o) >= time(r)).sort((x, y) => time(x) - time(y)).map((o) => o.id),
      });
    }
  }
  return out;
}
