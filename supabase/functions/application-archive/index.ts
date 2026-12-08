/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { audited } from '../_shared/activity.ts';
import { readJsonObject, UNREADABLE_BODY, type LooseBody } from '../_shared/request-body.ts';
import { RECRUITING_DIVISIONS, intakeOf } from '../_shared/recruiting.ts';
import { roundOf } from '../_shared/application-rounds.ts';
import {
  ARCHIVE_BUCKET, ARCHIVE_IMPORT_CHUNK, ARCHIVE_TYPES, ARCHIVE_UPLOAD_CHUNK, ARCHIVE_FILE_MAX,
  archiveKeys, fileKeyOf, keepUntil, readArchiveEntry, roundLabelOf, type ArchiveEntryIn,
} from '../_shared/application-archive.ts';

// =====================================================================
// application-archive: EARLIER APPLICATIONS (Step 125).
// ---------------------------------------------------------------------
// The rounds before the website's application form (Fall 2023 to Spring
// 2026), with their CVs, cover letters, written answers, outcomes and
// the reviewers' notes, kept so that the reviewers of a later application
// from the same person can see it (Privacy Policy, sections 7 and 15).
// Recruiting > Candidates Screening > Earlier rounds.
//
// READING is for every reviewer, exactly as Candidates Screening
// (admin-applications): the President, the Vice President, the Head of
// Asset Management, the Heads of Division, Team Leaders, Portfolio
// Managers, the Heads of Media and of Operations, and the association
// account. The lists below mirror admin-applications, and a test keeps
// them equal.
//   list         every earlier application, with its documents counted
//                and the same person's other applications
//   get          one of them in full, with its notes
//   file-url     a five-minute link to one document (recorded)
//
// KEEPING is for the President, the Vice President and the association
// account, like rejecting the remaining candidates:
//   plan         what an import would add, before anything is written
//   upload-urls  one-time links to put documents in the private bucket
//                (prepares an upload; the import records it)
//   import       the applications of the package, and every document
//                found uploaded at its size; what is already there is
//                left as it is, so an import can be run again safely
//   delete       one earlier application and its documents (a request
//                for deletion, or the end of its four years)
//   remove-file  one document attached by mistake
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
const KEEP_DENIED = 'Importing and deleting earlier applications is reserved for the President, the Vice President and the association account.';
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

/** Where a document is kept: its round, then a name made from the application and the content. */
async function storagePath(roundKey: string, fileKey: string, ext: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fileKey)));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
  return `${roundKey}/${hex}.${ext}`;
}

/** Today, in Rome. */
const romeToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());

/** A round's order: Spring before Fall of the same year. */
const roundSort = (key: string) => {
  const [y, s] = String(key).split('-');
  return Number(y) * 2 + (s === 'fall' ? 1 : 0);
};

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
    const canAll = isAdminEmail || roleNames.some((r) => FULL_ACCESS.includes(r));
    const reviews = roles.some((r) => REVIEW_ROLES.includes(r.role)
      && (JOINT_INTAKE_HEADS.includes(r.role) || RECRUITING_DIVISIONS.includes(intakeOf(r.division))));
    if (!canAll && !reviews) return json({ error: 'Access denied' }, 403);
    const canKeep = isAdminEmail || roleNames.some((r) => r === 'president' || r === 'vice_president');

    const parsed = await readJsonObject(req);
    if (!parsed) return json({ error: UNREADABLE_BODY }, 400);
    const body = parsed as LooseBody;
    const action = typeof body.action === 'string' ? body.action : '';
    audit.request(action, body);

    // ── list ───────────────────────────────────────────────────────────
    if (action === 'list') {
      const archive = await readAll<any>((from, to) => supabase.from('application_archive')
        .select('id, round_key, round_label, source, referred_by, submitted_at, full_name, email, bocconi_id, study_year, programme, preferences, operations_interest, stage, outcome, outcome_source, accepted_in, notes, keep_until')
        .order('round_key', { ascending: false }).order('full_name', { ascending: true }).range(from, to));
      const files = await readAll<any>((from, to) => supabase.from('application_archive_files')
        .select('archive_id, kind').order('id').range(from, to));
      const apps = await readAll<any>((from, to) => supabase.from('applications')
        .select('id, email, bocconi_id, created_at, status').order('created_at').range(from, to));
      const counts = new Map<string, Record<string, number>>();
      for (const f of files) {
        const c = counts.get(f.archive_id) ?? { cv: 0, cover_letter: 0, answer: 0 };
        c[f.kind] = (c[f.kind] ?? 0) + 1;
        counts.set(f.archive_id, c);
      }
      const others = linkOthers(archive, apps);
      return json({
        can_keep: canKeep,
        today: romeToday(),
        entries: archive.map((a) => {
          const notes = Array.isArray(a.notes) ? a.notes : [];
          const { notes: _n, email: _e, bocconi_id: _b, ...rest } = a;
          return {
            ...rest,
            has_email: !!a.email,
            note_count: notes.length,
            translated: notes.some((n: any) => n?.language === 'it'),
            files: counts.get(a.id) ?? { cv: 0, cover_letter: 0, answer: 0 },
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
      const { data: files, error: fErr } = await supabase.from('application_archive_files')
        .select('id, kind, file_name, size_bytes, content_type, added_at').eq('archive_id', id).order('kind').order('added_at');
      if (fErr) throw fErr;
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
      return json({ entry, files: files ?? [], others, can_keep: canKeep, today: romeToday() });
    }

    // ── file-url ───────────────────────────────────────────────────────
    if (action === 'file-url') {
      const fileId = String(body.file_id ?? '');
      if (!UUID.test(fileId)) return json({ error: 'Unknown document.' }, 400);
      const { data: file, error } = await supabase.from('application_archive_files')
        .select('id, kind, file_name, storage_path, archive_id').eq('id', fileId).maybeSingle();
      if (error) throw error;
      if (!file) return json({ error: 'This document is no longer kept.' }, 404);
      const { data: entry } = await supabase.from('application_archive').select('id, full_name, round_label').eq('id', file.archive_id).maybeSingle();
      const download = body.mode === 'download';
      const { data: signed, error: signErr } = await supabase.storage.from(ARCHIVE_BUCKET)
        .createSignedUrl(file.storage_path, 5 * 60, download ? { download: file.file_name } : undefined);
      if (signErr || !signed) throw signErr ?? new Error('No link');
      audit.subject(entry?.full_name ?? null, entry?.id ?? null);
      audit.note({ document: file.kind, mode: download ? 'download' : 'view', round: entry?.round_label ?? null });
      return json({ url: signed.signedUrl, name: file.file_name });
    }

    // Everything below writes, and is for the President, the Vice President and the association account.
    if (['plan', 'upload-urls', 'import', 'delete', 'remove-file'].includes(action) && !canKeep) {
      return json({ error: KEEP_DENIED }, 403);
    }

    // ── plan ───────────────────────────────────────────────────────────
    // What an import would add, read from the keys alone (nothing is written).
    if (action === 'plan') {
      const list = Array.isArray(body.entries) ? body.entries.slice(0, 5000) : [];
      if (!list.length) return json({ error: 'The package lists no applications.' }, 400);
      const entries = list.map((e: any) => ({
        key: String(e?.import_key ?? ''),
        round: String(e?.round ?? ''),
        email: typeof e?.email === 'string' ? e.email.trim().toLowerCase() : null,
        bocconi_id: typeof e?.bocconi_id === 'string' ? e.bocconi_id : null,
        outcome: e?.outcome ?? null,
        files: Array.isArray(e?.files) ? e.files.filter((f: any) => SHA256.test(String(f?.sha256 ?? ''))).map((f: any) => String(f.sha256)) : [],
      })).filter((e: any) => IMPORT_KEY.test(e.key) && roundLabelOf(e.round));
      const existing = new Set((await readAll<any>((from, to) => supabase.from('application_archive')
        .select('import_key').order('import_key').range(from, to))).map((r) => r.import_key));
      const stored = new Set((await readAll<any>((from, to) => supabase.from('application_archive_files')
        .select('file_key').order('file_key').range(from, to))).map((r) => r.file_key));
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
      const rounds = new Map<string, { key: string; label: string; total: number; add: number; files: number; files_new: number; keep_until: string | null }>();
      let joined = 0, again = 0;
      for (const e of entries) {
        const r = rounds.get(e.round) ?? { key: e.round, label: roundLabelOf(e.round)!, total: 0, add: 0, files: 0, files_new: 0, keep_until: keepUntil(e.round) };
        r.total += 1;
        if (!existing.has(e.key)) r.add += 1;
        r.files += e.files.length;
        r.files_new += e.files.filter((sha: string) => !stored.has(fileKeyOf(e.key, sha))).length;
        rounds.set(e.round, r);
        if (!e.outcome && e.email && register.has(`${r.label}|${e.email}`)) joined += 1;
        if (archiveKeys(e).some((k) => live.has(k))) again += 1;
      }
      const all = [...rounds.values()].sort((a, b) => roundSort(a.key) - roundSort(b.key));
      return json({
        rounds: all,
        entries: entries.length,
        entries_new: all.reduce((s, r) => s + r.add, 0),
        files: all.reduce((s, r) => s + r.files, 0),
        files_new: all.reduce((s, r) => s + r.files_new, 0),
        joined_from_register: joined,
        applied_again_on_the_website: again,
        refused: list.length - entries.length,
      });
    }

    // ── upload-urls ────────────────────────────────────────────────────
    if (action === 'upload-urls') {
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
      const { data: have, error } = wanted.length
        ? await supabase.from('application_archive_files').select('file_key').in('file_key', wanted.map((w) => w.key))
        : { data: [], error: null };
      if (error) throw error;
      const stored = new Set((have ?? []).map((r: any) => r.file_key));
      const uploads = [];
      for (const w of wanted) {
        if (stored.has(w.key)) continue;
        const path = await storagePath(w.round, w.key, w.ext);
        const { data, error: upErr } = await supabase.storage.from(ARCHIVE_BUCKET).createSignedUploadUrl(path, { upsert: true });
        if (upErr || !data) throw upErr ?? new Error('No upload link');
        uploads.push({ import_key: w.import_key, sha256: w.sha256, path, token: data.token, content_type: ARCHIVE_TYPES[w.ext] });
      }
      return json({ bucket: ARCHIVE_BUCKET, uploads, already: wanted.length - uploads.length });
    }

    // ── import ─────────────────────────────────────────────────────────
    if (action === 'import') {
      const list = Array.isArray(body.entries) ? body.entries.slice(0, ARCHIVE_IMPORT_CHUNK) : [];
      const refused: string[] = [];
      const entries: ArchiveEntryIn[] = [];
      for (const raw of list) {
        const read = readArchiveEntry(raw);
        if ('error' in read) refused.push(read.error); else entries.push(read.entry);
      }
      if (!entries.length) return json({ added: 0, already: 0, files_added: 0, files_missing: 0, missing: [], refused });

      const { data: existingRows, error: exErr } = await supabase.from('application_archive')
        .select('id, import_key').in('import_key', entries.map((e) => e.import_key));
      if (exErr) throw exErr;
      const idOf = new Map<string, string>((existingRows ?? []).map((r: any) => [r.import_key, r.id]));

      // The outcome a sheet does not record, from that semester's member register (by email only).
      const labels = [...new Set(entries.filter((e) => !e.outcome && e.email).map((e) => e.round_label))];
      const register = new Set<string>();
      if (labels.length) {
        const rows = await readAll<any>((from, to) => supabase.from('semester_members')
          .select('semester_label, email').in('semester_label', labels).order('id').range(from, to));
        for (const r of rows) if (r.email) register.add(`${r.semester_label}|${String(r.email).trim().toLowerCase()}`);
      }

      const fresh = entries.filter((e) => !idOf.has(e.import_key)).map((e) => {
        const joined = !e.outcome && !!e.email && register.has(`${e.round_label}|${e.email}`);
        return {
          import_key: e.import_key, round_key: e.round_key, round_label: e.round_label, source: e.source,
          referred_by: e.referred_by, submitted_at: e.submitted_at, full_name: e.full_name, email: e.email,
          bocconi_id: e.bocconi_id, linkedin_url: e.linkedin_url, study_year: e.study_year, programme: e.programme,
          preferences: e.preferences, operations_interest: e.operations_interest, stage: e.stage,
          outcome: joined ? 'accepted' : e.outcome, outcome_source: joined ? 'register' : e.outcome ? 'sheet' : null,
          accepted_in: e.accepted_in, communication: e.communication, notes: e.notes, details: e.details,
          keep_until: keepUntil(e.round_key), imported_by: user.id,
        };
      });
      let added = 0;
      if (fresh.length) {
        const { data: inserted, error: insErr } = await supabase.from('application_archive')
          .upsert(fresh, { onConflict: 'import_key', ignoreDuplicates: true }).select('id, import_key');
        if (insErr) throw insErr;
        for (const r of inserted ?? []) idOf.set(r.import_key, r.id);
        added = (inserted ?? []).length;
      }

      // The documents: recorded only when found in the bucket at their size.
      const keys = entries.flatMap((e) => e.files.map((f) => fileKeyOf(e.import_key, f.sha256)));
      const { data: haveRows, error: haveErr } = keys.length
        ? await supabase.from('application_archive_files').select('file_key').in('file_key', keys)
        : { data: [], error: null };
      if (haveErr) throw haveErr;
      const have = new Set((haveRows ?? []).map((r: any) => r.file_key));
      const objects = new Map<string, number>();
      for (const round of new Set(entries.map((e) => e.round_key))) {
        for (let offset = 0; offset < 20000; offset += 1000) {
          const { data: page, error: lsErr } = await supabase.storage.from(ARCHIVE_BUCKET).list(round, { limit: 1000, offset });
          if (lsErr) throw lsErr;
          for (const o of page ?? []) objects.set(`${round}/${o.name}`, Number((o as any).metadata?.size ?? -1));
          if (!page || page.length < 1000) break;
        }
      }
      const fileRows = [];
      const missing: string[] = [];
      for (const e of entries) {
        const archiveId = idOf.get(e.import_key);
        if (!archiveId) continue;
        for (const f of e.files) {
          const key = fileKeyOf(e.import_key, f.sha256);
          if (have.has(key)) continue;
          const path = await storagePath(e.round_key, key, f.ext);
          if (objects.get(path) !== f.bytes) { missing.push(`${e.round_label}: ${f.name}`); continue; }
          fileRows.push({
            archive_id: archiveId, kind: f.kind, file_key: key, storage_path: path, file_name: f.name,
            size_bytes: f.bytes, content_type: ARCHIVE_TYPES[f.ext], sha256: f.sha256, added_by: user.id,
          });
        }
      }
      let filesAdded = 0;
      if (fileRows.length) {
        const { data: put, error: fErr } = await supabase.from('application_archive_files')
          .upsert(fileRows, { onConflict: 'file_key', ignoreDuplicates: true }).select('id');
        if (fErr) throw fErr;
        filesAdded = (put ?? []).length;
      }
      const roundsTouched = [...new Set(entries.map((e) => e.round_label))];
      audit.subject(`${added} ${added === 1 ? 'application' : 'applications'} and ${filesAdded} ${filesAdded === 1 ? 'document' : 'documents'} (${roundsTouched.join(', ')})`, null);
      audit.note({ added, files: filesAdded, rounds: roundsTouched, missing: missing.length });
      return json({ added, already: entries.length - fresh.length, files_added: filesAdded, files_missing: missing.length, missing: missing.slice(0, 50), refused });
    }

    // ── delete ─────────────────────────────────────────────────────────
    if (action === 'delete') {
      const id = String(body.id ?? '');
      if (!UUID.test(id)) return json({ error: 'Unknown application.' }, 400);
      const { data: entry, error } = await supabase.from('application_archive').select('id, full_name, round_label').eq('id', id).maybeSingle();
      if (error) throw error;
      if (!entry) return json({ error: 'This earlier application is no longer kept.' }, 404);
      const { data: files } = await supabase.from('application_archive_files').select('storage_path').eq('archive_id', id);
      const paths = (files ?? []).map((f: any) => f.storage_path);
      if (paths.length) {
        const { error: rmErr } = await supabase.storage.from(ARCHIVE_BUCKET).remove(paths);
        if (rmErr) throw rmErr;
      }
      const { error: delErr } = await supabase.from('application_archive').delete().eq('id', id);
      if (delErr) throw delErr;
      audit.subject(entry.full_name, entry.id);
      audit.note({ round: entry.round_label, documents: paths.length });
      return json({ success: true });
    }

    // ── remove-file ────────────────────────────────────────────────────
    if (action === 'remove-file') {
      const fileId = String(body.file_id ?? '');
      if (!UUID.test(fileId)) return json({ error: 'Unknown document.' }, 400);
      const { data: file, error } = await supabase.from('application_archive_files')
        .select('id, kind, storage_path, archive_id').eq('id', fileId).maybeSingle();
      if (error) throw error;
      if (!file) return json({ error: 'This document is no longer kept.' }, 404);
      const { data: entry } = await supabase.from('application_archive').select('id, full_name, round_label').eq('id', file.archive_id).maybeSingle();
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
