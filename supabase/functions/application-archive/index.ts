/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { audited } from '../_shared/activity.ts';
import { readJsonObject, UNREADABLE_BODY, type LooseBody } from '../_shared/request-body.ts';
import { stepUpNeeded, stepUpResponse } from '../_shared/step-up.ts';
import { RECRUITING_DIVISIONS, intakeOf } from '../_shared/recruiting.ts';
import { raisedRows, rowsOnPage } from '../_shared/recruiting-access.ts';
import { roundOf } from '../_shared/application-rounds.ts';
import {
  ARCHIVE_BUCKET, ARCHIVE_IMPORT_CHUNK, ARCHIVE_TYPES, ARCHIVE_UPLOAD_CHUNK, ARCHIVE_FILE_MAX,
  ARCHIVE_KEEPER_ROLES, ARCHIVE_OLD_EDITION, CODE_ROLES,
  ARCHIVE_CLEARABLE, ARCHIVE_COMPLETABLE,
  archiveKeys, archiveMatches, archiveValuesOf, chunked, editionAccepted, editionIsLatest, fileKeyOf, keepUntil, planImportChunk, readArchiveEntry, readAttached,
  roundLabelOf, roundOrdinal, summarisePackage, isPersonsArchive, personFile, type PersonFacts,
  type ArchiveAttached, type ArchiveCompletable, type ArchiveEntryIn, type ArchiveIdentity, type ArchiveValues, type RecordedFile,
} from '../_shared/application-archive.ts';

/** The stored facts the package may complete (Step 126b), as the import and the plan read them. */
const FACT_COLUMNS = 'email, bocconi_id, study_year, programme, referred_by, submitted_at, linkedin_url, details';

// =====================================================================
// application-archive: THE PAST ROUNDS (Steps 125 and 125b).
// ---------------------------------------------------------------------
// The rounds before the website's application form (Fall 2023 to Spring
// 2026), with their CVs, cover letters, written answers, outcomes and
// the reviewers' notes, kept so that the reviewers of a later application
// from the same person can see it (Privacy Policy, sections 7 and 15).
// Recruiting > Past Rounds.
//
// THE PAGE is the President's, the Vice President's and the association
// account's (ARCHIVE_KEEPER_ROLES, the access matrix):
//   list         every earlier application, with its documents counted
//                and the same person's other applications
//   person       (Step 126) the person file's applications: every one of a
//                person of the register, in the past rounds and on the
//                website, with its referral, its outcome and its documents
//                (by the code, the check's link, an address or the account
//                of their member record, never a name; an application
//                marked Not the same person left apart)
//   plan         what an import would add, before anything is written
//   upload-urls  one-time links to put documents in the private bucket
//                (prepares an upload; the import records it)
//   import       the applications of the package, and every document
//                found uploaded at its size, as planImportChunk decides
//                (Step 125c): each part of the package on its own, in any
//                order, as often as wanted, nothing added twice; a name the
//                package corrects (with its evidence); an earlier copy the
//                package no longer lists removed once the package's own
//                copy of it is kept (its row saved first in data_backup);
//                nothing deleted on request or removed by hand ever added
//                again; an older edition refused. Step 126b: the facts the
//                referral emails complete (application_archive_complete,
//                only where the stored value is still the one the package
//                knew), and the documents the package attached to the
//                wrong application taken off it (application_archive_detach:
//                its row saved, its key kept so it never comes back); only
//                the newest edition changes or removes anything, an older
//                one adds what is missing
//   reconcile    the check against the register: who joined, in which
//                division, under which name (application_archive_reconcile,
//                migration 20270205090000), every change kept beside it
//   unlink       "Not the same person": the check's changes put back, and
//                the application kept apart from that person for good
//   tidy         after an import, the documents left in the bucket that no
//                application records (uploaded more than an hour before)
//   delete       one earlier application and its documents (a request
//                for deletion, or the end of its four years), its key
//                kept first so that no import adds it again
//   remove-file  one document attached by mistake, its key kept first
//
// A CANDIDATE'S EARLIER APPLICATIONS are read by every reviewer of
// Candidates Screening, exactly as admin-applications admits them (the
// lists below mirror it, and a test keeps them equal), from the
// candidate's window: `get` and `file-url` open an earlier application
// for them only when it is the same person's as an application of the
// website's rounds (the email address or the Bocconi ID, never a name).
//
// The internal codes (one per person, as people.code) are shown only to
// the roles that read them in People > Time Machine (CODE_ROLES).
// =====================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

// The reviewers, as admin-applications reads them (kept equal by a test).
const FULL_ACCESS = ['admin', 'president', 'vice_president', 'head_of_asset_management'];
const REVIEW_ROLES = ['head_of_division', 'team_leader', 'portfolio_manager', 'head_of_media', 'head_of_operations'];
const JOINT_INTAKE_HEADS = ['head_of_media', 'head_of_operations'];
const KEEP_DENIED = 'Past Rounds is reserved for the President, the Vice President and the association account.';
const NOT_LINKED = 'This earlier application is not one of a candidate you can read.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMPORT_KEY = /^\d{4}-(?:spring|fall):(?:form|referral):[a-z0-9-]{4,40}$/;
const SHA256 = /^[0-9a-f]{64}$/;

/** Every row a query returns, a thousand at a time (the data API stops at 1,000). */
async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Rows looked up by key, in groups short enough for the address (ARCHIVE_LOOKUP_CHUNK). */
async function inChunks<T>(keys: readonly string[], read: (part: string[]) => PromiseLike<{ data: T[] | null; error: any }>): Promise<T[]> {
  const out: T[] = [];
  for (const part of chunked([...new Set(keys)])) {
    const { data, error } = await read(part);
    if (error) throw error;
    out.push(...(data ?? []));
  }
  return out;
}

/**
 * Did a read fail only because the Step 126 column is not there yet
 * (42703 from the database, PGRST204 from the data API)? Then the import
 * runs as before, without the record of what was attached.
 */
function noAttachedColumn(e: any): boolean {
  return ['42703', 'PGRST204'].includes(String(e?.code ?? '')) && /attached/.test(String(e?.message ?? ''));
}

/** Keys taken out for good (Step 125c), or none before the Step 125c migration. */
async function tombstones(supabase: any, table: 'application_archive_deleted' | 'application_archive_removed_files', column: 'import_key' | 'file_key', keys?: readonly string[]): Promise<Set<string>> {
  try {
    const rows = keys
      ? await inChunks<any>(keys, (part) => supabase.from(table).select(column).in(column, part))
      : await readAll<any>((from, to) => supabase.from(table).select(column).order(column).range(from, to));
    return new Set(rows.map((r: any) => String(r[column])));
  } catch (e: any) {
    // A table not there yet (42P01 from the database, PGRST205 from the data API): nothing taken out yet.
    if (['42P01', 'PGRST205'].includes(String(e?.code ?? ''))) return new Set();
    throw e;
  }
}

/** The earlier applications a reviewer may open: those of a candidate of the website's rounds. */
async function linkedArchiveIds(supabase: any): Promise<Set<string>> {
  const archive = await readAll<ArchiveIdentity>((from, to) => supabase.from('application_archive')
    .select('id, email, bocconi_id, round_key, round_label, source, preferences, stage, outcome, outcome_source, accepted_in')
    .order('id').range(from, to));
  const apps = await readAll<any>((from, to) => supabase.from('applications')
    .select('id, email, bocconi_id').order('id').range(from, to));
  const out = new Set<string>();
  for (const list of archiveMatches(apps, archive).values()) for (const m of list) out.add(m.id);
  return out;
}

/** Where a document is kept: its round, then a name made from the application and the content. */
async function storagePath(roundKey: string, fileKey: string, ext: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fileKey)));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
  return `${roundKey}/${hex}.${ext}`;
}

/** Today, in Rome. */
const romeToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());

/** A round's order: Spring before Fall of the same year. */
const roundSort = roundOrdinal;

interface Other { kind: 'archive' | 'application'; id: string; round: string; sort: number; outcome?: string | null; outcome_source?: string | null; status?: string | null; accepted_in?: string | null }

/**
 * The same person's other applications, for each archived one: the other
 * earlier rounds and the website's rounds, linked through the email
 * address or the Bocconi ID (any of them, so a changed address is still
 * recognised by the other), never through a name.
 */
function linkOthers(archive: any[], apps: any[]): Map<string, Other[]> {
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
  const info = new Map<string, Other>();
  for (const a of archive) {
    add(`a:${a.id}`, archiveKeys(a));
    info.set(`a:${a.id}`, { kind: 'archive', id: a.id, round: a.round_label, sort: roundSort(a.round_key), outcome: a.outcome, outcome_source: a.outcome_source, accepted_in: a.accepted_in });
  }
  for (const w of apps) {
    const keys = archiveKeys(w);
    if (!keys.length) continue;
    add(`w:${w.id}`, keys);
    const round = roundOf(w.created_at);
    info.set(`w:${w.id}`, { kind: 'application', id: w.id, round: round.label, sort: round.sort * 10, status: w.status });
  }
  const groups = new Map<string, string[]>();
  for (const node of info.keys()) {
    const g = find(node);
    (groups.get(g) ?? groups.set(g, []).get(g)!).push(node);
  }
  const out = new Map<string, Other[]>();
  for (const nodes of groups.values()) {
    if (nodes.length < 2) continue;
    for (const node of nodes) {
      if (!node.startsWith('a:')) continue;
      out.set(node.slice(2), nodes.filter((n) => n !== node).map((n) => info.get(n)!));
    }
  }
  return out;
}

const SORT_OTHERS = (x: Other[]) => x.sort((a, b) => (a.kind === b.kind ? b.sort - a.sort : a.kind === 'application' ? -1 : 1));

Deno.serve(audited('application-archive', async (req, audit) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.split(' ')[1]);
    if (authError || !user) return json({ error: 'Invalid token' }, 401);
    const { data: roleRows } = await supabase.from('user_roles').select('role, division').eq('user_id', user.id);
    const roles = (roleRows || []) as Array<{ role: string; division: string | null }>;
    const roleNames = roles.map((r) => r.role);
    audit.actor(user, roleNames);

    const isAdminEmail = user.email === 'as.minerva@unibocconi.it';
    // Step 127: the readers of Candidates Screening as admin-applications
    // reads them, with the President's changes (a hidden role does not
    // count, a role raised onto the page does).
    const onScreening = rowsOnPage(roles, 'applications-screening');
    const canAll = isAdminEmail || onScreening.some((r) => FULL_ACCESS.includes(r.role));
    const reviews = onScreening.some((r) => REVIEW_ROLES.includes(r.role)
      && (JOINT_INTAKE_HEADS.includes(r.role) || RECRUITING_DIVISIONS.includes(intakeOf(r.division))))
      || raisedRows(onScreening, 'applications-screening', [...FULL_ACCESS, ...REVIEW_ROLES]).length > 0;
    const canKeep = isAdminEmail || roleNames.some((r) => (ARCHIVE_KEEPER_ROLES as readonly string[]).includes(r));
    if (!canAll && !reviews && !canKeep) return json({ error: 'Access denied' }, 403);
    const showCode = isAdminEmail || roleNames.some((r) => (CODE_ROLES as readonly string[]).includes(r));

    const parsed = await readJsonObject(req);
    if (!parsed) return json({ error: UNREADABLE_BODY }, 400);
    const body = parsed as LooseBody;
    const action = typeof body.action === 'string' ? body.action : '';
    audit.request(action, body);

    // The page itself, and everything it writes, is the keepers'.
    if (['list', 'person', 'plan', 'upload-urls', 'import', 'reconcile', 'unlink', 'tidy', 'delete', 'remove-file'].includes(action) && !canKeep) {
      return json({ error: KEEP_DENIED }, 403);
    }

    // ── list ───────────────────────────────────────────────────────────
    if (action === 'list') {
      const base = 'id, round_key, round_label, source, referred_by, submitted_at, full_name, email, bocconi_id, linkedin_url, study_year, programme, preferences, operations_interest, stage, outcome, outcome_source, accepted_in, notes, keep_until';
      let archive: any[];
      try {
        archive = await readAll<any>((from, to) => supabase.from('application_archive')
          .select(`${base}, applicant_code, register_check, register_semester`).order('id').range(from, to));
      } catch (e: any) {
        // Before the Step 125b migration: the page as it was, without codes.
        if (String(e?.code ?? '') !== '42703') throw e;
        archive = await readAll<any>((from, to) => supabase.from('application_archive').select(base).order('id').range(from, to));
      }
      // Newest round first, then by name: by the round's date, never its key's spelling.
      archive.sort((a, b) => roundSort(b.round_key) - roundSort(a.round_key) || String(a.full_name).localeCompare(String(b.full_name)));
      const files = await readAll<any>((from, to) => supabase.from('application_archive_files')
        .select('archive_id, kind').order('id').range(from, to));
      const apps = await readAll<any>((from, to) => supabase.from('applications')
        .select('id, email, bocconi_id, created_at, status').order('created_at').range(from, to));
      let corrected = new Map<string, number>();
      try {
        const rows = await readAll<any>((from, to) => supabase.from('application_archive_corrections')
          .select('archive_id').is('undone_at', null).order('id').range(from, to));
        corrected = rows.reduce((m: Map<string, number>, r: any) => m.set(r.archive_id, (m.get(r.archive_id) ?? 0) + 1), new Map());
      } catch (_e) { /* before the Step 125b migration */ }
      const counts = new Map<string, Record<string, number>>();
      for (const f of files) {
        const c = counts.get(f.archive_id) ?? { cv: 0, cover_letter: 0, answer: 0, email: 0 };
        c[f.kind] = (c[f.kind] ?? 0) + 1;
        counts.set(f.archive_id, c);
      }
      const others = linkOthers(archive, apps);
      return json({
        can_keep: canKeep,
        show_code: showCode,
        today: romeToday(),
        entries: archive.map((a) => {
          const notes = Array.isArray(a.notes) ? a.notes : [];
          const { notes: _n, ...rest } = a;
          return {
            ...rest,
            applicant_code: showCode ? a.applicant_code ?? null : null,
            has_email: !!a.email,
            note_count: notes.length,
            translated: notes.some((n: any) => n?.language === 'it'),
            files: counts.get(a.id) ?? { cv: 0, cover_letter: 0, answer: 0, email: 0 },
            corrections: corrected.get(a.id) ?? 0,
            others: SORT_OTHERS(others.get(a.id) ?? []),
          };
        }),
      });
    }

    // ── get ────────────────────────────────────────────────────────────
    if (action === 'get') {
      const id = String(body.id ?? '');
      if (!UUID.test(id)) return json({ error: 'Unknown application.' }, 400);
      const { data: entry, error } = await supabase.from('application_archive').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      if (!entry) return json({ error: 'This earlier application is no longer kept.' }, 404);
      // A reviewer opens it from a candidate's window: it must be that candidate's.
      if (!canKeep && !(await linkedArchiveIds(supabase)).has(id)) return json({ error: NOT_LINKED }, 403);
      const { data: files, error: fErr } = await supabase.from('application_archive_files')
        .select('id, kind, file_name, size_bytes, content_type, added_at').eq('archive_id', id).order('kind').order('added_at');
      if (fErr) throw fErr;
      let corrections: any[] = [];
      try {
        const { data: rows, error: cErr } = await supabase.from('application_archive_corrections')
          .select('id, field, old_value, new_value, evidence, source, corrected_at, undone_at').eq('archive_id', id).order('corrected_at');
        if (cErr) throw cErr;
        corrections = rows ?? [];
      } catch (_e) { /* before the Step 125b migration */ }
      // The same person's other applications: the archive and the website's rounds.
      const keys = archiveKeys(entry);
      let others: Other[] = [];
      if (keys.length) {
        const archive = await readAll<any>((from, to) => supabase.from('application_archive')
          .select('id, round_key, round_label, email, bocconi_id, outcome, outcome_source, accepted_in').order('id').range(from, to));
        const apps = await readAll<any>((from, to) => supabase.from('applications')
          .select('id, email, bocconi_id, created_at, status').order('created_at').range(from, to));
        others = SORT_OTHERS(linkOthers(archive, apps).get(id) ?? []);
      }
      audit.subject(entry.full_name, entry.id);
      const { register_unlinked: _u, imported_by: _i, ...shown } = entry;
      return json({
        entry: { ...shown, applicant_code: showCode ? entry.applicant_code ?? null : null },
        files: files ?? [], others, corrections, can_keep: canKeep, show_code: showCode, today: romeToday(),
      });
    }

    // ── person ─────────────────────────────────────────────────────────
    // The person file (Step 126): every application of one person of the
    // register, in the past rounds and on the website, with its referral,
    // its outcome and its documents, for the keepers only (the President,
    // the Vice President and the association account). The same person by
    // the code, the archive's link to the person, an address or the account
    // of their member record: never by a name.
    if (action === 'person') {
      const personId = String(body.person_id ?? '');
      if (!UUID.test(personId)) return json({ error: 'Unknown person.' }, 400);
      const { data: person, error: pErr } = await supabase.from('people').select('id, code').eq('id', personId).maybeSingle();
      if (pErr) throw pErr;
      if (!person) return json({ error: 'This person has no record.' }, 404);
      const { data: recs, error: rErr } = await supabase.from('person_records').select('record_type, record_id').eq('person_id', personId);
      if (rErr) throw rErr;
      const memberIds = (recs ?? []).filter((r: any) => r.record_type === 'member').map((r: any) => String(r.record_id));
      const emails = new Set<string>();
      const accounts = new Set<string>();
      if (memberIds.length) {
        const { data: ms, error: mErr } = await supabase.from('members').select('id, user_id').in('id', memberIds);
        if (mErr) throw mErr;
        for (const m of ms ?? []) if (m.user_id) accounts.add(String(m.user_id));
        // Every address the member has used (Step 115), an address two
        // members share counting for neither, as in the check against the
        // register.
        const { data: addr, error: aErr } = await supabase.rpc('member_email_addresses', { p_member_ids: memberIds });
        if (aErr) throw aErr;
        for (const a of addr ?? []) if (a?.email) emails.add(String(a.email).trim().toLowerCase());
      }
      const code = person.code ? String(person.code) : null;
      // The past rounds; an application a keeper marked Not the same person
      // stays apart from this person whatever it shares with them.
      const personCols = 'id, round_key, round_label, source, referred_by, preferences, stage, outcome, outcome_source, accepted_in, email, person_id, applicant_code, register_unlinked';
      let archiveRows: any[];
      try {
        archiveRows = await readAll<any>((from, to) => supabase.from('application_archive')
          .select(`${personCols}, attached`).order('id').range(from, to));
      } catch (e: any) {
        // Before the Step 126 migration: the applications without the record of what was attached.
        if (!noAttachedColumn(e)) throw e;
        archiveRows = await readAll<any>((from, to) => supabase.from('application_archive').select(personCols).order('id').range(from, to));
      }
      // The documents of the applications that are theirs, and the website's
      // applications that carry their code.
      const facts: PersonFacts = { personId, code, emails, accounts, codeApps: new Set<string>() };
      const mine = archiveRows.filter((a) => isPersonsArchive(a, facts));
      const files = await inChunks<any>(mine.map((a) => a.id), (part) => supabase.from('application_archive_files')
        .select('id, archive_id, kind, file_name, content_type').in('archive_id', part));
      if (code) {
        const { data: coded, error: cErr } = await supabase.from('applicant_codes').select('application_id').eq('code', code);
        if (cErr && !['42P01', 'PGRST205'].includes(String(cErr.code ?? ''))) throw cErr;
        facts.codeApps = new Set((coded ?? []).map((c: any) => String(c.application_id)));
      }
      const website = (await readAll<any>((from, to) => supabase.from('applications')
        .select('id, created_at, email, user_id, status, first_choice, second_choice, offer_division, cv_path, answer_path').order('created_at').range(from, to)))
        .map((a) => { const r = roundOf(a.created_at); return { ...a, round_key: r.key, round: r.label }; });
      return json(personFile(mine, files, website, facts));
    }

    // ── file-url ───────────────────────────────────────────────────────
    if (action === 'file-url') {
      const fileId = String(body.file_id ?? '');
      if (!UUID.test(fileId)) return json({ error: 'Unknown document.' }, 400);
      const { data: file, error } = await supabase.from('application_archive_files')
        .select('id, kind, file_name, storage_path, archive_id').eq('id', fileId).maybeSingle();
      if (error) throw error;
      if (!file) return json({ error: 'This document is no longer kept.' }, 404);
      if (!canKeep && !(await linkedArchiveIds(supabase)).has(file.archive_id)) return json({ error: NOT_LINKED }, 403);
      const { data: entry } = await supabase.from('application_archive').select('id, full_name, round_label').eq('id', file.archive_id).maybeSingle();
      const download = body.mode === 'download';
      const { data: signed, error: signErr } = await supabase.storage.from(ARCHIVE_BUCKET)
        .createSignedUrl(file.storage_path, 5 * 60, download ? { download: file.file_name } : undefined);
      if (signErr || !signed) throw signErr ?? new Error('No link');
      audit.subject(entry?.full_name ?? null, entry?.id ?? null);
      audit.note({ document: file.kind, mode: download ? 'download' : 'view', round: entry?.round_label ?? null });
      return json({ url: signed.signedUrl, name: file.file_name });
    }

    // ── plan ───────────────────────────────────────────────────────────
    // What an import would do, read from the keys alone (nothing is
    // written): the applications to add, and part by part the documents
    // kept and to add, the earlier copies to remove, what was taken out
    // for good (summarisePackage).
    if (action === 'plan') {
      if (!editionAccepted(body.edition)) return json({ error: ARCHIVE_OLD_EDITION, old_edition: true }, 409);
      const list = Array.isArray(body.entries) ? body.entries.slice(0, 5000) : [];
      if (!list.length) return json({ error: 'The package lists no applications.' }, 400);
      const entries = list.map((e: any) => ({
        key: String(e?.import_key ?? ''),
        round: String(e?.round ?? ''),
        email: typeof e?.email === 'string' ? e.email.trim().toLowerCase() : null,
        bocconi_id: typeof e?.bocconi_id === 'string' ? e.bocconi_id : null,
        outcome: e?.outcome ?? null,
        full_name: typeof e?.full_name === 'string' ? e.full_name.replace(/\s+/g, ' ').trim() : '',
        name_was: typeof e?.name_was === 'string' ? e.name_was.replace(/\s+/g, ' ').trim() : '',
        files: Array.isArray(e?.files)
          ? e.files.filter((f: any) => SHA256.test(String(f?.sha256 ?? ''))).map((f: any) => {
            const part = Number(f?.part);
            return { sha256: String(f.sha256), part: Number.isInteger(part) && part >= 1 && part <= 50 ? part : null, kind: String(f?.kind ?? '') };
          })
          : [],
        attached: readAttached(e?.attached),
        // Step 126b: the facts it completes and the documents it takes off.
        complete: Array.isArray(e?.complete)
          ? e.complete.filter((c: any) => (ARCHIVE_COMPLETABLE as readonly string[]).includes(String(c?.field ?? ''))
              && ((typeof c?.value === 'string' && c.value.trim()) || (c?.clear === true && (ARCHIVE_CLEARABLE as readonly string[]).includes(String(c.field)) && typeof c?.was === 'string')))
            .slice(0, ARCHIVE_COMPLETABLE.length)
            .map((c: any) => ({
              field: String(c.field) as ArchiveCompletable, was: typeof c.was === 'string' ? c.was.slice(0, 300) : null,
              value: typeof c.value === 'string' && c.value.trim() ? String(c.value).slice(0, 300) : null,
            }))
          : [],
        detach: Array.isArray(e?.detach) ? e.detach.map((d: any) => String(d ?? '').toLowerCase()).filter((d: string) => SHA256.test(d)).slice(0, 12) : [],
      })).filter((e: any) => IMPORT_KEY.test(e.key) && roundLabelOf(e.round));
      let keptRows: any[];
      try {
        keptRows = await readAll<any>((from, to) => supabase.from('application_archive')
          .select(`id, import_key, full_name, attached, ${FACT_COLUMNS}`).order('import_key').range(from, to));
      } catch (e) {
        if (!noAttachedColumn(e)) throw e;
        keptRows = await readAll<any>((from, to) => supabase.from('application_archive')
          .select(`id, import_key, full_name, ${FACT_COLUMNS}`).order('import_key').range(from, to));
      }
      const attachedOf = new Map<string, ArchiveAttached | null>(keptRows.map((r) => [r.import_key, readAttached(r.attached)]));
      const valuesOf = new Map<string, ArchiveValues>(keptRows.map((r) => [r.import_key, archiveValuesOf(r)]));
      const nameOf = new Map<string, string>(keptRows.map((r) => [r.import_key, r.full_name]));
      const keyOfId = new Map<string, string>(keptRows.map((r) => [r.id, r.import_key]));
      const kept = new Map<string, Array<{ key: string; kind: string }>>(keptRows.map((r) => [r.import_key, []]));
      for (const f of await readAll<any>((from, to) => supabase.from('application_archive_files')
        .select('archive_id, file_key, kind').order('file_key').range(from, to))) {
        const k = keyOfId.get(f.archive_id);
        if (k) kept.get(k)!.push({ key: f.file_key, kind: f.kind });
      }
      const deleted = await tombstones(supabase, 'application_archive_deleted', 'import_key');
      const removed = await tombstones(supabase, 'application_archive_removed_files', 'file_key');
      const summary = summarisePackage(entries, { kept, deleted, removed, attachedOf, valuesOf, latest: editionIsLatest(body.edition) });
      // Names the package corrects in applications already kept (as the import will).
      const renamed = !editionIsLatest(body.edition) ? 0
        : entries.filter((e: any) => !deleted.has(e.key) && e.name_was && e.full_name && e.name_was !== e.full_name && nameOf.get(e.key) === e.name_was).length;
      const apps = await readAll<any>((from, to) => supabase.from('applications')
        .select('id, email, bocconi_id').order('id').range(from, to));
      const live = new Set(apps.flatMap((a) => archiveKeys(a)));
      // Spring 2026 and any round whose sheet has no outcome: its semester's member register.
      const labels = [...new Set(entries.filter((e: any) => !e.outcome).map((e: any) => roundLabelOf(e.round)!))];
      const register = new Set<string>();
      if (labels.length) {
        const rows = await readAll<any>((from, to) => supabase.from('semester_members')
          .select('semester_label, email').in('semester_label', labels).order('id').range(from, to));
        for (const r of rows) if (r.email) register.add(`${r.semester_label}|${String(r.email).trim().toLowerCase()}`);
      }
      let joined = 0, again = 0;
      for (const e of entries) {
        if (!e.outcome && e.email && !kept.has(e.key) && register.has(`${roundLabelOf(e.round)}|${e.email}`)) joined += 1;
        if (archiveKeys(e).some((k) => live.has(k))) again += 1;
      }
      return json({
        ...summary,
        joined_from_register: joined,
        applied_again_on_the_website: again,
        names_corrected: renamed,
        refused: list.length - entries.length,
      });
    }

    // ── upload-urls ────────────────────────────────────────────────────
    if (action === 'upload-urls') {
      if (!editionAccepted(body.edition)) return json({ error: ARCHIVE_OLD_EDITION, old_edition: true }, 409);
      const asked = Array.isArray(body.files) ? body.files.slice(0, ARCHIVE_UPLOAD_CHUNK) : [];
      const wanted: Array<{ import_key: string; sha256: string; ext: string; key: string; round: string }> = [];
      for (const f of asked) {
        const importKey = String(f?.import_key ?? '');
        const sha = String(f?.sha256 ?? '').toLowerCase();
        const ext = String(f?.ext ?? '').toLowerCase();
        const bytes = Number(f?.bytes);
        if (!IMPORT_KEY.test(importKey) || !SHA256.test(sha) || !ARCHIVE_TYPES[ext]) continue;
        if (!Number.isInteger(bytes) || bytes <= 0 || bytes > ARCHIVE_FILE_MAX) continue;
        wanted.push({ import_key: importKey, sha256: sha, ext, key: fileKeyOf(importKey, sha), round: importKey.split(':')[0] });
      }
      const have = await inChunks<any>(wanted.map((w) => w.key), (part) => supabase.from('application_archive_files').select('file_key').in('file_key', part));
      const stored = new Set(have.map((r: any) => r.file_key));
      // Never a link for what was taken out for good (Step 125c).
      const gone = await tombstones(supabase, 'application_archive_deleted', 'import_key', wanted.map((w) => w.import_key));
      const dropped = await tombstones(supabase, 'application_archive_removed_files', 'file_key', wanted.map((w) => w.key));
      const uploads = [];
      for (const w of wanted) {
        if (stored.has(w.key) || gone.has(w.import_key) || dropped.has(w.key)) continue;
        const path = await storagePath(w.round, w.key, w.ext);
        const { data, error: upErr } = await supabase.storage.from(ARCHIVE_BUCKET).createSignedUploadUrl(path, { upsert: true });
        if (upErr || !data) throw upErr ?? new Error('No upload link');
        uploads.push({ import_key: w.import_key, sha256: w.sha256, path, token: data.token, content_type: ARCHIVE_TYPES[w.ext] });
      }
      return json({ bucket: ARCHIVE_BUCKET, uploads, already: wanted.length - uploads.length });
    }

    // ── import ─────────────────────────────────────────────────────────
    // One group of the package, as planImportChunk decides (Step 125c).
    if (action === 'import') {
      if (!editionAccepted(body.edition)) return json({ error: ARCHIVE_OLD_EDITION, old_edition: true }, 409);
      const list = Array.isArray(body.entries) ? body.entries.slice(0, ARCHIVE_IMPORT_CHUNK) : [];
      const refused: string[] = [];
      const entries: ArchiveEntryIn[] = [];
      for (const raw of list) {
        const read = readArchiveEntry(raw);
        if ('error' in read) refused.push(read.error); else entries.push(read.entry);
      }
      const none = { added: 0, already: 0, renamed: 0, files_added: 0, files_already: 0, files_missing: 0, missing_keys: [], missing: [], replaced: 0, waiting: 0, refused_deleted: 0, skipped_removed: 0, completed: 0, detached: 0, refused };
      if (!entries.length) return json(none);

      // What is there: every lookup by key fifty at a time (Step 125b).
      let hasAttached = true;
      let existingRows: any[];
      try {
        existingRows = await inChunks<any>(entries.map((e) => e.import_key), (part) => supabase.from('application_archive')
          .select(`id, import_key, full_name, attached, ${FACT_COLUMNS}`).in('import_key', part));
      } catch (e) {
        if (!noAttachedColumn(e)) throw e;
        hasAttached = false;
        existingRows = await inChunks<any>(entries.map((e) => e.import_key), (part) => supabase.from('application_archive')
          .select(`id, import_key, full_name, ${FACT_COLUMNS}`).in('import_key', part));
      }
      const existing = new Map<string, { id: string; full_name: string; attached?: ArchiveAttached | null; values?: ArchiveValues }>(existingRows.map((r: any) => [r.import_key, {
        id: r.id, full_name: r.full_name, attached: readAttached(r.attached), values: archiveValuesOf(r),
      }]));
      const recordedRows = await inChunks<any>(existingRows.map((r: any) => r.id), (part) => supabase.from('application_archive_files')
        .select('*').in('archive_id', part));
      const recorded: RecordedFile[] = recordedRows.map((r: any) => ({ id: r.id, archive_id: r.archive_id, file_key: r.file_key, storage_path: r.storage_path, kind: r.kind }));
      const deleted = await tombstones(supabase, 'application_archive_deleted', 'import_key', entries.map((e) => e.import_key));
      const fileKeys = entries.flatMap((e) => e.files.map((f) => fileKeyOf(e.import_key, f.sha256)));
      const removed = await tombstones(supabase, 'application_archive_removed_files', 'file_key', fileKeys);
      const objects = new Map<string, number>();
      for (const round of new Set(entries.map((e) => e.round_key))) {
        for (let offset = 0; offset < 50000; offset += 1000) {
          const { data: page, error: lsErr } = await supabase.storage.from(ARCHIVE_BUCKET).list(round, { limit: 1000, offset });
          if (lsErr) throw lsErr;
          for (const o of page ?? []) objects.set(`${round}/${o.name}`, Number((o as any).metadata?.size ?? -1));
          if (!page || page.length < 1000) break;
        }
      }
      const pathOf = new Map<string, string>();
      for (const e of entries) for (const f of e.files) {
        const key = fileKeyOf(e.import_key, f.sha256);
        pathOf.set(key, await storagePath(e.round_key, key, f.ext));
      }
      // Step 126b: only the newest edition changes or removes anything.
      const latest = editionIsLatest(body.edition);
      const plan = planImportChunk(entries, { existing, recorded, deleted, removed, objects, pathOf, latest });
      const idOf = new Map<string, string>([...existing.entries()].map(([k, v]) => [k, v.id]));

      // 1. The applications to add.
      const labels = [...new Set(plan.insert.filter((e) => !e.outcome && e.email).map((e) => e.round_label))];
      const register = new Set<string>();
      if (labels.length) {
        const rows = await readAll<any>((from, to) => supabase.from('semester_members')
          .select('semester_label, email').in('semester_label', labels).order('id').range(from, to));
        for (const r of rows) if (r.email) register.add(`${r.semester_label}|${String(r.email).trim().toLowerCase()}`);
      }
      const fresh = plan.insert.map((e) => {
        const joined = !e.outcome && !!e.email && register.has(`${e.round_label}|${e.email}`);
        return {
          import_key: e.import_key, round_key: e.round_key, round_label: e.round_label, source: e.source,
          referred_by: e.referred_by, submitted_at: e.submitted_at, full_name: e.full_name, email: e.email,
          bocconi_id: e.bocconi_id, linkedin_url: e.linkedin_url, study_year: e.study_year, programme: e.programme,
          preferences: e.preferences, operations_interest: e.operations_interest, stage: e.stage,
          outcome: joined ? 'accepted' : e.outcome, outcome_source: joined ? 'register' : e.outcome ? 'sheet' : null,
          accepted_in: e.accepted_in, communication: e.communication, notes: e.notes, details: e.details,
          keep_until: keepUntil(e.round_key), imported_by: user.id,
          // Step 126: what the applicant attached, when the package says.
          ...(hasAttached && e.attached ? { attached: e.attached } : {}),
        };
      });
      let added = 0;
      if (fresh.length) {
        const { data: inserted, error: insErr } = await supabase.from('application_archive')
          .upsert(fresh, { onConflict: 'import_key', ignoreDuplicates: true }).select('id, import_key');
        if (insErr) throw insErr;
        for (const r of inserted ?? []) idOf.set(r.import_key, r.id);
        added = (inserted ?? []).length;
        // A name the package corrected arrives corrected; the correction is
        // kept beside it all the same, with its evidence (Step 125b).
        // So do the facts it completed (Step 126b), each with its evidence.
        const renamedNew = (inserted ?? []).flatMap((r: any) => {
          const e = plan.insert.find((x) => x.import_key === r.import_key);
          if (!e) return [];
          return [
            ...(e.rename ? [{ archive_id: r.id, field: 'full_name', old_value: e.rename.was, new_value: e.full_name, evidence: e.rename.evidence, source: 'package' }] : []),
            ...(latest ? e.complete.map((c) => ({ archive_id: r.id, field: c.field, old_value: c.was, new_value: c.value, evidence: c.evidence, source: 'package' })) : []),
          ];
        });
        if (renamedNew.length) {
          const { error: logErr } = await supabase.from('application_archive_corrections').insert(renamedNew);
          if (logErr) console.error('application-archive: the corrections were not recorded', logErr);
        }
        // Added at the same moment by another window: read, never added twice.
        const late = plan.insert.filter((e) => !idOf.has(e.import_key)).map((e) => e.import_key);
        for (const r of await inChunks<any>(late, (part) => supabase.from('application_archive').select('id, import_key').in('import_key', part))) {
          idOf.set(r.import_key, r.id);
        }
      }

      // 2. A name the package corrects, where the stored name is still the
      // old one (a name the register check wrote since is left alone).
      let renamed = 0;
      for (const r of plan.rename) {
        const { data: changed, error: rnErr } = await supabase.from('application_archive')
          .update({ full_name: r.name }).eq('id', r.id).eq('full_name', r.was).select('id');
        if (rnErr) throw rnErr;
        if (!changed?.length) continue;
        const { error: logErr } = await supabase.from('application_archive_corrections').insert({
          archive_id: r.id, field: 'full_name', old_value: r.was, new_value: r.name, evidence: r.evidence, source: 'package',
        });
        if (logErr) console.error('application-archive: the correction was not recorded', logErr);
        renamed += 1;
      }

      // 2b. What each applicant attached (Step 126): the applications already
      // kept whose record the package brings or changes, in one call.
      let attachedSet = 0;
      if (hasAttached && plan.attach.length) {
        const { data: n, error: atErr } = await supabase.rpc('application_archive_set_attached', {
          p_rows: plan.attach.map((a) => ({ id: a.id, attached: a.attached })),
        });
        if (atErr) {
          if (String(atErr.code ?? '') !== 'PGRST202') throw atErr;
        } else attachedSet = Number(n ?? 0);
      }

      // 2c. The facts the referral emails complete (Step 126b), in one call:
      // each only where the stored value is still the one the package knew,
      // checked again by the database, every change kept with its evidence.
      let completed = 0;
      if (plan.complete.length) {
        const { data: n, error: cpErr } = await supabase.rpc('application_archive_complete', {
          p_rows: plan.complete.map((c) => ({ id: c.id, field: c.field, was: c.was, value: c.value, evidence: c.evidence })),
        });
        if (cpErr) {
          if (String(cpErr.code ?? '') !== 'PGRST202') throw cpErr;
          console.error('application-archive: the Step 126b migration is not applied, the facts are not completed');
        } else completed = Number(n ?? 0);
      }

      // 2d. A document the package attached to the wrong application (Step
      // 126b): its row saved in data_backup, its key kept so that no import
      // attaches it there again, the change recorded beside the application,
      // then its row and its object removed. One not recorded keeps only its key.
      let detached = 0;
      if (plan.detach.length) {
        const { data: out, error: dtErr } = await supabase.rpc('application_archive_detach', {
          p_rows: plan.detach.map((d) => ({ archive_id: d.recorded ? d.id : null, file_key: d.file_key, evidence: d.evidence })),
          p_by: user.id,
        });
        if (dtErr) {
          if (String(dtErr.code ?? '') !== 'PGRST202') throw dtErr;
          console.error('application-archive: the Step 126b migration is not applied, no document is taken off');
        } else {
          const result = (out ?? {}) as { detached?: number; paths?: string[] };
          detached = Number(result.detached ?? 0);
          for (const part of chunked((result.paths ?? []).filter(Boolean), 100)) {
            const { error: objErr } = await supabase.storage.from(ARCHIVE_BUCKET).remove(part);
            if (objErr) console.error('application-archive: a document taken off stays in storage until the clean-up', objErr);
          }
        }
      }

      // 3. An earlier copy the package no longer lists (a Word file it now
      // gives as PDF), once the package's own copy of it is kept: its row
      // saved in data_backup, then removed with its object, so that each
      // document is kept once and never missing in between.
      let replaced = 0;
      if (plan.replace.length) {
        const rows = recordedRows.filter((r: any) => plan.replace.some((x) => x.id === r.id));
        const { error: bkErr } = await supabase.from('data_backup').upsert(rows.map((r: any) => ({
          source: 'application_archive_files', row_id: String(r.id), reason: 'Step 125c: an earlier copy the package replaced', row_data: r,
        })), { onConflict: 'source,row_id,reason', ignoreDuplicates: true });
        if (bkErr) throw bkErr;
        for (const part of chunked(plan.replace.map((r) => r.id))) {
          const { data: gone, error: rmErr } = await supabase.from('application_archive_files').delete().in('id', part).select('id');
          if (rmErr) throw rmErr;
          replaced += (gone ?? []).length;
        }
        for (const part of chunked(plan.replace.map((r) => r.storage_path), 100)) {
          const { error: objErr } = await supabase.storage.from(ARCHIVE_BUCKET).remove(part);
          if (objErr) console.error('application-archive: an earlier copy stays in storage until the clean-up', objErr);
        }
      }

      // 4. The documents found in the bucket at their size.
      const fileRows = plan.record.flatMap((r) => {
        const archiveId = idOf.get(r.import_key);
        return archiveId ? [{
          archive_id: archiveId, kind: r.file.kind, file_key: r.file_key, storage_path: r.storage_path, file_name: r.file.name,
          size_bytes: r.file.bytes, content_type: ARCHIVE_TYPES[r.file.ext], sha256: r.file.sha256, added_by: user.id,
        }] : [];
      });
      let filesAdded = 0;
      if (fileRows.length) {
        const { data: put, error: fErr } = await supabase.from('application_archive_files')
          .upsert(fileRows, { onConflict: 'file_key', ignoreDuplicates: true }).select('id');
        if (fErr) throw fErr;
        filesAdded = (put ?? []).length;
      }
      // One code per applicant (Step 125b): the new applications take theirs.
      try {
        const { error: codeErr } = await supabase.rpc('applicant_codes_assign');
        if (codeErr) throw codeErr;
      } catch (e) { console.error('application-archive: codes not assigned', e); }
      const roundsTouched = [...new Set(entries.map((e) => e.round_label))];
      audit.subject(`${added} ${added === 1 ? 'application' : 'applications'} and ${filesAdded} ${filesAdded === 1 ? 'document' : 'documents'} (${roundsTouched.join(', ')})`, null);
      audit.note({ added, files: filesAdded, renamed, replaced, attached: attachedSet, completed, detached, rounds: roundsTouched, not_found: plan.missing.length });
      // An earlier copy whose replacement has not arrived yet stays until it has.
      return json({
        added, already: plan.kept, renamed, files_added: filesAdded, files_already: plan.already + (fileRows.length - filesAdded),
        files_missing: plan.missing.length, missing_keys: plan.missing.map((m) => m.file_key),
        missing: plan.missing.slice(0, 50).map((m) => `${m.round_label}: ${m.file.name}`),
        replaced, waiting: plan.waiting, attached: attachedSet, refused_deleted: plan.refusedDeleted.length, skipped_removed: plan.skippedRemoved,
        completed, complete_skipped: plan.completeSkipped, detached, refused,
      });
    }

    // ── reconcile ──────────────────────────────────────────────────────
    // The check against the register (migration 20270205090000): who
    // joined in their round, in which division and under which name, every
    // value changed kept beside it; and one code per applicant.
    if (action === 'reconcile') {
      const { data, error } = await supabase.rpc('application_archive_reconcile');
      if (error) throw error;
      const r = (data ?? {}) as Record<string, any>;
      audit.subject(`${Number(r.matched ?? 0)} found on the register`, null);
      audit.note({ joined: r.joined ?? 0, outcomes: r.outcomes ?? 0, divisions: r.divisions ?? 0, names: r.names ?? 0, not_found: r.not_found ?? 0 });
      return json(r);
    }

    // ── unlink ─────────────────────────────────────────────────────────
    // "Not the same person": the check's changes put back, for good.
    if (action === 'unlink') {
      const id = String(body.id ?? '');
      if (!UUID.test(id)) return json({ error: 'Unknown application.' }, 400);
      const { data: entry, error } = await supabase.from('application_archive').select('id, full_name, round_label').eq('id', id).maybeSingle();
      if (error) throw error;
      if (!entry) return json({ error: 'This earlier application is no longer kept.' }, 404);
      const { data, error: unErr } = await supabase.rpc('application_archive_unlink', { p_id: id, p_by: user.id });
      if (unErr) throw unErr;
      audit.subject(entry.full_name, entry.id);
      audit.note({ round: entry.round_label, restored: (data as any)?.restored ?? 0 });
      return json({ success: true, restored: (data as any)?.restored ?? 0 });
    }

    // ── tidy ───────────────────────────────────────────────────────────
    // After an import: a document uploaded more than an hour ago that no
    // application records (an earlier import stopped half-way, or a file
    // replaced in the package) is deleted, so nothing is kept that the
    // four-year rule cannot reach.
    if (action === 'tidy') {
      const referenced = new Set((await readAll<any>((from, to) => supabase.from('application_archive_files')
        .select('storage_path').order('id').range(from, to))).map((r) => r.storage_path));
      const { data: top, error: topErr } = await supabase.storage.from(ARCHIVE_BUCKET).list('', { limit: 1000 });
      if (topErr) throw topErr;
      const folders = (top ?? []).map((o: any) => String(o.name)).filter((n) => /^\d{4}-(?:spring|fall)$/.test(n));
      const cutoff = Date.now() - 60 * 60 * 1000;
      const remove: string[] = [];
      for (const folder of folders) {
        for (let offset = 0; offset < 50000; offset += 1000) {
          const { data: page, error: lsErr } = await supabase.storage.from(ARCHIVE_BUCKET).list(folder, { limit: 1000, offset });
          if (lsErr) throw lsErr;
          for (const o of page ?? []) {
            if (!(o as any).id) continue;
            const path = `${folder}/${o.name}`;
            const at = Date.parse(String((o as any).created_at ?? (o as any).updated_at ?? ''));
            if (!referenced.has(path) && Number.isFinite(at) && at < cutoff) remove.push(path);
          }
          if (!page || page.length < 1000) break;
        }
      }
      for (const part of chunked(remove, 100)) {
        const { error: rmErr } = await supabase.storage.from(ARCHIVE_BUCKET).remove(part);
        if (rmErr) throw rmErr;
      }
      if (!remove.length) audit.skip();
      audit.subject(`${remove.length} ${remove.length === 1 ? 'document' : 'documents'} no application records`, null);
      audit.note({ removed: remove.length });
      return json({ removed: remove.length });
    }

    // ── delete ─────────────────────────────────────────────────────────
    if (action === 'delete') {
      const id = String(body.id ?? '');
      if (!UUID.test(id)) return json({ error: 'Unknown application.' }, 400);
      // Step 127: an application of a past round is erased only on a
      // person's request (Privacy Policy, section 15: earlier deletion on
      // request), with the day the request was received, or once its four
      // years are over. Never as a tidy-up.
      const requestedOn = typeof body.requested_on === 'string' ? body.requested_on.trim() : '';
      const today = new Date().toISOString().slice(0, 10);
      if (requestedOn && (!/^\d{4}-\d{2}-\d{2}$/.test(requestedOn) || Number.isNaN(Date.parse(requestedOn)) || requestedOn > today || requestedOn < '2023-01-01')) {
        return json({ error: 'Give the day the request for deletion was received, today or earlier.' }, 400);
      }
      // Step 128: erasing an application asks for the six-digit code
      // (two-step confirmation, _shared/step-up.ts).
      if (await stepUpNeeded(supabase, user.id, req)) return stepUpResponse(corsHeaders);
      const { data: entry, error } = await supabase.from('application_archive').select('id, import_key, full_name, round_label, keep_until').eq('id', id).maybeSingle();
      if (error) throw error;
      if (!entry) return json({ error: 'This earlier application is no longer kept.' }, 404);
      const due = !!entry.keep_until && String(entry.keep_until) < today;
      if (!requestedOn && !due) {
        return json({ error: 'An earlier application is erased only on a request for deletion: give the day it was received.' }, 400);
      }
      // Its key first (Step 125c): no import of the package adds it again.
      const { error: tErr } = await supabase.from('application_archive_deleted')
        .upsert({ import_key: entry.import_key, deleted_by: user.id }, { onConflict: 'import_key', ignoreDuplicates: true });
      if (tErr) throw tErr;
      const { data: files } = await supabase.from('application_archive_files').select('storage_path').eq('archive_id', id);
      const paths = (files ?? []).map((f: any) => f.storage_path);
      if (paths.length) {
        const { error: rmErr } = await supabase.storage.from(ARCHIVE_BUCKET).remove(paths);
        if (rmErr) throw rmErr;
      }
      const { error: delErr } = await supabase.from('application_archive').delete().eq('id', id);
      if (delErr) throw delErr;
      audit.subject(entry.full_name, entry.id);
      audit.note({ round: entry.round_label, documents: paths.length, requested_on: requestedOn || null, due });
      return json({ success: true });
    }

    // ── remove-file ────────────────────────────────────────────────────
    if (action === 'remove-file') {
      const fileId = String(body.file_id ?? '');
      if (!UUID.test(fileId)) return json({ error: 'Unknown document.' }, 400);
      const { data: file, error } = await supabase.from('application_archive_files')
        .select('id, kind, storage_path, archive_id, file_key').eq('id', fileId).maybeSingle();
      if (error) throw error;
      if (!file) return json({ error: 'This document is no longer kept.' }, 404);
      const { data: entry } = await supabase.from('application_archive').select('id, full_name, round_label').eq('id', file.archive_id).maybeSingle();
      // Its key first (Step 125c): no import of the package attaches it again.
      const { error: tErr } = await supabase.from('application_archive_removed_files')
        .upsert({ file_key: file.file_key, removed_by: user.id }, { onConflict: 'file_key', ignoreDuplicates: true });
      if (tErr) throw tErr;
      const { error: rmErr } = await supabase.storage.from(ARCHIVE_BUCKET).remove([file.storage_path]);
      if (rmErr) throw rmErr;
      const { error: delErr } = await supabase.from('application_archive_files').delete().eq('id', fileId);
      if (delErr) throw delErr;
      audit.subject(entry?.full_name ?? null, entry?.id ?? null);
      audit.note({ document: file.kind, round: entry?.round_label ?? null });
      return json({ success: true });
    }

    return json({ error: 'Invalid action' }, 400);
  } catch (error) {
    console.error('application-archive error:', error);
    return json({ error: 'An unexpected error occurred. Please try again.' }, 500);
  }
}));
