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
//
// Step 125c: THE IMPORT IS DECIDED HERE, by `planImportChunk`, a pure
// function the tests run through every order of the package's parts.
// Every part carries the whole manifest and can be imported on its own,
// in any order, as many times as wanted: an application is added once
// (its import key), a document once (its file key), and the package is
// the one source of an application's documents, so a copy it no longer
// lists (a Word file it now gives as PDF) is removed. An application
// deleted on request and a document removed by hand are remembered
// (application_archive_deleted, application_archive_removed_files) and
// never added again. An edition older than ARCHIVE_EDITION_MIN is
// refused, so an old copy of the package on a computer cannot bring
// back what a newer one replaced.
//
// Step 126b: THE REFERRAL EMAILS. An application keeps a fourth kind of
// document, the email it was sent as ('email', ARCHIVE_FILE_KINDS), and
// the package completes, from those emails, the facts the round sheets
// left out (an address, a Bocconi ID, the year and programme, the
// referee's full name, the day it was sent: ARCHIVE_COMPLETABLE), each
// only where the stored value is still the one the package knew, with its
// evidence kept beside the application. A document the package attached
// to the wrong application is taken off it (`detach`: its row saved in
// data_backup, its key kept so that no import attaches it there again).
// Only the newest edition (ARCHIVE_EDITION_LATEST) changes or removes
// anything: an older one may still add what is missing, never take back
// what a newer one wrote.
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
/** The documents a round's form took: what `attached` records. */
export const ARCHIVE_KINDS = ['cv', 'cover_letter', 'answer'] as const;
/**
 * Every kind of document an application keeps (Step 126b): the form's
 * three, and the email a referral was sent as.
 */
export const ARCHIVE_FILE_KINDS = ['cv', 'cover_letter', 'answer', 'email'] as const;
/**
 * The facts the package may complete on an application (Step 126b), from
 * the emails a referral was sent as: never a name (renamed with its own
 * evidence), an outcome or a division (the check against the register).
 */
export const ARCHIVE_COMPLETABLE = ['email', 'bocconi_id', 'study_year', 'programme', 'referred_by', 'submitted_at', 'linkedin_url', 'also_referred_by'] as const;
/**
 * The facts the package may clear when the value recorded is shown to be
 * wrong (Step 126b): an address, so that a wrong one links nobody.
 */
export const ARCHIVE_CLEARABLE = ['email'] as const;
/**
 * The Society's own address (OWNER_EMAIL in access.ts, a test keeps them
 * equal): a round sheet once recorded it as an applicant's. It is never an
 * applicant's, so it is never read as one and never links two applications.
 */
export const SOCIETY_ADDRESS = 'as.minerva@unibocconi.it';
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

/** The oldest edition of the package an import accepts (Step 125c: every part carries the manifest). */
export const ARCHIVE_EDITION_MIN = '125c';
/**
 * The newest edition (Step 126b): the only one whose import changes or
 * removes anything (names and facts completed, what was attached, copies
 * replaced, documents taken off the wrong application). An older edition
 * of 125c on adds only what is missing.
 */
export const ARCHIVE_EDITION_LATEST = '126b';
/** Said when an edition older than ARCHIVE_EDITION_MIN is chosen. */
export const ARCHIVE_OLD_EDITION = 'This edition of the package is too old to import. Use the parts of edition 125c or later (folders named MIMS-Past-Rounds-125c-part-1 to -part-3, MIMS-Past-Rounds-126-part-4 and MIMS-Past-Rounds-126b-part-5): each part can be imported on its own.';

/**
 * An edition's place in time: the first package carried none ('125'),
 * then '125b', '125c' and so on. Anything unreadable ranks lowest.
 */
export function editionRank(edition: unknown): number {
  const raw = edition === undefined || edition === null || edition === '' ? '125' : String(edition).trim().toLowerCase();
  const m = /^(\d{1,4})([a-z]?)$/.exec(raw);
  if (!m) return 0;
  return Number(m[1]) * 100 + (m[2] ? m[2].charCodeAt(0) - 96 : 0);
}

/** May a package of this edition be imported? */
export function editionAccepted(edition: unknown): boolean {
  return editionRank(edition) >= editionRank(ARCHIVE_EDITION_MIN);
}

/** Is it the newest edition (or a later one), whose import may change and remove? */
export function editionIsLatest(edition: unknown): boolean {
  return editionRank(edition) >= editionRank(ARCHIVE_EDITION_LATEST);
}

export type ArchiveKind = typeof ARCHIVE_KINDS[number];
export type ArchiveFileKind = typeof ARCHIVE_FILE_KINDS[number];
export type ArchiveCompletable = typeof ARCHIVE_COMPLETABLE[number];

/**
 * What became of a document the applicant attached to the round's form
 * (Step 126): kept in the archive, no longer in the Society's Google
 * Drive when the package was prepared, an empty file, or still to come.
 */
export const ARCHIVE_ATTACHED_STATES = ['kept', 'deleted', 'empty', 'pending'] as const;
export type ArchiveAttachedState = typeof ARCHIVE_ATTACHED_STATES[number];
export type ArchiveAttached = Partial<Record<ArchiveKind, ArchiveAttachedState>>;

/** The package's record of what was attached, read strictly; null when it carries none. */
export function readAttached(raw: unknown): ArchiveAttached | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: ArchiveAttached = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(ARCHIVE_KINDS as readonly string[]).includes(k)) continue;
    if (!(ARCHIVE_ATTACHED_STATES as readonly string[]).includes(String(v))) continue;
    out[k as ArchiveKind] = v as ArchiveAttachedState;
  }
  return out;
}

/** The same record, whatever the order of its keys. */
export function sameAttached(a: ArchiveAttached | null | undefined, b: ArchiveAttached | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  return ARCHIVE_KINDS.every((k) => (a[k] ?? null) === (b[k] ?? null));
}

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
  kind: ArchiveFileKind;
  name: string;
  bytes: number;
  sha256: string;
  ext: string;
  /** The part of the package that carries it (Step 125c), when the manifest says. */
  part?: number | null;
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
  /** Step 126: what the applicant attached, when the package says (edition 126 on). */
  attached: ArchiveAttached | null;
  /**
   * Step 126b: the facts the package completes, each with the value it
   * knew before (`was`) and its evidence; the new value is the entry's own.
   */
  complete: ArchiveCompletion[];
  /** Step 126b: documents the package had attached to this application by mistake, by checksum. */
  detach: ArchiveDetach[];
}

/** One fact the package completes (Step 126b), or clears (`value` null) when the value recorded is shown to be wrong. */
export interface ArchiveCompletion {
  field: ArchiveCompletable;
  was: string | null;
  value: string | null;
  evidence: string;
}

/** One document to take off an application it was attached to by mistake (Step 126b). */
export interface ArchiveDetach {
  sha256: string;
  name: string;
  evidence: string;
}

/** A fact of an application as stored, in the words the package compares (Step 126b). */
export type ArchiveValues = Partial<Record<ArchiveCompletable, string | null>>;

/** The stored facts of a row of application_archive, read for the comparison. */
export function archiveValuesOf(row: Record<string, unknown>): ArchiveValues {
  const out: ArchiveValues = {};
  for (const field of ARCHIVE_COMPLETABLE) {
    if (field === 'also_referred_by') {
      const d = row.details && typeof row.details === 'object' && !Array.isArray(row.details) ? (row.details as Record<string, unknown>) : {};
      const v = d.also_referred_by;
      out[field] = v === true ? 'true' : typeof v === 'string' && v.trim() ? v.trim() : null;
    } else {
      const v = row[field];
      out[field] = v === null || v === undefined || String(v).trim() === '' ? null : String(v);
    }
  }
  return out;
}

/** Do two values of a fact say the same thing? A day as the same instant, an address in any case. */
export function sameFact(field: ArchiveCompletable, a: string | null | undefined, b: string | null | undefined): boolean {
  const x = a === undefined || a === null || String(a).trim() === '' ? null : String(a).trim();
  const y = b === undefined || b === null || String(b).trim() === '' ? null : String(b).trim();
  if (x === null || y === null) return x === y;
  if (field === 'submitted_at') {
    const tx = Date.parse(x), ty = Date.parse(y);
    return !Number.isNaN(tx) && tx === ty;
  }
  if (field === 'email') return x.toLowerCase() === y.toLowerCase();
  return x.replace(/\s+/g, ' ') === y.replace(/\s+/g, ' ');
}

/** The value the entry gives a fact it completes. */
function factOf(e: Omit<ArchiveEntryIn, 'complete' | 'detach'>, field: ArchiveCompletable): string | null {
  if (field === 'also_referred_by') {
    const v = e.details.also_referred_by;
    return typeof v === 'string' && v.trim() ? v.trim() : null;
  }
  const v = (e as unknown as Record<string, unknown>)[field];
  return typeof v === 'string' && v.trim() ? v : null;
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
  if (email.includes('@') && email !== SOCIETY_ADDRESS) keys.push(`e:${email}`);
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
  if (!(ARCHIVE_FILE_KINDS as readonly string[]).includes(kind)) return 'a document of an unknown kind';
  const sha = String(f.sha256 ?? '').toLowerCase();
  if (!SHA256.test(sha)) return 'a document without its checksum';
  const bytes = Number(f.bytes);
  if (!Number.isInteger(bytes) || bytes <= 0 || bytes > ARCHIVE_FILE_MAX) return 'a document larger than 10 MB, or empty';
  const name = text(f.name, 200) ?? 'document';
  const ext = String(f.ext ?? name.split('.').pop() ?? '').toLowerCase();
  if (!ARCHIVE_TYPES[ext]) return 'a document that is not a PDF or a Word file';
  const part = Number(f.part);
  return { kind: kind as ArchiveFileKind, name, bytes, sha256: sha, ext, part: Number.isInteger(part) && part >= 1 && part <= 50 ? part : null };
}

/** The package's completions of one entry, kept only where the entry gives the new value and it differs from `was`. */
function readCompletions(raw: unknown, e: Omit<ArchiveEntryIn, 'complete' | 'detach'>): ArchiveCompletion[] {
  if (!Array.isArray(raw)) return [];
  const out: ArchiveCompletion[] = [];
  for (const c of raw.slice(0, ARCHIVE_COMPLETABLE.length)) {
    if (!c || typeof c !== 'object') continue;
    const r = c as Record<string, unknown>;
    const field = String(r.field ?? '') as ArchiveCompletable;
    if (!(ARCHIVE_COMPLETABLE as readonly string[]).includes(field) || out.some((x) => x.field === field)) continue;
    const evidence = text(r.evidence, 300);
    const value = factOf(e, field);
    const was = r.was === null || r.was === undefined ? null : text(String(r.was), 300);
    // A value cleared only where the package says so, for an address, and only one recorded.
    const clears = !value && r.clear === true && (ARCHIVE_CLEARABLE as readonly string[]).includes(field) && !!was;
    if (!evidence || (!value && !clears)) continue;
    if (sameFact(field, was, value)) continue;
    out.push({ field, was, value: value ?? null, evidence });
  }
  return out;
}

/** The documents the package takes off one entry, by checksum, each with its evidence. */
function readDetach(raw: unknown): ArchiveDetach[] | string {
  if (!Array.isArray(raw)) return [];
  if (raw.length > 12) return 'more than twelve documents to take off';
  const out: ArchiveDetach[] = [];
  for (const d of raw) {
    if (!d || typeof d !== 'object') return 'a document to take off without its details';
    const r = d as Record<string, unknown>;
    const sha = String(r.sha256 ?? '').toLowerCase();
    if (!SHA256.test(sha)) return 'a document to take off without its checksum';
    const evidence = text(r.evidence, 300);
    if (!evidence) return 'a document to take off without its evidence';
    if (!out.some((x) => x.sha256 === sha)) out.push({ sha256: sha, name: text(r.name, 200) ?? 'document', evidence });
  }
  return out;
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
  const email = emailRaw && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(emailRaw) && emailRaw !== SOCIETY_ADDRESS ? emailRaw : null;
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
  const detach = readDetach(r.detach);
  if (typeof detach === 'string') return { error: `An application with ${detach}.` };
  // A document the package both lists and takes off is a package in error: it stays as it is.
  if (detach.some((d) => files.some((f) => f.sha256 === d.sha256))) return { error: 'An application that both lists a document and takes it off.' };
  const base: Omit<ArchiveEntryIn, 'complete' | 'detach'> = {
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
    attached: readAttached(r.attached),
  };
  return { entry: { ...base, complete: readCompletions(r.complete, base), detach } };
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

// ── The person file (Step 126) ──────────────────────────────────────
/** What is known of one person of the register, to find their applications. */
export interface PersonFacts {
  personId: string;
  /** people.code, the code every application of theirs carries. */
  code: string | null;
  /** Their member record's addresses (member_email_addresses: an address two members share is in neither's). */
  emails: ReadonlySet<string>;
  /** The accounts of their member records. */
  accounts: ReadonlySet<string>;
  /** The website's applications that carry their code (applicant_codes). */
  codeApps: ReadonlySet<string>;
}

export interface PersonArchiveRow {
  id: string; round_key: string; round_label: string; source: string; referred_by?: string | null;
  preferences?: string[] | null; stage?: string | null; outcome?: string | null; outcome_source?: string | null;
  accepted_in?: string | null; attached?: unknown; email?: string | null; person_id?: string | null;
  applicant_code?: string | null; register_unlinked?: string | null;
}
export interface PersonWebsiteRow {
  id: string; created_at: string; email?: string | null; user_id?: string | null; status: string;
  first_choice?: string | null; second_choice?: string | null; offer_division?: string | null;
  cv_path?: string | null; answer_path?: string | null;
  /** The round the application belongs to (roundOf in application-rounds.ts). */
  round_key: string; round: string;
}

/** An address as a key of the person: never the Society's own (Step 126b). */
const addressOf = (v: unknown) => {
  const a = String(v ?? '').trim().toLowerCase();
  return a === SOCIETY_ADDRESS ? '' : a;
};

/**
 * Is this application of a past round the person's? Their link from the
 * check against the register, their code, or one of their own addresses;
 * never a name. An application a keeper marked Not the same person stays
 * apart from that person whatever it shares with them.
 */
export function isPersonsArchive(a: PersonArchiveRow, f: PersonFacts): boolean {
  if (a.register_unlinked && a.register_unlinked === f.personId) return false;
  if (a.person_id && a.person_id === f.personId) return true;
  if (f.code && a.applicant_code === f.code) return true;
  const email = addressOf(a.email);
  return !!email && f.emails.has(email);
}

/** Is this application of the website's rounds the person's? Their code, account or one of their own addresses. */
export function isPersonsWebsite(a: PersonWebsiteRow, f: PersonFacts): boolean {
  if (f.codeApps.has(a.id)) return true;
  if (a.user_id && f.accounts.has(String(a.user_id))) return true;
  const email = addressOf(a.email);
  return !!email && f.emails.has(email);
}

/**
 * The first chapter of the person file: every application of theirs,
 * oldest first (the rounds before the website, then the website's), with
 * the route, the outcome and the documents kept, and who referred them.
 */
export function personFile(
  archive: readonly PersonArchiveRow[],
  files: ReadonlyArray<{ id: string; archive_id: string; kind: string; file_name: string; content_type?: string | null }>,
  website: readonly PersonWebsiteRow[],
  f: PersonFacts,
) {
  const own = archive.filter((a) => isPersonsArchive(a, f));
  const web = website.filter((a) => isPersonsWebsite(a, f));
  const applications = [
    ...own.map((a) => ({
      kind: 'archive' as const, id: a.id, round_key: a.round_key, round: a.round_label, sort: roundOrdinal(a.round_key) * 10,
      source: a.source, referred_by: a.referred_by ?? null, first_choice: a.preferences?.[0] ?? null,
      stage: a.stage ?? null, outcome: a.outcome ?? null, outcome_source: a.outcome_source ?? null, accepted_in: a.accepted_in ?? null,
      attached: readAttached(a.attached),
      documents: files.filter((d) => d.archive_id === a.id)
        .map((d) => ({ kind: d.kind, file_id: d.id, file_name: d.file_name, content_type: d.content_type ?? null })),
    })),
    ...web.map((a) => ({
      kind: 'website' as const, id: a.id, round_key: a.round_key, round: a.round, sort: roundOrdinal(a.round_key) * 10 + 1,
      source: 'website', referred_by: null, first_choice: a.first_choice ?? null, second_choice: a.second_choice ?? null,
      status: a.status, offer_division: a.offer_division ?? null, created_at: a.created_at,
      documents: [
        ...(a.cv_path ? [{ kind: 'cv' }] : []),
        ...(a.answer_path ? [{ kind: 'answer' }] : []),
      ],
    })),
  ].sort((x, y) => x.sort - y.sort || ('created_at' in x && 'created_at' in y ? String(x.created_at).localeCompare(String(y.created_at)) : 0));
  const referredBy = [...new Set(own.filter((a) => a.source === 'referral' && a.referred_by).map((a) => String(a.referred_by).trim()).filter(Boolean))];
  return { applications, referred_by: referredBy };
}

// ── The import, decided (Step 125c) ─────────────────────────────────
/** A document already recorded for an application. */
export interface RecordedFile {
  id: string;
  archive_id: string;
  file_key: string;
  storage_path: string;
  /** cv, cover_letter, answer or (Step 126b) email. */
  kind: string;
}

/** What the database and the bucket hold for one group of the import. */
export interface ImportFacts {
  /**
   * The applications already kept, by import key (with what they record
   * as attached, Step 126, and the facts the package may complete, Step 126b).
   */
  existing: ReadonlyMap<string, { id: string; full_name: string; attached?: ArchiveAttached | null; values?: ArchiveValues }>;
  /**
   * Is the package the newest edition (Step 126b, editionIsLatest)? Only
   * the newest changes or removes anything; an older one adds only what
   * is missing. Absent means the newest.
   */
  latest?: boolean;
  /** The documents recorded for those applications. */
  recorded: readonly RecordedFile[];
  /** Applications deleted for good (on request): never added again. */
  deleted: ReadonlySet<string>;
  /** Documents removed for good, by file key: never added again. */
  removed: ReadonlySet<string>;
  /** The objects found in the bucket: path to size. */
  objects: ReadonlyMap<string, number>;
  /** Where each document of the group is kept in the bucket: file key to path. */
  pathOf: ReadonlyMap<string, string>;
}

/** What one group of the import does, decided before anything is written. */
export interface ImportChunkPlan {
  /** Applications to add. */
  insert: ArchiveEntryIn[];
  /** Applications already kept. */
  kept: number;
  /** Applications deleted on request, left out for good. */
  refusedDeleted: string[];
  /** Names the package corrects, only where the stored name is still the old one. */
  rename: Array<{ import_key: string; id: string; was: string; name: string; evidence: string }>;
  /** Documents to record: found in the bucket at their size. */
  record: Array<{ import_key: string; file: ArchiveFileIn; file_key: string; storage_path: string }>;
  /** Documents already recorded. */
  already: number;
  /** Documents of the package not (yet) in the bucket: in a part not chosen, or an upload that failed. */
  missing: Array<{ import_key: string; round_label: string; file: ArchiveFileIn; file_key: string }>;
  /**
   * Earlier copies (a recorded document the package no longer lists, such
   * as a Word file it now gives as PDF), removed once the package's own
   * copy of that document (the same kind, for the same application) is
   * kept, never before.
   */
  replace: RecordedFile[];
  /** Earlier copies kept until the copy that replaces them is kept, or for good when the package has none. */
  waiting: number;
  /** Documents removed for good, left out. */
  skippedRemoved: number;
  /**
   * Applications already kept whose record of what was attached the
   * package brings or changes (Step 126). An older edition carries none
   * and changes nothing.
   */
  attach: Array<{ import_key: string; id: string; attached: ArchiveAttached }>;
  /**
   * Facts the package completes on applications already kept (Step 126b),
   * only where the stored value is still the one the package knew; `was`
   * is the value as stored, for the database to check again.
   */
  complete: Array<{ import_key: string; id: string; field: ArchiveCompletable; was: string | null; value: string | null; evidence: string }>;
  /** Facts left alone because someone changed them since the package was prepared. */
  completeSkipped: number;
  /**
   * Documents taken off the application they were attached to by mistake
   * (Step 126b): `recorded` when the archive holds it there (its row is
   * then saved, removed and its object deleted), otherwise only its key is
   * kept, so that no import attaches it there later.
   */
  detach: Array<{ import_key: string; id: string | null; file_key: string; name: string; evidence: string; recorded: boolean }>;
}

/**
 * One group of the import, decided. An application is added once (its
 * import key) and a document once (its file key); a document is recorded
 * only once found in the bucket at its size; the package is the one
 * source of an application's documents, so a recorded copy it does not
 * list is removed; and nothing deleted or removed for good comes back.
 * Run on the same group twice, the second run decides nothing new.
 */
export function planImportChunk(entries: readonly ArchiveEntryIn[], facts: ImportFacts): ImportChunkPlan {
  const plan: ImportChunkPlan = {
    insert: [], kept: 0, refusedDeleted: [], rename: [], record: [], already: 0, missing: [], replace: [], waiting: 0, skippedRemoved: 0,
    attach: [], complete: [], completeSkipped: 0, detach: [],
  };
  // Step 126b: only the newest edition changes or removes anything.
  const latest = facts.latest !== false;
  const byApplication = new Map<string, RecordedFile[]>();
  for (const r of facts.recorded) (byApplication.get(r.archive_id) ?? byApplication.set(r.archive_id, []).get(r.archive_id)!).push(r);
  const seen = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.import_key)) continue;
    seen.add(e.import_key);
    if (facts.deleted.has(e.import_key)) { plan.refusedDeleted.push(e.import_key); continue; }
    const kept = facts.existing.get(e.import_key);
    if (!kept) plan.insert.push(e);
    else {
      plan.kept += 1;
      // A name is corrected by the newest edition only, so that an earlier
      // part imported again never puts back a name a newer one corrected.
      if (latest && e.rename && kept.full_name === e.rename.was && e.full_name !== kept.full_name) {
        plan.rename.push({ import_key: e.import_key, id: kept.id, was: e.rename.was, name: e.full_name, evidence: e.rename.evidence });
      }
      if (latest && e.attached && !sameAttached(e.attached, kept.attached ?? null)) {
        plan.attach.push({ import_key: e.import_key, id: kept.id, attached: e.attached });
      }
      // A fact completed only where the stored value is still the one the
      // package knew: a value the register check or a person wrote since stays.
      if (latest && kept.values) {
        for (const c of e.complete ?? []) {
          const stored = kept.values[c.field] ?? null;
          if (sameFact(c.field, stored, c.value)) continue;
          if (sameFact(c.field, stored, c.was)) {
            plan.complete.push({ import_key: e.import_key, id: kept.id, field: c.field, was: stored, value: c.value, evidence: c.evidence });
          } else plan.completeSkipped += 1;
        }
      }
    }
    const recordedHere = kept ? byApplication.get(kept.id) ?? [] : [];
    const recordedKeys = new Set(recordedHere.map((r) => r.file_key));
    // Documents attached here by mistake: taken off, and kept off for good.
    const detached = new Set<string>();
    if (latest) {
      for (const d of e.detach ?? []) {
        const key = fileKeyOf(e.import_key, d.sha256);
        detached.add(key);
        const recorded = recordedKeys.has(key);
        if (!recorded && facts.removed.has(key)) continue;
        plan.detach.push({ import_key: e.import_key, id: kept?.id ?? null, file_key: key, name: d.name, evidence: d.evidence, recorded });
      }
    }
    const listed = new Map<string, string>();
    // The documents of this application kept once this group is done.
    const keptAfter = new Set<string>();
    for (const f of e.files) {
      const key = fileKeyOf(e.import_key, f.sha256);
      listed.set(key, f.kind);
      if (facts.removed.has(key)) { plan.skippedRemoved += 1; continue; }
      if (recordedKeys.has(key)) { plan.already += 1; keptAfter.add(key); continue; }
      const path = facts.pathOf.get(key);
      if (path && facts.objects.get(path) === f.bytes) {
        plan.record.push({ import_key: e.import_key, file: f, file_key: key, storage_path: path });
        keptAfter.add(key);
      } else plan.missing.push({ import_key: e.import_key, round_label: e.round_label, file: f, file_key: key });
    }
    for (const r of recordedHere) {
      if (listed.has(r.file_key) || detached.has(r.file_key)) continue;
      // An earlier copy goes only once the package's own copy of it is kept,
      // and only by the newest edition: an older one never removes.
      const replaced = latest && [...listed].some(([key, kind]) => kind === r.kind && keptAfter.has(key));
      if (replaced) plan.replace.push(r); else plan.waiting += 1;
    }
  }
  return plan;
}

/** One application of the package as the plan reads it: its key, its round, its documents and the part of each. */
export interface PackageEntryKeys {
  key: string;
  round: string;
  files: Array<{ sha256: string; part: number | null; kind: string }>;
  /** Step 126: what the applicant attached, when the package says. */
  attached?: ArchiveAttached | null;
  /** Step 126b: the facts the package completes, with the value it knew before and the new one. */
  complete?: Array<{ field: ArchiveCompletable; was: string | null; value: string | null }>;
  /** Step 126b: the documents it takes off this application, by checksum. */
  detach?: string[];
}

/** Where the package stands, part by part and round by round. */
export interface PackageSummary {
  rounds: Array<{ key: string; label: string; total: number; add: number; files: number; files_new: number; keep_until: string | null }>;
  /** Part by part; replaces: the earlier copies whose replacement this part brings. */
  parts: Array<{ part: number; total: number; kept: number; to_add: number; removed: number; replaces: number }>;
  entries: number;
  entries_new: number;
  files: number;
  files_new: number;
  /** Applications of the package deleted on request: left out for good. */
  deleted: number;
  /** Earlier copies whose replacement is already kept: removed by the next import of any part. */
  replace: number;
  /** Earlier copies the package has no copy of: left as they are. */
  unlisted: number;
  /** Applications already kept whose record of what was attached the import writes (Step 126). */
  attached_new: number;
  /** Facts of applications already kept that the import completes (Step 126b). */
  completed_new: number;
  /** Facts left alone because they were changed since the package was prepared (Step 126b). */
  complete_skipped: number;
  /** Documents the import takes off the application they were attached to by mistake (Step 126b). */
  detach_new: number;
  /** An edition older than the newest: it adds what is missing and changes nothing (Step 126b). */
  older_edition: boolean;
}

/**
 * The plan's figures, from the keys alone: what is kept, what an import
 * would add, part by part, and which earlier copies it would remove (each
 * only once the package's own copy of it is kept), as planImportChunk does.
 */
export function summarisePackage(entries: readonly PackageEntryKeys[], facts: {
  /** The applications kept, by import key, with the documents recorded for each. */
  kept: ReadonlyMap<string, ReadonlyArray<{ key: string; kind: string }>>;
  /** What each application kept records as attached (Step 126); absent before the Step 126 migration. */
  attachedOf?: ReadonlyMap<string, ArchiveAttached | null>;
  /** The facts each application kept holds (Step 126b), by import key. */
  valuesOf?: ReadonlyMap<string, ArchiveValues>;
  /** Is the package the newest edition (Step 126b)? Absent means the newest. */
  latest?: boolean;
  deleted: ReadonlySet<string>;
  removed: ReadonlySet<string>;
}): PackageSummary {
  const latest = facts.latest !== false;
  const rounds = new Map<string, PackageSummary['rounds'][number]>();
  const parts = new Map<number, PackageSummary['parts'][number]>();
  let entriesNew = 0, files = 0, filesNew = 0, deleted = 0, replace = 0, unlisted = 0, attachedNew = 0;
  let completedNew = 0, completeSkipped = 0, detachNew = 0;
  for (const e of entries) {
    const label = roundLabelOf(e.round);
    if (!label) continue;
    const r = rounds.get(e.round) ?? { key: e.round, label, total: 0, add: 0, files: 0, files_new: 0, keep_until: keepUntil(e.round) };
    rounds.set(e.round, r);
    r.total += 1;
    if (facts.deleted.has(e.key)) { deleted += 1; continue; }
    const recordedFiles = facts.kept.get(e.key) ?? [];
    const recorded = new Set(recordedFiles.map((x) => x.key));
    if (!facts.kept.has(e.key)) { r.add += 1; entriesNew += 1; }
    else if (latest) {
      if (e.attached && !sameAttached(e.attached, facts.attachedOf?.get(e.key) ?? null)) attachedNew += 1;
      const values = facts.valuesOf?.get(e.key);
      if (values) {
        for (const c of e.complete ?? []) {
          const stored = values[c.field] ?? null;
          if (sameFact(c.field, stored, c.value)) continue;
          if (sameFact(c.field, stored, c.was)) completedNew += 1; else completeSkipped += 1;
        }
      }
    }
    const detached = new Set(latest ? (e.detach ?? []).map((sha) => fileKeyOf(e.key, sha)) : []);
    for (const key of detached) if (recorded.has(key)) detachNew += 1;
    const listed = new Map<string, { kind: string; part: number }>();
    for (const f of e.files) {
      const key = fileKeyOf(e.key, f.sha256);
      // A package without part numbers is one part.
      const n = f.part ?? 1;
      listed.set(key, { kind: f.kind, part: n });
      const p = parts.get(n) ?? { part: n, total: 0, kept: 0, to_add: 0, removed: 0, replaces: 0 };
      parts.set(n, p);
      p.total += 1;
      files += 1;
      r.files += 1;
      if (facts.removed.has(key)) p.removed += 1;
      else if (recorded.has(key)) p.kept += 1;
      else { p.to_add += 1; filesNew += 1; r.files_new += 1; }
    }
    for (const x of recordedFiles) {
      if (listed.has(x.key) || detached.has(x.key)) continue;
      const same = [...listed].filter(([key, f]) => f.kind === x.kind && !facts.removed.has(key));
      if (!latest) unlisted += 1;
      else if (same.some(([key]) => recorded.has(key))) replace += 1;
      else if (same.length) parts.get(same[0][1].part)!.replaces += 1;
      else unlisted += 1;
    }
  }
  return {
    rounds: [...rounds.values()].sort((a, b) => roundOrdinal(a.key) - roundOrdinal(b.key)),
    parts: [...parts.values()].sort((a, b) => a.part - b.part),
    entries: entries.length,
    entries_new: entriesNew,
    files,
    files_new: filesNew,
    deleted,
    replace,
    unlisted,
    attached_new: attachedNew,
    completed_new: completedNew,
    complete_skipped: completeSkipped,
    detach_new: detachNew,
    older_edition: !latest,
  };
}
