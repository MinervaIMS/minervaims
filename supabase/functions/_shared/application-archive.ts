// =====================================================================
// EARLIER APPLICATIONS (Step 125): the archive's rules, in one place.
// ---------------------------------------------------------------------
// The rounds the association received before the website's application
// form (Fall 2023 to Spring 2026, by Google Form or a member's referral)
// are kept in public.application_archive, apart from the live
// applications, with their documents in the private bucket
// `application-archive` (migration 20270129090000).
//
// This file says what an archived application may hold, how long it is
// kept and how it is recognised as the same person's as a new one. Plain
// data and small functions with no imports, so that Deno (the
// `application-archive` and `admin-applications` functions) and Node (the
// tests) read the same rules.
//
// THE SAME PERSON is the same email address or the same Bocconi ID, as
// for the live rounds (application-lock.ts), never a name alone, because
// two applicants can share one.
//
// KEPT FOR FOUR YEARS after the end of the round (Privacy Policy, section
// 15): a round ends when the next one starts, on 15 January or 15 August
// (application-rounds.ts), so an application of Fall 2023 is kept until
// 15 January 2028 and one of Spring 2024 until 15 August 2028. Nothing is
// deleted by itself: the Past Rounds page lists what is due, and the
// President, the Vice President or the association account deletes it.
//
// Step 125b: Recruiting > Past Rounds is the President's, the Vice
// President's and the association account's page (ARCHIVE_KEEPER_ROLES).
// Every reviewer of Candidates Screening still reads, from a candidate's
// window, the earlier applications of that candidate (and only theirs).
// Lookups by key go to the data API in groups of ARCHIVE_LOOKUP_CHUNK,
// because the values travel in the address and a long one is refused.
// =====================================================================

export const ARCHIVE_BUCKET = 'application-archive';
/** The largest document kept, as the bucket allows. */
export const ARCHIVE_FILE_MAX = 10 * 1024 * 1024;
/** How many entries one import request may carry, and how many uploads one request prepares. */
export const ARCHIVE_IMPORT_CHUNK = 150;
export const ARCHIVE_UPLOAD_CHUNK = 25;
/**
 * How many keys one lookup may carry. The data API puts them in the
 * address, and an address of more than a few thousand characters is
 * refused: an import of 150 applications asked for 300 documents at once
 * and its save failed (Step 125b).
 */
export const ARCHIVE_LOOKUP_CHUNK = 50;

/** The roles that keep Past Rounds, with the association account: read it, import, check it against the register, delete. */
export const ARCHIVE_KEEPER_ROLES = ['admin', 'president', 'vice_president'] as const;
/** The roles that read the internal codes, as in People > Time Machine (show_codes, migration 20261025090000). */
export const CODE_ROLES = ['admin', 'president', 'vice_president', 'head_of_asset_management', 'head_of_operations'] as const;

/** A list in groups of `size`, for lookups that carry their keys in the address. */
export function chunked<T>(list: readonly T[], size: number = ARCHIVE_LOOKUP_CHUNK): T[][] {
  const out: T[][] = [];
  const step = Math.max(1, Math.floor(size));
  for (let i = 0; i < list.length; i += step) out.push(list.slice(i, i + step));
  return out;
}

/** A round's place in time: Spring before Fall of the same year ('2024-fall' after '2024-spring'). */
export function roundOrdinal(key: string): number {
  const m = /^(\d{4})-(spring|fall)$/.exec(String(key ?? ''));
  return m ? Number(m[1]) * 2 + (m[2] === 'fall' ? 1 : 0) : 0;
}

export const ARCHIVE_DIVISIONS = ['equity', 'investment', 'macro', 'portfolio', 'quant'] as const;
export const ARCHIVE_KINDS = ['cv', 'cover_letter', 'answer'] as const;
export const ARCHIVE_STAGES = ['not_contacted', 'contacted', 'interview_scheduled', 'interviewed', 'on_hold'] as const;
export const ARCHIVE_OUTCOMES = ['accepted', 'rejected', 'on_hold'] as const;
/** The documents the forms took, by extension. */
export const ARCHIVE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
};
/** The package the import reads (manifest.json). */
export const ARCHIVE_MANIFEST_KIND = 'mims-application-archive';
export const ARCHIVE_MANIFEST_VERSION = 1;

export type ArchiveKind = typeof ARCHIVE_KINDS[number];

export interface ArchiveNote {
  text: string;
  /** A document the note points to (a Google Drive link), shown as a link. */
  link: string | null;
  /** 'it' when the note was written in Italian and is shown in English. */
  language: 'it' | null;
  /** The words as written, for a translated note. */
  original: string | null;
  /** Why the note differs from the words written, when it does. */
  edited: string | null;
}

export interface ArchiveFileIn {
  kind: ArchiveKind;
  name: string;
  bytes: number;
  sha256: string;
  ext: string;
}

export interface ArchiveEntryIn {
  import_key: string;
  round_key: string;
  round_label: string;
  source: 'form' | 'referral';
  referred_by: string | null;
  submitted_at: string | null;
  full_name: string;
  email: string | null;
  bocconi_id: string | null;
  linkedin_url: string | null;
  study_year: string | null;
  programme: string | null;
  preferences: string[];
  operations_interest: boolean | null;
  stage: string | null;
  outcome: string | null;
  accepted_in: string | null;
  communication: string | null;
  notes: ArchiveNote[];
  details: Record<string, string | number | boolean>;
  files: ArchiveFileIn[];
  /**
   * A name the package corrected, with its evidence (Step 125b): an
   * application already kept under `was` takes the new name, and the
   * change is recorded beside it.
   */
  rename: { was: string; evidence: string } | null;
}

const ROUND_KEY = /^(\d{4})-(spring|fall)$/;
const IMPORT_KEY = /^(\d{4}-(?:spring|fall)):(form|referral):[a-z0-9-]{4,40}$/;
const SHA256 = /^[0-9a-f]{64}$/;

/** "Fall 2023" for '2023-fall', or null for anything else. */
export function roundLabelOf(roundKey: string): string | null {
  const m = ROUND_KEY.exec(String(roundKey ?? ''));
  if (!m) return null;
  return `${m[2] === 'fall' ? 'Fall' : 'Spring'} ${m[1]}`;
}

/** The day an archived application is due for deletion: four years after its round ends. */
export function keepUntil(roundKey: string): string | null {
  const m = ROUND_KEY.exec(String(roundKey ?? ''));
  if (!m) return null;
  const year = Number(m[1]);
  return m[2] === 'fall' ? `${year + 5}-01-15` : `${year + 4}-08-15`;
}

/** Is it due for deletion on this day (YYYY-MM-DD, Rome)? */
export function isDue(keepUntilDay: string, today: string): boolean {
  return String(keepUntilDay) <= String(today);
}

/** The keys that say an archived application and another one are one person's: never a name. */
export function archiveKeys(a: { email?: string | null; bocconi_id?: string | null }): string[] {
  const keys: string[] = [];
  const email = String(a.email ?? '').trim().toLowerCase();
  if (email.includes('@')) keys.push(`e:${email}`);
  const id = String(a.bocconi_id ?? '').replace(/\D/g, '');
  if (id.length >= 5) keys.push(`b:${id}`);
  return keys;
}

/** The file's key: one application, one content, so an import never stores a document twice. */
export function fileKeyOf(importKey: string, sha256: string): string {
  return `${importKey}:${sha256}`;
}

// ── Reading what the browser sends ──────────────────────────────────
const text = (v: unknown, max: number): string | null => {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max) : null;
};
const longText = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s ? s.slice(0, max) : null;
};

function readNote(raw: unknown): ArchiveNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const n = raw as Record<string, unknown>;
  const body = longText(n.text, 2000);
  if (!body) return null;
  const link = text(n.link, 500);
  return {
    text: body,
    link: link && /^https:\/\/[^\s]+$/.test(link) ? link : null,
    language: n.language === 'it' ? 'it' : null,
    original: longText(n.original, 2000),
    edited: text(n.edited, 300),
  };
}

function readFile(raw: unknown): ArchiveFileIn | string {
  if (!raw || typeof raw !== 'object') return 'a document without its details';
  const f = raw as Record<string, unknown>;
  const kind = String(f.kind ?? '');
  if (!(ARCHIVE_KINDS as readonly string[]).includes(kind)) return 'a document of an unknown kind';
  const sha = String(f.sha256 ?? '').toLowerCase();
  if (!SHA256.test(sha)) return 'a document without its checksum';
  const bytes = Number(f.bytes);
  if (!Number.isInteger(bytes) || bytes <= 0 || bytes > ARCHIVE_FILE_MAX) return 'a document larger than 10 MB, or empty';
  const name = text(f.name, 200) ?? 'document';
  const ext = String(f.ext ?? name.split('.').pop() ?? '').toLowerCase();
  if (!ARCHIVE_TYPES[ext]) return 'a document that is not a PDF or a Word file';
  return { kind: kind as ArchiveKind, name, bytes, sha256: sha, ext };
}

/**
 * One application of the package, checked as the server receives it:
 * a clean copy, or the reason it is refused. Every field is checked again
 * here, whatever the page checked, because the package comes from a file.
 */
export function readArchiveEntry(raw: unknown): { entry: ArchiveEntryIn } | { error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Not an application.' };
  const r = raw as Record<string, unknown>;
  const importKey = String(r.import_key ?? '');
  const km = IMPORT_KEY.exec(importKey);
  if (!km) return { error: 'An application without a valid key.' };
  const roundKey = String(r.round ?? r.round_key ?? '');
  if (roundKey !== km[1]) return { error: 'An application whose round does not match its key.' };
  const roundLabel = roundLabelOf(roundKey);
  if (!roundLabel) return { error: 'An application of an unknown round.' };
  const fullName = text(r.full_name, 160);
  if (!fullName) return { error: 'An application without a name.' };
  const source = r.source === 'referral' ? 'referral' : 'form';
  if (source !== km[2]) return { error: 'An application whose source does not match its key.' };
  const emailRaw = text(r.email, 254)?.toLowerCase() ?? null;
  const email = emailRaw && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(emailRaw) ? emailRaw : null;
  const idDigits = String(r.bocconi_id ?? '').replace(/\D/g, '');
  const bocconi = idDigits.length >= 5 && idDigits.length <= 9 ? idDigits : null;
  const linkedin = text(r.linkedin_url, 300);
  const submitted = text(r.submitted_at, 40);
  const prefs = Array.isArray(r.preferences)
    ? [...new Set(r.preferences.map(String).filter((d) => (ARCHIVE_DIVISIONS as readonly string[]).includes(d)))].slice(0, 5)
    : [];
  const stage = r.stage == null ? null : String(r.stage);
  if (stage !== null && !(ARCHIVE_STAGES as readonly string[]).includes(stage)) return { error: 'An application at an unknown stage.' };
  const outcome = r.outcome == null ? null : String(r.outcome);
  if (outcome !== null && !(ARCHIVE_OUTCOMES as readonly string[]).includes(outcome)) return { error: 'An application with an unknown outcome.' };
  const acceptedIn = r.accepted_in == null ? null : String(r.accepted_in);
  if (acceptedIn !== null && !(ARCHIVE_DIVISIONS as readonly string[]).includes(acceptedIn)) return { error: 'An application accepted in an unknown division.' };
  const notes = Array.isArray(r.notes) ? r.notes.slice(0, 30).map(readNote).filter((n): n is ArchiveNote => !!n) : [];
  const details: Record<string, string | number | boolean> = {};
  if (r.details && typeof r.details === 'object' && !Array.isArray(r.details)) {
    const d = r.details as Record<string, unknown>;
    if (Number.isInteger(d.submissions) && (d.submissions as number) > 1 && (d.submissions as number) < 20) details.submissions = d.submissions as number;
    if (typeof d.also_referred_by === 'string' && d.also_referred_by.trim()) details.also_referred_by = d.also_referred_by.trim().slice(0, 120);
    else if (d.also_referred_by === true) details.also_referred_by = true;
    if (d.surname_only === true) details.surname_only = true;
  }
  const files: ArchiveFileIn[] = [];
  if (Array.isArray(r.files)) {
    if (r.files.length > 12) return { error: 'An application with more than twelve documents.' };
    for (const f of r.files) {
      const read = readFile(f);
      if (typeof read === 'string') return { error: `An application with ${read}.` };
      if (!files.some((x) => x.sha256 === read.sha256)) files.push(read);
    }
  }
  const nameWas = text(r.name_was, 160);
  const nameEvidence = text(r.name_evidence, 300);
  return {
    entry: {
      import_key: importKey,
      round_key: roundKey,
      round_label: roundLabel,
      source,
      referred_by: text(r.referred_by, 120),
      submitted_at: submitted && !Number.isNaN(Date.parse(submitted)) ? new Date(submitted).toISOString() : null,
      full_name: fullName,
      email,
      bocconi_id: bocconi,
      linkedin_url: linkedin && /^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(linkedin) ? linkedin : null,
      study_year: text(r.study_year, 60),
      programme: text(r.programme, 120),
      preferences: prefs,
      operations_interest: typeof r.operations_interest === 'boolean' ? r.operations_interest : null,
      stage,
      outcome,
      accepted_in: acceptedIn,
      communication: text(r.communication, 60),
      notes,
      details,
      files,
      rename: nameWas && nameEvidence && nameWas !== fullName ? { was: nameWas, evidence: nameEvidence } : null,
    },
  };
}

// ── The same person in the live rounds ──────────────────────────────
/** What Candidates Screening reads of an earlier application, to mark a candidate who applied before. */
export interface ArchiveIdentity {
  id: string;
  email: string | null;
  bocconi_id: string | null;
  round_key: string;
  round_label: string;
  source: string;
  preferences: string[] | null;
  stage: string | null;
  outcome: string | null;
  outcome_source: string | null;
  accepted_in: string | null;
}

/** One earlier application of a live candidate, as the candidate's window lists it. */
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

const archiveSort = roundOrdinal;

/**
 * For each live application, the same person's earlier applications in
 * the archive, newest first: linked through the email address or the
 * Bocconi ID, directly or through another of their applications, never
 * through a name.
 */
export function archiveMatches(
  apps: ReadonlyArray<{ id: string; email?: string | null; bocconi_id?: string | null }>,
  archive: readonly ArchiveIdentity[],
): Map<string, ArchiveMatch[]> {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = x;
    while (parent.get(c) !== r) { const n = parent.get(c)!; parent.set(c, r); c = n; }
    return r;
  };
  const byKey = new Map<string, string>();
  const add = (node: string, keys: string[]) => {
    parent.set(node, node);
    for (const k of keys) {
      const seen = byKey.get(k);
      if (seen) { const a = find(node), b = find(seen); if (a !== b) parent.set(a, b); } else byKey.set(k, node);
    }
  };
  for (const a of archive) add(`a:${a.id}`, archiveKeys(a));
  for (const w of apps) add(`w:${w.id}`, archiveKeys(w));
  const groups = new Map<string, ArchiveIdentity[]>();
  for (const a of archive) {
    const g = find(`a:${a.id}`);
    (groups.get(g) ?? groups.set(g, []).get(g)!).push(a);
  }
  const out = new Map<string, ArchiveMatch[]>();
  for (const w of apps) {
    const found = groups.get(find(`w:${w.id}`));
    if (!found?.length) continue;
    out.set(w.id, [...found]
      .sort((x, y) => archiveSort(y.round_key) - archiveSort(x.round_key))
      .map((a) => ({
        id: a.id, round_key: a.round_key, round: a.round_label, source: a.source,
        first_choice: a.preferences?.[0] ?? null, stage: a.stage, outcome: a.outcome,
        outcome_source: a.outcome_source, accepted_in: a.accepted_in,
      })));
  }
  return out;
}
