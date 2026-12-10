import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { invokeFunction } from '@/lib/errors';
import { divisionLabels, type OrgDivision } from '@/lib/roles';
import { STATUS_LABELS, applyDivisionLabel, type ApplicationStatus } from '@/lib/applications-api';

// =====================================================================
// THE PAST ROUNDS (Steps 125 and 125b): Recruiting > Past Rounds, and the
// mark on a candidate who applied before.
// ---------------------------------------------------------------------
// The rounds before the website's application form (Fall 2023 to Spring
// 2026, by Google Form or a member's referral) are kept apart from the
// live applications, with their CVs, cover letters, written answers,
// outcomes and the reviewers' notes, for four years after each round
// (Privacy Policy, sections 7 and 15). Everything is read and written
// through the `application-archive` function; the rules it applies are in
// supabase/functions/_shared/application-archive.ts.
//
// Step 125b: Past Rounds is the President's, the Vice President's and the
// association account's page; every reviewer of Candidates Screening
// still opens a candidate's earlier applications from the candidate's
// window. The page is drawn like Candidates Screening: the same columns,
// the same badges in the same colours (`archiveStatus`), the same window
// with the documents side by side. Each applicant carries one code, of
// the same system as people.code, for the roles that read codes.
//
// THE IMPORT reads the private package prepared from the round sheets
// (manifest.json and its documents) from one or more folders on the
// reader's computer: the plan first, then each document checked against
// its checksum and uploaded through a one-time link, then the
// applications, then the check against the register. Nothing of the
// package is ever kept in the browser or in the code.
//
// Step 126b: an application also keeps the email a referral was sent as
// (a document of its own kind), the window shows every document an
// application keeps, the package completes from those emails the facts
// the round sheets left out (each with its evidence, only where the value
// is still the one it knew), and takes off a document it had attached to
// the wrong application. Only the newest edition changes or removes
// anything; an older one adds what is missing.
// =====================================================================

/** The documents a round's form took (what `attached` records). */
export type ArchiveKind = 'cv' | 'cover_letter' | 'answer';
export const ARCHIVE_KINDS: ArchiveKind[] = ['cv', 'cover_letter', 'answer'];
export const ARCHIVE_KIND_LABELS: Record<ArchiveKind, string> = { cv: 'CV', cover_letter: 'Cover letter', answer: 'Written answer' };
/** Every kind of document an application keeps (Step 126b): the form's three, and the email a referral was sent as. */
export type ArchiveFileKind = ArchiveKind | 'email';
export const ARCHIVE_FILE_KINDS: ArchiveFileKind[] = ['cv', 'cover_letter', 'answer', 'email'];
export const ARCHIVE_FILE_KIND_LABELS: Record<ArchiveFileKind, string> = { ...ARCHIVE_KIND_LABELS, email: 'Email' };
/** The facts the package completes from the referral emails (the server's ARCHIVE_COMPLETABLE). */
export type ArchiveCompletable = 'email' | 'bocconi_id' | 'study_year' | 'programme' | 'referred_by' | 'submitted_at' | 'linkedin_url' | 'also_referred_by';
export const ARCHIVE_COMPLETABLE: ArchiveCompletable[] = ['email', 'bocconi_id', 'study_year', 'programme', 'referred_by', 'submitted_at', 'linkedin_url', 'also_referred_by'];

/**
 * What became of a document the applicant attached to the round's form
 * (Step 126; the same states as the server's ARCHIVE_ATTACHED_STATES).
 */
export type ArchiveAttachedState = 'kept' | 'deleted' | 'empty' | 'pending';
export type ArchiveAttached = Partial<Record<ArchiveKind, ArchiveAttachedState>>;

/** The line for a document attached but not in the archive, or null when there is nothing to say. */
export function attachedLine(kind: ArchiveKind, state: ArchiveAttachedState | undefined): string | null {
  const doc = ARCHIVE_KIND_LABELS[kind];
  if (state === 'deleted') return `${doc} attached to the form, but the file no longer exists: it was deleted from the Society's Google Drive before the import.`;
  if (state === 'empty') return `${doc} attached to the form, but the file uploaded was empty.`;
  if (state === 'pending') return `${doc} attached to the form, still to be imported.`;
  return null;
}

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

/** What the check against the register found (Step 125b). */
export type RegisterCheck = 'joined' | 'joined_later' | 'already_member' | 'not_found';

export interface ArchiveListEntry {
  id: string;
  round_key: string;
  round_label: string;
  source: 'form' | 'referral';
  referred_by: string | null;
  submitted_at: string | null;
  full_name: string;
  email: string | null;
  bocconi_id: string | null;
  linkedin_url: string | null;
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
  /** One code per applicant, for the roles that read codes (null otherwise). */
  applicant_code?: string | null;
  register_check?: RegisterCheck | null;
  register_semester?: string | null;
  /** Values the check or the package corrected, still standing. */
  corrections?: number;
  note_count: number;
  translated: boolean;
  files: Partial<Record<ArchiveFileKind, number>>;
  others: ArchiveOther[];
}

export interface ArchiveNote {
  text: string;
  link: string | null;
  language: 'it' | null;
  original: string | null;
  edited: string | null;
}

export interface ArchiveEntry extends Omit<ArchiveListEntry, 'has_email' | 'note_count' | 'translated' | 'files' | 'others' | 'corrections'> {
  communication: string | null;
  notes: ArchiveNote[];
  details: Record<string, string | number | boolean>;
  imported_at: string;
  person_id?: string | null;
  /** Step 126: the documents attached to the form, and what became of each (null before the package says). */
  attached?: ArchiveAttached | null;
}

/** A value the check against the register, or the package, changed: kept beside the application. */
export interface ArchiveCorrection {
  id: string;
  /** Since Step 126b also a fact the referral emails completed, or a document taken off the wrong application. */
  field: 'full_name' | 'outcome' | 'accepted_in' | ArchiveCompletable | 'document';
  old_value: string | null;
  new_value: string | null;
  evidence: string;
  source: 'register' | 'package';
  corrected_at: string;
  undone_at: string | null;
}

export interface ArchiveFile {
  id: string;
  kind: ArchiveFileKind;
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

/** A division as Candidates Screening names an applicant's choice. */
export function choiceName(id: string | null | undefined): string {
  if (!id) return '';
  return applyDivisionLabel(id as OrgDivision) || divisionName(id);
}

/** A round's place in time: Spring before Fall of the same year (the server's roundOrdinal). */
export function roundOrdinal(key: string): number {
  const m = /^(\d{4})-(spring|fall)$/.exec(String(key ?? ''));
  return m ? Number(m[1]) * 2 + (m[2] === 'fall' ? 1 : 0) : 0;
}

/** "Fall 2024" for '2024-fall'. */
export function roundName(key: string | null | undefined): string {
  const m = /^(\d{4})-(spring|fall)$/.exec(String(key ?? ''));
  return m ? `${m[2] === 'fall' ? 'Fall' : 'Spring'} ${m[1]}` : '';
}

/** The year of study as Candidates Screening writes it: "Bachelor, 2nd year". */
export function studyYearLabel(v: string | null | undefined): string {
  const t = String(v ?? '').trim();
  const m = /^(\d)(st|nd|rd|th) year(?:,\s*(Bachelor|Master))?$/i.exec(t);
  if (!m) return t;
  const level = m[3] ? `${m[3][0].toUpperCase()}${m[3].slice(1).toLowerCase()}, ` : '';
  return `${level}${m[1]}${m[2].toLowerCase()} year`;
}

/**
 * What became of an earlier application, as one of Candidates Screening's
 * badges (Step 125b): the same words where they mean the same thing, and
 * the colour of the status it corresponds to (STATUS_COLORS).
 */
export function archiveStatus(a: { outcome: string | null; outcome_source?: string | null; stage?: string | null; register_check?: string | null }): { label: string; tone: ApplicationStatus } {
  if (a.outcome === 'accepted') {
    if (a.outcome_source === 'register' || a.register_check === 'joined') return { label: STATUS_LABELS.joined, tone: 'joined' };
    return { label: STATUS_LABELS.accepted, tone: 'accepted' };
  }
  if (a.outcome === 'rejected') return { label: STATUS_LABELS.rejected, tone: 'rejected' };
  if (a.outcome === 'on_hold') return { label: 'On hold when the round closed', tone: 'on_hold_post_interview' };
  switch (a.stage) {
    case 'interviewed': return { label: STATUS_LABELS.interview_completed, tone: 'interview_completed' };
    case 'interview_scheduled': return { label: 'Interview arranged', tone: 'interview_confirmed' };
    case 'contacted': return { label: 'Contacted', tone: 'interview_invitation_sent' };
    case 'on_hold': return { label: 'On hold', tone: 'on_hold_pre_interview' };
    case 'not_contacted': return { label: 'Not invited to an interview', tone: 'received' };
    default: return { label: 'Outcome not recorded', tone: 'received' };
  }
}

/** What the check against the register found, in a sentence. */
export function registerLine(a: { register_check?: string | null; register_semester?: string | null; round_label: string }): string | null {
  switch (a.register_check) {
    case 'joined': return `On the member register from ${a.round_label}, the round of this application.`;
    case 'joined_later': return `Joined later: on the member register from ${roundName(a.register_semester) || 'a later semester'}.`;
    case 'already_member': return `Already on the member register before this round (from ${roundName(a.register_semester) || 'an earlier semester'}).`;
    case 'not_found': return 'Accepted by the round\u2019s sheet, but on no member register.';
    default: return null;
  }
}

const FILE_PREFIX: Record<ArchiveFileKind, string> = { cv: 'CV', cover_letter: 'CL', answer: 'WA', email: 'EM' };

/**
 * The name a downloaded document is saved under: "CV_Name_Surname", as in
 * Candidates Screening; the second of a kind "CV_Name_Surname_2" (Step 126b).
 */
export function archiveFileName(fullName: string, kind: ArchiveFileKind, ext: string, n = 1): string {
  const who = (fullName || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'applicant';
  return `${FILE_PREFIX[kind] ?? 'DOC'}_${who}${n > 1 ? `_${n}` : ''}.${(ext || 'pdf').toLowerCase()}`;
}

/** The order the window shows documents in: the CVs, then the written answers, cover letters and emails. */
const KIND_ORDER: Record<ArchiveFileKind, number> = { cv: 0, answer: 1, cover_letter: 2, email: 3 };

/**
 * Every document of an application, as the window shows them (Step 126b):
 * the CVs in the middle pane, every other document on the right, each with
 * its label ("Email", or "Email 2" for the second of a kind) and its number
 * within its kind, for the name it is saved under.
 */
export function documentPanes<T extends { id: string; kind: ArchiveFileKind; added_at?: string | null; file_name?: string }>(files: readonly T[]): {
  middle: Array<{ file: T; label: string; n: number }>;
  right: Array<{ file: T; label: string; n: number }>;
} {
  const sorted = [...files].sort((a, b) => (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9)
    || String(a.added_at ?? '').localeCompare(String(b.added_at ?? ''))
    || String(a.file_name ?? '').localeCompare(String(b.file_name ?? '')));
  const total = new Map<ArchiveFileKind, number>();
  for (const f of sorted) total.set(f.kind, (total.get(f.kind) ?? 0) + 1);
  const seen = new Map<ArchiveFileKind, number>();
  const labelled = sorted.map((file) => {
    const n = (seen.get(file.kind) ?? 0) + 1;
    seen.set(file.kind, n);
    const label = (total.get(file.kind) ?? 1) > 1 ? `${ARCHIVE_FILE_KIND_LABELS[file.kind]} ${n}` : ARCHIVE_FILE_KIND_LABELS[file.kind];
    return { file, label, n };
  });
  return { middle: labelled.filter((d) => d.file.kind === 'cv'), right: labelled.filter((d) => d.file.kind !== 'cv') };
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
/**
 * The session a call is made with, or a way to read the newest one
 * (Step 126): an import that runs for many minutes signs each call with
 * the token of that moment, never one that expired on the way.
 */
export type SessionSource = Session | null | (() => Session | null);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function call(session: SessionSource, body: Record<string, unknown>): Promise<any> {
  return invokeFunction('application-archive', { body, session: typeof session === 'function' ? session() : session });
}

export async function listArchive(session: SessionSource): Promise<{ entries: ArchiveListEntry[]; can_keep: boolean; show_code: boolean; today: string }> {
  const r = await call(session, { action: 'list' });
  return { entries: (r.entries ?? []) as ArchiveListEntry[], can_keep: !!r.can_keep, show_code: !!r.show_code, today: String(r.today ?? '') };
}

export interface ArchiveDetail {
  entry: ArchiveEntry;
  files: ArchiveFile[];
  others: ArchiveOther[];
  corrections: ArchiveCorrection[];
  can_keep: boolean;
  show_code: boolean;
  today: string;
}

export async function getArchiveEntry(session: SessionSource, id: string): Promise<ArchiveDetail> {
  const r = await call(session, { action: 'get', id });
  return { ...r, corrections: r.corrections ?? [], others: r.others ?? [], files: r.files ?? [], show_code: !!r.show_code } as ArchiveDetail;
}

/** The result of the check against the register. */
export interface ReconcileResult {
  matched: number; joined: number; outcomes: number; divisions: number; names: number; not_found: number; linked?: number;
  codes?: { given: number; merged: number };
}

/** Checks every past round against the member register (the President, the Vice President, the association account). */
export async function reconcileArchive(session: SessionSource): Promise<ReconcileResult> {
  return call(session, { action: 'reconcile' });
}

/** "Not the same person": the check's changes put back, and the application kept apart from that person. */
export async function unlinkArchiveEntry(session: SessionSource, id: string): Promise<{ restored: number }> {
  return call(session, { action: 'unlink', id });
}

/** After an import: documents uploaded more than an hour ago that no application records are deleted. */
export async function tidyArchive(session: SessionSource): Promise<{ removed: number }> {
  return call(session, { action: 'tidy' });
}

export async function archiveFileUrl(session: SessionSource, fileId: string, mode: 'view' | 'download'): Promise<{ url: string; name: string }> {
  return call(session, { action: 'file-url', file_id: fileId, mode });
}

/**
 * Erase an application of a past round (Step 127: only on a request for
 * deletion, with the day it was received, from the person file).
 */
export async function deleteArchiveEntry(session: SessionSource, id: string, requestedOn: string): Promise<void> {
  await call(session, { action: 'delete', id, requested_on: requestedOn });
}

export async function removeArchiveFile(session: SessionSource, fileId: string): Promise<void> {
  await call(session, { action: 'remove-file', file_id: fileId });
}

// ── The person file (Step 126) ──────────────────────────────────────
// Every application of one person of the register, in the rounds before
// the website and on it, oldest first, with who referred them and the
// documents kept: for the President, the Vice President and the
// association account (the server refuses anybody else). The same person
// by their code, the check against the register, an address or the
// account of their member record, never by a name.
export interface PersonArchiveApplication {
  kind: 'archive';
  id: string;
  round_key: string;
  round: string;
  source: 'form' | 'referral';
  referred_by: string | null;
  first_choice: string | null;
  stage: string | null;
  outcome: string | null;
  outcome_source: string | null;
  accepted_in: string | null;
  attached: ArchiveAttached | null;
  documents: Array<{ kind: ArchiveFileKind; file_id: string; file_name: string; content_type: string | null }>;
}
export interface PersonWebsiteApplication {
  kind: 'website';
  id: string;
  round_key: string;
  round: string;
  source: 'website';
  referred_by: null;
  first_choice: string | null;
  second_choice: string | null;
  status: ApplicationStatus;
  offer_division: string | null;
  created_at: string;
  documents: Array<{ kind: 'cv' | 'answer' }>;
}
export type PersonApplication = PersonArchiveApplication | PersonWebsiteApplication;

export async function personApplications(session: SessionSource, personId: string): Promise<{ applications: PersonApplication[]; referred_by: string[] }> {
  const r = await call(session, { action: 'person', person_id: personId });
  return { applications: (r.applications ?? []) as PersonApplication[], referred_by: (r.referred_by ?? []) as string[] };
}

/** "Applied once", "Applied twice", "Applied 3 times". */
export function appliedLine(n: number): string {
  if (n <= 0) return 'No application found';
  if (n === 1) return 'Applied once';
  if (n === 2) return 'Applied twice';
  return `Applied ${n} times`;
}

// ── The import ──────────────────────────────────────────────────────
// Step 125c: every part of the package carries the whole manifest, each
// document says which part holds it, and the manifest says its edition.
// A part can be imported on its own, in any order, as often as wanted:
// the server (planImportChunk in supabase/functions/_shared/
// application-archive.ts) adds an application once and a document once,
// removes an earlier copy the package no longer lists once the package's
// own copy of it is kept (never before), and never adds back what was
// deleted on request or removed by hand. A document of a part not chosen
// is never a failure: it waits for that part.
export interface PackageFile { id: string; kind: ArchiveFileKind; path: string; name: string; bytes: number; sha256: string; part?: number }
export interface PackageEntry {
  import_key: string;
  round: string;
  round_label: string;
  email: string | null;
  bocconi_id: string | null;
  outcome: string | null;
  files: PackageFile[];
  /** Step 126: what the applicant attached to the round's form, and what became of each. */
  attached?: ArchiveAttached | null;
  /**
   * Step 126b: the facts it completes (the new value is the entry's own),
   * each with the value it knew before and its evidence; `clear` for an
   * address shown to be wrong, which the entry no longer carries.
   */
  complete?: Array<{ field: ArchiveCompletable; was: string | null; evidence: string; clear?: boolean }>;
  /** Step 126b: documents it had attached to this application by mistake, by checksum. */
  detach?: Array<{ sha256: string; name: string; evidence: string }>;
  [field: string]: unknown;
}
export interface PackageRound { key: string; label: string; applications: number; files: number; keep_until: string }
export interface ArchivePackage {
  kind: string;
  version: number;
  /** The edition ('125c'); the first package carried none. */
  edition?: string;
  /** How many parts the package comes in (Step 125c). */
  parts?: number;
  rounds: PackageRound[];
  applications: PackageEntry[];
  totals: { applications: number; files: number; bytes: number };
}

/** The oldest edition an import accepts: the server's ARCHIVE_EDITION_MIN (a test keeps them equal). */
export const ARCHIVE_EDITION_MIN = '125c';
/** The newest edition, the only one whose import changes or removes anything: the server's ARCHIVE_EDITION_LATEST. */
export const ARCHIVE_EDITION_LATEST = '126b';
export const ARCHIVE_OLD_EDITION = 'This edition of the package is too old to import. Use the parts of edition 125c or later (folders named MIMS-Past-Rounds-125c-part-1 to -part-3, MIMS-Past-Rounds-126-part-4 and MIMS-Past-Rounds-126b-part-5): each part can be imported on its own.';

/** An edition's place in time, as the server's editionRank: '125' (none) < '125b' < '125c'. */
export function editionRank(edition: unknown): number {
  const raw = edition === undefined || edition === null || edition === '' ? '125' : String(edition).trim().toLowerCase();
  const m = /^(\d{1,4})([a-z]?)$/.exec(raw);
  if (!m) return 0;
  return Number(m[1]) * 100 + (m[2] ? m[2].charCodeAt(0) - 96 : 0);
}

export function editionAccepted(edition: unknown): boolean {
  return editionRank(edition) >= editionRank(ARCHIVE_EDITION_MIN);
}

/** Is it the newest edition (or a later one)? */
export function editionIsLatest(edition: unknown): boolean {
  return editionRank(edition) >= editionRank(ARCHIVE_EDITION_LATEST);
}

export interface ReadPackage {
  pkg: ArchivePackage;
  /** The package's documents found in the folders, by their file name (f0001.pdf). */
  found: Map<string, File>;
  /** The package's documents not in the folders chosen (they wait for their part). */
  missing: string[];
  /** How many parts the package comes in, and which of them the folders chosen hold in full or in part. */
  partCount: number;
  partsChosen: number[];
  /** The documents in the folders chosen, by file key (import key and checksum). */
  local: Set<string>;
}

const baseName = (p: string) => p.split('/').pop() ?? p;
const extOf = (p: string) => (p.split('.').pop() ?? '').toLowerCase();
/** A document's key, as the server's fileKeyOf. */
export const fileKeyOf = (importKey: string, sha256: string) => `${importKey}:${sha256}`;

/** Said when the folders chosen hold no manifest. */
export const NO_MANIFEST = 'No manifest.json in the folders chosen. Every part of the package holds one: choose the folder of any part, for example MIMS-Past-Rounds-126b-part-5.';

/**
 * Reads the package from the files of one or more folders: its manifest
 * (every part of edition 125c holds the same one), and its documents
 * wherever they sit. The parts may be chosen one at a time or together.
 */
export async function readPackage(files: ArrayLike<File>): Promise<ReadPackage> {
  const list = Array.from(files);
  const manifests = list.filter((f) => f.name === 'manifest.json');
  if (!manifests.length) throw new Error(NO_MANIFEST);
  // Folders of parts of different editions chosen together: the newest
  // manifest speaks for the package (Step 126b), so its corrections apply.
  let pkg: ArchivePackage | null = null;
  for (const manifest of manifests) {
    let read: ArchivePackage;
    try {
      read = JSON.parse(await manifest.text()) as ArchivePackage;
    } catch {
      throw new Error('The manifest could not be read. Unzip that part again and choose its folder.');
    }
    if (read?.kind !== 'mims-application-archive' || read.version !== 1 || !Array.isArray(read.applications)) {
      throw new Error('This is not a package of past applications.');
    }
    if (!pkg || editionRank(read.edition) > editionRank(pkg.edition)) pkg = read;
  }
  if (!pkg) throw new Error(NO_MANIFEST);
  if (!editionAccepted(pkg.edition)) throw new Error(ARCHIVE_OLD_EDITION);
  const byName = new Map<string, File>();
  for (const f of list) if (/^f\d{4,6}\.(pdf|docx|doc)$/i.test(f.name) && !byName.has(f.name)) byName.set(f.name, f);
  const found = new Map<string, File>();
  const missing: string[] = [];
  const local = new Set<string>();
  const chosen = new Set<number>();
  let partCount = Number(pkg.parts) || 0;
  for (const a of pkg.applications) {
    for (const d of a.files ?? []) {
      partCount = Math.max(partCount, Number(d.part) || 0);
      const file = byName.get(baseName(d.path));
      if (file) {
        found.set(baseName(d.path), file);
        local.add(fileKeyOf(a.import_key, d.sha256));
        chosen.add(Number(d.part) || 1);
      } else missing.push(baseName(d.path));
    }
  }
  return { pkg, found, missing, partCount: Math.max(partCount, 1), partsChosen: [...chosen].sort((x, y) => x - y), local };
}

export interface ArchivePlan {
  rounds: Array<{ key: string; label: string; total: number; add: number; files: number; files_new: number; keep_until: string | null }>;
  /**
   * Part by part: the documents in it, already kept, still to add, removed
   * for good, and the earlier copies whose replacement it brings (Step 125c).
   */
  parts?: Array<{ part: number; total: number; kept: number; to_add: number; removed: number; replaces?: number }>;
  entries: number;
  entries_new: number;
  files: number;
  files_new: number;
  joined_from_register: number;
  applied_again_on_the_website: number;
  /** Names the package corrects in applications already kept (Step 125b). */
  names_corrected?: number;
  /** Applications of the package deleted on request: left out for good. */
  deleted?: number;
  /** Earlier copies whose replacement is already kept: removed by the next import of any part. */
  replace?: number;
  /** Earlier copies the package has no copy of: left as they are. */
  unlisted?: number;
  /** Applications already kept whose record of what was attached the import writes (Step 126). */
  attached_new?: number;
  /** Facts of applications already kept that the import completes from the referral emails (Step 126b). */
  completed_new?: number;
  /** Facts left alone because they were changed since the package was prepared (Step 126b). */
  complete_skipped?: number;
  /** Documents the import takes off the application they were attached to by mistake (Step 126b). */
  detach_new?: number;
  /** An edition older than the newest: it adds what is missing and changes nothing (Step 126b). */
  older_edition?: boolean;
  refused: number;
}

/** The value an entry of the package gives a fact it completes (as the server's factOf). */
export function completedValue(a: PackageEntry, field: ArchiveCompletable): string | null {
  const raw = field === 'also_referred_by'
    ? (a.details && typeof a.details === 'object' ? (a.details as Record<string, unknown>).also_referred_by : null)
    : a[field];
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

/** What the import would do, asked of the server before anything is written. */
export async function planImport(session: SessionSource, pkg: ArchivePackage): Promise<ArchivePlan> {
  const entries = pkg.applications.map((a) => ({
    import_key: a.import_key, round: a.round, email: a.email, bocconi_id: a.bocconi_id, outcome: a.outcome,
    full_name: typeof a.full_name === 'string' ? a.full_name : '', name_was: typeof a.name_was === 'string' ? a.name_was : '',
    files: (a.files ?? []).map((f) => ({ sha256: f.sha256, part: f.part ?? null, kind: f.kind })),
    attached: a.attached ?? null,
    // Step 126b: the facts it completes (with the new value, the entry's own) and the documents it takes off.
    complete: (a.complete ?? []).map((c) => ({ field: c.field, was: c.was ?? null, value: completedValue(a, c.field), clear: c.clear === true }))
      .filter((c) => c.value !== null || (c.clear && c.field === 'email' && c.was !== null)),
    detach: (a.detach ?? []).map((d) => d.sha256),
  }));
  return call(session, { action: 'plan', edition: pkg.edition ?? null, entries });
}

/** The parts of the plan, with whether the folders chosen hold each. */
export function partRows(plan: ArchivePlan, read: Pick<ReadPackage, 'partCount' | 'partsChosen'>): Array<{ part: number; total: number; kept: number; to_add: number; removed: number; replaces: number; chosen: boolean; complete: boolean }> {
  const byPart = new Map((plan.parts ?? []).map((p) => [p.part, p]));
  const out = [];
  for (let n = 1; n <= read.partCount; n += 1) {
    const p = byPart.get(n) ?? { part: n, total: 0, kept: 0, to_add: 0, removed: 0 };
    out.push({ ...p, replaces: p.replaces ?? 0, chosen: read.partsChosen.includes(n), complete: p.to_add === 0 });
  }
  return out;
}

/**
 * The earlier copies an import of the folders chosen removes: those whose
 * replacement is already kept, and those whose replacement a part chosen
 * brings. The others stay until their replacement is kept.
 */
export function replaceCount(plan: ArchivePlan, read: Pick<ReadPackage, 'partCount' | 'partsChosen'>): number {
  return (plan.replace ?? 0) + partRows(plan, read).filter((p) => p.chosen).reduce((sum, p) => sum + p.replaces, 0);
}

/** Is there anything for an import of the folders chosen to do? */
export function planHasWork(plan: ArchivePlan, read?: Pick<ReadPackage, 'partCount' | 'partsChosen'>): boolean {
  const docs = read ? partRows(plan, read).some((p) => p.chosen && p.to_add > 0) : plan.files_new > 0;
  return plan.entries_new > 0 || docs || (plan.names_corrected ?? 0) > 0 || (plan.replace ?? 0) > 0 || (plan.attached_new ?? 0) > 0
    || (plan.completed_new ?? 0) > 0 || (plan.detach_new ?? 0) > 0;
}

/**
 * The documents an import did not find in storage, split: those of the
 * folders chosen did not make it (a failure, worth a second run); the
 * others belong to parts not chosen and simply wait for them.
 */
export function splitMissing(missingKeys: readonly string[], local: ReadonlySet<string>): { failed: string[]; elsewhere: number } {
  const failed: string[] = [];
  let elsewhere = 0;
  for (const key of new Set(missingKeys)) {
    if (local.has(key)) failed.push(key); else elsewhere += 1;
  }
  return { failed, elsewhere };
}

async function sha256Of(file: File): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface ImportProgress { phase: 'upload' | 'save' | 'check'; done: number; total: number }
export interface ImportResult {
  added: number; already: number; renamed: number; files_added: number; files_missing: number;
  /** Earlier copies the package no longer lists, removed (each document kept once). */
  replaced: number;
  /** Documents of parts not chosen this time: they wait for their part, never a failure. */
  elsewhere: number;
  /** Applications deleted on request, left out for good. */
  refused_deleted: number;
  /** Applications already kept whose record of what was attached was written (Step 126). */
  attached: number;
  /** Facts completed from the referral emails (Step 126b). */
  completed: number;
  /** Documents taken off the application they were attached to by mistake (Step 126b). */
  detached: number;
  missing: string[]; refused: string[];
  /** Documents of the folders chosen that did not make it: a real failure, worth a second run. */
  failed: string[];
  /** The check against the register that follows the import (null if it did not run). */
  check: ReconcileResult | null;
  /** Documents deleted from storage because no application records them. */
  removed: number;
}

/**
 * Uploads the documents of the folders chosen that are not yet kept, each
 * checked against its checksum, then saves the applications. Safe to run
 * again, part by part or all at once: the server skips what it already
 * has and records a document only once it finds it uploaded.
 */
export async function runImport(
  session: SessionSource,
  read: ReadPackage,
  onProgress: (p: ImportProgress) => void,
): Promise<ImportResult> {
  const { pkg, found, local } = read;
  const edition = pkg.edition ?? null;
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
      edition,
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
  // 2. The applications, a hundred and fifty at a time, each with every
  // document the package lists for it (so the server knows the whole set).
  const total: ImportResult = { added: 0, already: 0, renamed: 0, files_added: 0, files_missing: 0, replaced: 0, elsewhere: 0, refused_deleted: 0, attached: 0, completed: 0, detached: 0, missing: [], refused: [], failed, check: null, removed: 0 };
  const failedKeys = new Set<string>();
  onProgress({ phase: 'save', done: 0, total: pkg.applications.length });
  for (let i = 0; i < pkg.applications.length; i += 150) {
    const chunk = pkg.applications.slice(i, i + 150).map((a) => ({
      ...a,
      files: (a.files ?? []).map((f) => ({ kind: f.kind, name: f.name, bytes: f.bytes, sha256: f.sha256, ext: extOf(f.path), part: f.part ?? null })),
    }));
    const r = await call(session, { action: 'import', edition, entries: chunk });
    total.added += r.added ?? 0;
    total.already += r.already ?? 0;
    total.renamed += r.renamed ?? 0;
    total.files_added += r.files_added ?? 0;
    total.replaced += r.replaced ?? 0;
    total.attached += r.attached ?? 0;
    total.completed += r.completed ?? 0;
    total.detached += r.detached ?? 0;
    total.refused_deleted += r.refused_deleted ?? 0;
    total.refused.push(...(r.refused ?? []));
    // A document not found: in a part not chosen (it waits), or one of the
    // folders chosen that did not make it (a failure).
    const split = splitMissing((r.missing_keys ?? []) as string[], local);
    for (const key of split.failed) failedKeys.add(key);
    total.elsewhere += split.elsewhere;
    onProgress({ phase: 'save', done: Math.min(i + 150, pkg.applications.length), total: pkg.applications.length });
  }
  for (const a of pkg.applications) for (const f of a.files ?? []) {
    if (failedKeys.has(fileKeyOf(a.import_key, f.sha256)) && !failed.some((x) => x.startsWith(`${a.round_label}: ${f.name}`))) {
      failed.push(`${a.round_label}: ${f.name} (not found in storage after the upload)`);
    }
  }
  total.files_missing = failedKeys.size;
  // 3. The check against the register (who joined, in which division,
  // under which name), then the documents no application records. Each
  // is safe to run again, and Past Rounds offers the check on its own.
  onProgress({ phase: 'check', done: 0, total: 1 });
  try { total.check = await reconcileArchive(session); } catch { total.check = null; }
  try { total.removed = (await tidyArchive(session)).removed ?? 0; } catch { total.removed = 0; }
  onProgress({ phase: 'check', done: 1, total: 1 });
  return total;
}
