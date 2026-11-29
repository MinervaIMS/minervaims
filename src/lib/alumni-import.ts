// =====================================================================
// IMPORT A FILE OF ALUMNI (Step 113): People > Alumni > Import CSV.
// ---------------------------------------------------------------------
// Reads a CSV in the shape People > Alumni exports (Last Name, First Name,
// Graduation Year, Company, Career Area, Job Area, City, LinkedIn URL; the
// columns the workspace works out, In Minerva since, Semesters and
// Reports, are ignored), and plans what it would change before anything
// is written:
//
//   matching   a row is the alumnus with the same LinkedIn profile, or
//              else the one alumnus with the same name (accents and case
//              aside); two alumni with the name is a problem to settle by
//              hand, and so is one alumnus matched twice
//   updates    only the fields the file fills and that differ; an empty
//              cell never erases what the directory holds
//   additions  a row that matches nobody, with a first name, a last name
//              and a graduation year, is a new alumnus
//   areas      the career area is worked out from the job area and the
//              employer; a file's career area differing from the
//              directory's is listed, and applied only if the reader asks
//              (an export carries the areas of its day)
//   untouched  an alumnus the file does not mention is left as they are
//
// Pure functions, so the plan is the same in the page and in its tests.
// =====================================================================

import { ALUMNI_CAREERS } from './alumni-careers';
import { normaliseCity } from './city-format';
import { normalizeLinkedInProfile } from './linkedin';

export type ImportField = 'name' | 'surname' | 'graduation_year' | 'company' | 'job_area' | 'city' | 'linkedin_url';

export interface DirectoryAlumnus {
  id: string;
  name: string;
  surname: string;
  graduation_year: number;
  company: string | null;
  job_area: string | null;
  city: string | null;
  linkedin_url: string | null;
  career_area?: string | null;
}

export interface FileRow {
  /** The line of the file, counting the header as line 1. */
  line: number;
  name: string;
  surname: string;
  graduation_year: string;
  company: string;
  career: string;
  job_area: string;
  city: string;
  linkedin_url: string;
}

export interface PlannedUpdate {
  id: string;
  who: string;
  changes: { field: ImportField; from: string; to: string }[];
  patch: Partial<Record<ImportField, string | number>>;
}
export interface PlannedAddition { line: number; who: string; row: Record<string, string | number> }
export interface CareerDifference { id: string | null; line: number; who: string; from: string; to: string; key: string }
export interface ImportProblem { line: number; who: string; reason: string }

export interface ImportPlan {
  updates: PlannedUpdate[];
  additions: PlannedAddition[];
  unchanged: number;
  careers: CareerDifference[];
  problems: ImportProblem[];
  /** Alumni the file does not mention: left as they are. */
  untouched: number;
}

export const FIELD_LABELS: Record<ImportField, string> = {
  name: 'First name', surname: 'Last name', graduation_year: 'Class', company: 'Company',
  job_area: 'Job area', city: 'City', linkedin_url: 'LinkedIn',
};

// ── Reading the file ─────────────────────────────────────────────────

/** Rows of cells: quotes, doubled quotes, commas or semicolons, CRLF and a byte order mark. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const HEADERS: Record<string, keyof Omit<FileRow, 'line'>> = {
  'last name': 'surname', surname: 'surname', 'family name': 'surname',
  'first name': 'name', name: 'name', 'given name': 'name',
  'graduation year': 'graduation_year', class: 'graduation_year', 'class of': 'graduation_year', graduation: 'graduation_year',
  company: 'company', employer: 'company',
  'career area': 'career',
  'job area': 'job_area', role: 'job_area',
  city: 'city', location: 'city',
  'linkedin url': 'linkedin_url', linkedin: 'linkedin_url', 'linkedin profile': 'linkedin_url',
};
const headerKey = (h: string) => h.replace(/^\uFEFF/, '').replace(/["']/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();

/** The file's rows, by column name. Throws a sentence when it is not an alumni file. */
export function readAlumniFile(text: string): FileRow[] {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('The file has no rows under its header.');
  const map = rows[0].map((h) => HEADERS[headerKey(h)] ?? null);
  if (!map.includes('name') || !map.includes('surname')) {
    throw new Error('The file needs a First Name and a Last Name column, as the export of People > Alumni has.');
  }
  return rows.slice(1).map((cells, i) => {
    const r: FileRow = { line: i + 2, name: '', surname: '', graduation_year: '', company: '', career: '', job_area: '', city: '', linkedin_url: '' };
    map.forEach((k, j) => { if (k) r[k] = (cells[j] ?? '').trim(); });
    return r;
  });
}

// ── Planning ────────────────────────────────────────────────────────

/** A name as it is compared: accents, case and spaces aside. */
export const foldName = (first: string, last: string) =>
  `${first} ${last}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();

/** A LinkedIn profile as it is compared: host, path and nothing else. */
export function linkedInKey(url: string | null | undefined): string | null {
  const n = normalizeLinkedInProfile(url ?? '').url;
  if (!n) return null;
  const u = new URL(n);
  return `${u.hostname.replace(/^[a-z]{2,3}\./, '').replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}`.toLowerCase();
}

/** A LinkedIn address as it is stored: https, without the query a share link adds. */
function cleanLinkedIn(url: string): string | null {
  const n = normalizeLinkedInProfile(url).url;
  if (!n) return null;
  const u = new URL(n);
  u.search = '';
  u.hash = '';
  return u.toString();
}

/** A career area label, of today or of an earlier list, as its key. */
export function careerKeyOf(label: string): string | null {
  const t = label.trim().toLowerCase();
  if (!t) return null;
  const found = ALUMNI_CAREERS.find((c) => c.label.toLowerCase() === t || c.key === t);
  if (found) return found.key;
  const LEGACY: Record<string, string> = { 'research & economics': 'research' };
  return LEGACY[t] ?? null;
}

const labelOfKey = (key: string | null) => ALUMNI_CAREERS.find((c) => c.key === key)?.label ?? '';

export function planImport(file: FileRow[], directory: DirectoryAlumnus[]): ImportPlan {
  const byLinkedIn = new Map<string, DirectoryAlumnus>();
  const byName = new Map<string, DirectoryAlumnus[]>();
  for (const a of directory) {
    const li = linkedInKey(a.linkedin_url);
    if (li && !byLinkedIn.has(li)) byLinkedIn.set(li, a);
    const k = foldName(a.name, a.surname);
    byName.set(k, [...(byName.get(k) ?? []), a]);
  }

  const plan: ImportPlan = { updates: [], additions: [], unchanged: 0, careers: [], problems: [], untouched: 0 };
  const seen = new Set<string>();
  const seenNew = new Set<string>();

  for (const r of file) {
    const who = `${r.name} ${r.surname}`.trim() || `Line ${r.line}`;
    if (!r.name || !r.surname) { plan.problems.push({ line: r.line, who, reason: 'A first name and a last name are needed.' }); continue; }
    const year = r.graduation_year ? Number(r.graduation_year) : null;
    if (r.graduation_year && (!Number.isInteger(year) || (year as number) < 1950 || (year as number) > 2100)) {
      plan.problems.push({ line: r.line, who, reason: `The graduation year "${r.graduation_year}" is not a year.` }); continue;
    }
    if (r.linkedin_url && !cleanLinkedIn(r.linkedin_url)) {
      plan.problems.push({ line: r.line, who, reason: 'The LinkedIn address is not a linkedin.com profile.' }); continue;
    }
    const careerKey = careerKeyOf(r.career);

    const li = linkedInKey(r.linkedin_url);
    const named = byName.get(foldName(r.name, r.surname)) ?? [];
    const match = (li && byLinkedIn.get(li)) || (named.length === 1 ? named[0] : null);
    if (!match && named.length > 1) {
      plan.problems.push({ line: r.line, who, reason: 'Two alumni in the directory carry this name: change them one by one.' }); continue;
    }

    if (match) {
      if (seen.has(match.id)) { plan.problems.push({ line: r.line, who, reason: 'This alumnus appears twice in the file.' }); continue; }
      seen.add(match.id);
      const changes: PlannedUpdate['changes'] = [];
      const patch: PlannedUpdate['patch'] = {};
      const text = (field: ImportField, value: string, current: string | null, same = (a: string, b: string) => a === b) => {
        if (!value) return;
        if (current !== null && same(value, current)) return;
        changes.push({ field, from: current ?? '', to: value });
        patch[field] = value;
      };
      text('name', r.name, match.name);
      text('surname', r.surname, match.surname);
      if (year !== null && year !== match.graduation_year) {
        changes.push({ field: 'graduation_year', from: String(match.graduation_year), to: String(year) });
        patch.graduation_year = year;
      }
      text('company', r.company, match.company);
      text('job_area', r.job_area, match.job_area);
      text('city', normaliseCity(r.city) || r.city, match.city, (a, b) => normaliseCity(a) === normaliseCity(b));
      if (r.linkedin_url) {
        const clean = cleanLinkedIn(r.linkedin_url) as string;
        if (linkedInKey(clean) !== linkedInKey(match.linkedin_url)) {
          changes.push({ field: 'linkedin_url', from: match.linkedin_url ?? '', to: clean });
          patch.linkedin_url = clean;
        }
      }
      if (careerKey && careerKey !== (match.career_area ?? null)) {
        plan.careers.push({ id: match.id, line: r.line, who, from: labelOfKey(match.career_area ?? null), to: labelOfKey(careerKey), key: careerKey });
      }
      if (changes.length) plan.updates.push({ id: match.id, who, changes, patch });
      else plan.unchanged += 1;
      continue;
    }

    // A new alumnus.
    const nk = foldName(r.name, r.surname);
    if (seenNew.has(nk)) { plan.problems.push({ line: r.line, who, reason: 'This person appears twice in the file.' }); continue; }
    if (year === null) { plan.problems.push({ line: r.line, who, reason: 'A new alumnus needs a graduation year.' }); continue; }
    seenNew.add(nk);
    const row: Record<string, string | number> = { name: r.name, surname: r.surname, graduation_year: year };
    if (r.company) row.company = r.company;
    if (r.job_area) row.job_area = r.job_area;
    if (r.city) row.city = normaliseCity(r.city) || r.city;
    if (r.linkedin_url) row.linkedin_url = cleanLinkedIn(r.linkedin_url) as string;
    plan.additions.push({ line: r.line, who, row });
    if (careerKey) plan.careers.push({ id: null, line: r.line, who, from: '', to: labelOfKey(careerKey), key: careerKey });
  }

  plan.untouched = directory.filter((a) => !seen.has(a.id)).length;
  return plan;
}

/** The rows to send: the updates and the additions, with the career areas if the reader chose them. */
export function rowsToImport(plan: ImportPlan, withCareers: boolean): Record<string, unknown>[] {
  const careerOf = new Map<string, string>();
  const careerOfLine = new Map<number, string>();
  if (withCareers) for (const c of plan.careers) { if (c.id) careerOf.set(c.id, c.key); else careerOfLine.set(c.line, c.key); }
  const out: Record<string, unknown>[] = plan.updates.map((u) => ({ id: u.id, ...u.patch, ...(careerOf.has(u.id) ? { career_area: careerOf.get(u.id) } : {}) }));
  // Career areas alone, for alumni whose other fields did not change.
  for (const [id, key] of careerOf) if (!plan.updates.some((u) => u.id === id)) out.push({ id, career_area: key });
  for (const a of plan.additions) out.push({ ...a.row, ...(careerOfLine.has(a.line) ? { career_area: careerOfLine.get(a.line) } : {}) });
  return out;
}
