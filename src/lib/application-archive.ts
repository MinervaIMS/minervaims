import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { invokeFunction } from '@/lib/errors';
import { divisionLabels, type OrgDivision } from '@/lib/roles';
import { STATUS_LABELS } from '@/lib/applications-api';

// =====================================================================
// EARLIER APPLICATIONS (Step 125): Recruiting > Candidates Screening >
// Earlier rounds, and the mark on a candidate who applied before.
// ---------------------------------------------------------------------
// The rounds before the website's application form (Fall 2023 to Spring
// 2026, by Google Form or a member's referral) are kept apart from the
// live applications, with their CVs, cover letters, written answers,
// outcomes and the reviewers' notes, for four years after each round
// (Privacy Policy, sections 7 and 15). Everything is read and written
// through the `application-archive` function; the rules it applies are in
// supabase/functions/_shared/application-archive.ts.
//
// THE IMPORT reads the private package prepared from the round sheets
// (manifest.json and its documents) from a folder on the reader's
// computer: the plan first, then each document checked against its
// checksum and uploaded through a one-time link, then the applications.
// Nothing of the package is ever kept in the browser or in the code.
// =====================================================================

export type ArchiveKind = 'cv' | 'cover_letter' | 'answer';
export const ARCHIVE_KINDS: ArchiveKind[] = ['cv', 'cover_letter', 'answer'];
export const ARCHIVE_KIND_LABELS: Record<ArchiveKind, string> = { cv: 'CV', cover_letter: 'Cover letter', answer: 'Written answer' };

export interface ArchiveOther {
  kind: 'archive' | 'application';
  id: string;
  round: string;
  sort: number;
  outcome?: string | null;
  outcome_source?: string | null;
  status?: string | null;
  accepted_in?: string | null;
}

export interface ArchiveListEntry {
  id: string;
  round_key: string;
  round_label: string;
  source: 'form' | 'referral';
  referred_by: string | null;
  submitted_at: string | null;
  full_name: string;
  has_email: boolean;
  study_year: string | null;
  programme: string | null;
  preferences: string[];
  operations_interest: boolean | null;
  stage: string | null;
  outcome: string | null;
  outcome_source: string | null;
  accepted_in: string | null;
  keep_until: string;
  note_count: number;
  translated: boolean;
  files: Record<ArchiveKind, number>;
  others: ArchiveOther[];
}

export interface ArchiveNote {
  text: string;
  link: string | null;
  language: 'it' | null;
  original: string | null;
  edited: string | null;
}

export interface ArchiveEntry extends Omit<ArchiveListEntry, 'has_email' | 'note_count' | 'translated' | 'files' | 'others'> {
  email: string | null;
  bocconi_id: string | null;
  linkedin_url: string | null;
  communication: string | null;
  notes: ArchiveNote[];
  details: Record<string, string | number | boolean>;
  imported_at: string;
}

export interface ArchiveFile {
  id: string;
  kind: ArchiveKind;
  file_name: string;
  size_bytes: number;
  content_type: string;
  added_at: string;
}

/** One earlier application of a live candidate, as admin-applications links it. */
export interface ArchiveMatch {
  id: string;
  round_key: string;
  round: string;
  source: string;
  first_choice: string | null;
  stage: string | null;
  outcome: string | null;
  outcome_source: string | null;
  accepted_in: string | null;
}

// ── Words ───────────────────────────────────────────────────────────
export function divisionName(id: string | null | undefined): string {
  if (!id) return '';
  return divisionLabels[id as OrgDivision] ?? id;
}

/** What became of an earlier application, in a few words. */
export function outcomeLabel(a: { outcome: string | null; outcome_source?: string | null; accepted_in?: string | null }): string {
  if (a.outcome === 'accepted') {
    if (a.outcome_source === 'register') return 'Joined (on the member register)';
    return a.accepted_in ? `Accepted in ${divisionName(a.accepted_in)}` : 'Accepted';
  }
  if (a.outcome === 'rejected') return 'Not accepted';
  if (a.outcome === 'on_hold') return 'On hold when the round closed';
  return 'Outcome not recorded';
}

export const STAGE_LABELS: Record<string, string> = {
  not_contacted: 'Not invited to an interview',
  contacted: 'Contacted',
  interview_scheduled: 'Interview arranged',
  interviewed: 'Interviewed',
  on_hold: 'On hold',
};

/** The same person's other applications, in a line each: "Fall 2024: Not accepted". */
export function otherLine(o: ArchiveOther): string {
  if (o.kind === 'application') return `${o.round}: ${o.status ? (STATUS_LABELS as Record<string, string>)[o.status] ?? o.status : 'received'} (on the website)`;
  return `${o.round}: ${outcomeLabel({ outcome: o.outcome ?? null, outcome_source: o.outcome_source, accepted_in: o.accepted_in })}`;
}

/** "1. Quantitative Research, 2. Investment Research". */
export function preferencesLine(prefs: readonly string[] | null | undefined): string {
  return (prefs ?? []).map((p, i) => `${i + 1}. ${divisionName(p)}`).join(', ');
}

/** A day as people read it: "15 January 2028". */
export function archiveDay(day: string | null | undefined): string {
  if (!day) return '';
  const d = new Date(`${day.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

/** Due for deletion: its four years are over on this day. */
export function isDue(keepUntil: string, today: string): boolean {
  return String(keepUntil) <= String(today);
}

/** Due within the next ninety days, so the Board sees it coming. */
export function isDueSoon(keepUntil: string, today: string): boolean {
  const t = new Date(`${today}T12:00:00Z`).getTime() + 90 * 86400000;
  return new Date(`${keepUntil}T12:00:00Z`).getTime() <= t;
}

// ── The function ────────────────────────────────────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function call(session: Session | null, body: Record<string, unknown>): Promise<any> {
  return invokeFunction('application-archive', { body, session });
}

export async function listArchive(session: Session | null): Promise<{ entries: ArchiveListEntry[]; can_keep: boolean; today: string }> {
  const r = await call(session, { action: 'list' });
  return { entries: (r.entries ?? []) as ArchiveListEntry[], can_keep: !!r.can_keep, today: String(r.today ?? '') };
}

export async function getArchiveEntry(session: Session | null, id: string): Promise<{ entry: ArchiveEntry; files: ArchiveFile[]; others: ArchiveOther[]; can_keep: boolean; today: string }> {
  return call(session, { action: 'get', id });
}

export async function archiveFileUrl(session: Session | null, fileId: string, mode: 'view' | 'download'): Promise<{ url: string; name: string }> {
  return call(session, { action: 'file-url', file_id: fileId, mode });
}

export async function deleteArchiveEntry(session: Session | null, id: string): Promise<void> {
  await call(session, { action: 'delete', id });
}

export async function removeArchiveFile(session: Session | null, fileId: string): Promise<void> {
  await call(session, { action: 'remove-file', file_id: fileId });
}

// ── The import ──────────────────────────────────────────────────────
export interface PackageFile { id: string; kind: ArchiveKind; path: string; name: string; bytes: number; sha256: string }
export interface PackageEntry {
  import_key: string;
  round: string;
  round_label: string;
  email: string | null;
  bocconi_id: string | null;
  outcome: string | null;
  files: PackageFile[];
  [field: string]: unknown;
}
export interface PackageRound { key: string; label: string; applications: number; files: number; keep_until: string }
export interface ArchivePackage {
  kind: string;
  version: number;
  rounds: PackageRound[];
  applications: PackageEntry[];
  totals: { applications: number; files: number; bytes: number };
}

export interface ReadPackage {
  pkg: ArchivePackage;
  /** The package's documents found in the folder, by their file name (f0001.pdf). */
  found: Map<string, File>;
  /** The package's documents missing from the folder. */
  missing: string[];
}

const baseName = (p: string) => p.split('/').pop() ?? p;
const extOf = (p: string) => (p.split('.').pop() ?? '').toLowerCase();

/** Reads the package from the files of a folder: its manifest, and its documents wherever they sit. */
export async function readPackage(files: ArrayLike<File>): Promise<ReadPackage> {
  const list = Array.from(files);
  const manifest = list.find((f) => f.name === 'manifest.json');
  if (!manifest) throw new Error('This folder has no manifest.json. Choose the folder where you unzipped the package.');
  let pkg: ArchivePackage;
  try {
    pkg = JSON.parse(await manifest.text()) as ArchivePackage;
  } catch {
    throw new Error('The manifest could not be read. Unzip the package again and choose its folder.');
  }
  if (pkg?.kind !== 'mims-application-archive' || pkg.version !== 1 || !Array.isArray(pkg.applications)) {
    throw new Error('This is not a package of earlier applications.');
  }
  const byName = new Map<string, File>();
  for (const f of list) if (/^f\d{4,6}\.(pdf|docx|doc)$/i.test(f.name) && !byName.has(f.name)) byName.set(f.name, f);
  const found = new Map<string, File>();
  const missing: string[] = [];
  for (const a of pkg.applications) {
    for (const d of a.files ?? []) {
      const file = byName.get(baseName(d.path));
      if (file) found.set(baseName(d.path), file); else missing.push(baseName(d.path));
    }
  }
  return { pkg, found, missing };
}

export interface ArchivePlan {
  rounds: Array<{ key: string; label: string; total: number; add: number; files: number; files_new: number; keep_until: string | null }>;
  entries: number;
  entries_new: number;
  files: number;
  files_new: number;
  joined_from_register: number;
  applied_again_on_the_website: number;
  refused: number;
}

/** What the import would add, asked of the server before anything is written. */
export async function planImport(session: Session | null, pkg: ArchivePackage): Promise<ArchivePlan> {
  const entries = pkg.applications.map((a) => ({
    import_key: a.import_key, round: a.round, email: a.email, bocconi_id: a.bocconi_id, outcome: a.outcome,
    files: (a.files ?? []).map((f) => ({ sha256: f.sha256 })),
  }));
  return call(session, { action: 'plan', entries });
}

async function sha256Of(file: File): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface ImportProgress { phase: 'upload' | 'save'; done: number; total: number }
export interface ImportResult { added: number; already: number; files_added: number; files_missing: number; missing: string[]; refused: string[]; failed: string[] }

/**
 * Uploads the documents not yet kept, each checked against its checksum,
 * then saves the applications. Safe to run again: the server skips what
 * it already has, and records a document only once it finds it uploaded.
 */
export async function runImport(
  session: Session | null,
  read: ReadPackage,
  onProgress: (p: ImportProgress) => void,
): Promise<ImportResult> {
  const { pkg, found } = read;
  const failed: string[] = [];
  const docs = pkg.applications.flatMap((a) => (a.files ?? []).map((f) => ({ entry: a, file: f, local: found.get(baseName(f.path)) })))
    .filter((d) => !!d.local);
  // 1. The documents, twenty-five links at a time, three uploads at once.
  let done = 0;
  onProgress({ phase: 'upload', done, total: docs.length });
  for (let i = 0; i < docs.length; i += 25) {
    const batch = docs.slice(i, i + 25);
    const r = await call(session, {
      action: 'upload-urls',
      files: batch.map((d) => ({ import_key: d.entry.import_key, sha256: d.file.sha256, ext: extOf(d.file.path), bytes: d.file.bytes })),
    });
    const links = new Map<string, { path: string; token: string; content_type: string }>();
    for (const u of r.uploads ?? []) links.set(`${u.import_key}:${u.sha256}`, u);
    const queue = [...batch];
    const worker = async () => {
      for (let d = queue.shift(); d; d = queue.shift()) {
        const link = links.get(`${d.entry.import_key}:${d.file.sha256}`);
        if (link && d.local) {
          if (d.local.size !== d.file.bytes || (await sha256Of(d.local)) !== d.file.sha256) {
            failed.push(`${d.entry.round_label}: ${d.file.name} (the file in the folder is not the one the package lists)`);
          } else {
            const { error } = await supabase.storage.from(r.bucket).uploadToSignedUrl(link.path, link.token, d.local, { contentType: link.content_type, upsert: true });
            if (error) failed.push(`${d.entry.round_label}: ${d.file.name} (did not upload)`);
          }
        }
        done += 1;
        onProgress({ phase: 'upload', done, total: docs.length });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }
  // 2. The applications, a hundred and fifty at a time.
  const total: ImportResult = { added: 0, already: 0, files_added: 0, files_missing: 0, missing: [], refused: [], failed };
  onProgress({ phase: 'save', done: 0, total: pkg.applications.length });
  for (let i = 0; i < pkg.applications.length; i += 150) {
    const chunk = pkg.applications.slice(i, i + 150).map((a) => ({
      ...a,
      files: (a.files ?? []).map((f) => ({ kind: f.kind, name: f.name, bytes: f.bytes, sha256: f.sha256, ext: extOf(f.path) })),
    }));
    const r = await call(session, { action: 'import', entries: chunk });
    total.added += r.added ?? 0;
    total.already += r.already ?? 0;
    total.files_added += r.files_added ?? 0;
    total.files_missing += r.files_missing ?? 0;
    total.missing.push(...(r.missing ?? []));
    total.refused.push(...(r.refused ?? []));
    onProgress({ phase: 'save', done: Math.min(i + 150, pkg.applications.length), total: pkg.applications.length });
  }
  return total;
}
