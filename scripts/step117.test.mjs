// =====================================================================
// STEP 117.
// ---------------------------------------------------------------------
// The Diversified Passive Selection Fund's track record, rebuilt from the
// reports the Society published about it (monthly returns from April 2021
// to November 2025, migration 20261219090000), shown on its own page, on
// the Track Record page and in the data files, and kept off the homepage
// chart and the Portfolio Management chart, which show the two active
// funds. And the Privacy Policy's retention of the partner codes revealed.
//
//   node --test scripts/step117.test.mjs
//   MIMS_PG=<psql connection> node --test scripts/step117.test.mjs
// =====================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const PG = process.env.MIMS_PG;
const migrationPath = (name) => {
  for (const dir of ['supabase/migrations', 'drizzle/migrations']) {
    let files = [];
    try { files = readdirSync(join(ROOT, dir)); } catch { continue; }
    const f = files.find((x) => x.endsWith(`_${name}.sql`));
    if (f) return `${dir}/${f}`;
  }
  throw new Error(`migration ${name} not found`);
};
const psql = (args, input) => execFileSync('psql', [PG, '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
const EM_DASH = String.fromCharCode(0x2014);
const DPS = 'step117_dps_track_record';

/** The migration's rows: year -> twelve cells. */
function migrationRows() {
  const sql = read(migrationPath(DPS));
  const rows = {};
  for (const m of sql.matchAll(/\('dps', (\d{4}), '(\[[^\]]*\])'::jsonb\)/g)) rows[m[1]] = JSON.parse(m[2]);
  return rows;
}

// ── The data ────────────────────────────────────────────────────────

test('the migration: 56 months from April 2021 to November 2025, added only where there are none', () => {
  const sql = read(migrationPath(DPS));
  const rows = migrationRows();
  assert.deepEqual(Object.keys(rows), ['2021', '2022', '2023', '2024', '2025']);
  const cells = Object.values(rows).flat().filter((c) => c !== '');
  assert.equal(cells.length, 56);
  for (const c of cells) assert.match(c, /^[+-]\d+\.\d{2}%$/, c);
  assert.deepEqual(rows['2021'].slice(0, 3), ['', '', ''], 'the record starts in April 2021');
  assert.equal(rows['2025'][11], '', 'and ends in November 2025');
  assert.match(sql, /ON CONFLICT \(fund, year\) DO NOTHING;/);
  assert.match(sql, /\('dps', DATE '2021-04-02', DATE '2025-11-25', ''/);
  assert.match(sql, /ON CONFLICT \(fund\) DO NOTHING;/);
  assert.match(sql, /The fund was launched in April 2020; its reports track its value from 2 April 2021/, 'the page says where the record starts and why');
  assert.doesNotMatch(sql, /\bDELETE\b|\bUPDATE\b|\bTRUNCATE\b|\bDROP\b/, 'nothing deleted or rewritten');
  // The months compound to the record the reports chain to.
  const w = cells.reduce((acc, c) => acc * (1 + Number(c.replace('%', '')) / 100), 1);
  assert.ok(Math.abs((w - 1) * 100 - 18.38) < 0.01, `since inception ${(w - 1) * 100}`);
});

test('the statistics fixture holds the same months as the migration', () => {
  const fx = JSON.parse(read('scripts/fixtures/fund-track-record-dps.json'));
  const rows = migrationRows();
  for (const y of fx.inputs.years) assert.deepEqual(y.months, rows[String(y.year)], String(y.year));
  assert.equal(fx.records.dps.months_count, 56);
  assert.equal(fx.records.dps.first_month, '2021-04');
  assert.equal(fx.records.dps.last_month, '2025-11');
  // scripts/fund-stats.test.mjs recomputes every figure of it independently.
  assert.match(read('scripts/fund-stats.test.mjs'), /fund-track-record-dps\.json/);
});

test('the migration on a database: twice, a closed fund with its record, and a typed year kept', { skip: !PG && 'MIMS_PG not set' }, () => {
  const out = psql(['-qAt'], `
BEGIN;
DELETE FROM public.fund_performance_years WHERE fund = 'dps';
DELETE FROM public.fund_profiles WHERE fund = 'dps';
-- A year typed in the workspace before the migration runs is kept.
INSERT INTO public.fund_performance_years (fund, year, months) VALUES ('dps', 2025, '["+1.00%", "", "", "", "", "", "", "", "", "", "", ""]'::jsonb);
\\i ${join(ROOT, migrationPath(DPS))}
\\i ${join(ROOT, migrationPath(DPS))}
SELECT 'rows=' || count(*) FROM public.fund_performance_years WHERE fund = 'dps';
SELECT 'kept=' || (months->>0) FROM public.fund_performance_years WHERE fund = 'dps' AND year = 2025;
DELETE FROM public.fund_performance_years WHERE fund = 'dps' AND year = 2025;
\\i ${join(ROOT, migrationPath(DPS))}
SELECT 'months=' || (public.fund_track_record('dps')->>'months_count');
SELECT 'itd=' || round((public.fund_track_record('dps')->>'itd')::numeric, 2);
SELECT 'span=' || (public.fund_track_record('dps')->>'first_month') || ',' || (public.fund_track_record('dps')->>'last_month');
SELECT 'status=' || (public.public_fund_track_records()->'funds'->'dps'->>'status');
SELECT 'dates=' || (public.public_fund_track_records()->'funds'->'dps'->'profile'->>'inception_date') || ',' || (public.public_fund_track_records()->'funds'->'dps'->'profile'->>'end_date');
SELECT 'track=' || (public.public_track_record()->'funds'->'dps'->'record'->>'months_count');
ROLLBACK;
`);
  const got = Object.fromEntries(out.trim().split('\n').filter((l) => /^[a-z]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  assert.equal(got.rows, '5');
  assert.equal(got.kept, '+1.00%', 'a year already typed is not overwritten');
  assert.equal(got.months, '56');
  assert.equal(got.itd, '18.38');
  assert.equal(got.span, '2021-04,2025-11');
  assert.equal(got.status, 'closed');
  assert.equal(got.dates, '2021-04-02,2025-11-25');
  assert.equal(got.track, '56', 'the Track Record page lists it');
});

// ── Where it shows, and where it does not ───────────────────────────

test('the homepage and Portfolio Management charts show the two active funds only', () => {
  const chartCall = /<FundPerformanceChart\s+funds=\{\['long-short', 'multi-asset'\]\}/;
  assert.match(read('src/pages/Index.tsx'), chartCall, 'the homepage');
  assert.match(read('src/pages/DivisionDetail.tsx'), chartCall, 'Portfolio Management');
  for (const p of ['src/pages/Index.tsx', 'src/pages/DivisionDetail.tsx']) {
    for (const m of read(p).matchAll(/<FundPerformanceChart[^>]*funds=\{([^}]*)\}/g)) {
      assert.doesNotMatch(m[1], /dps|pir|closedFunds|RECORD_FUNDS/, `${p}: a closed fund on the chart`);
    }
  }
  // A fund page draws the chart for an active fund only; a closed fund shows its table.
  assert.match(read('src/pages/FundDetail.tsx'), /\{\(fundKey === 'long-short' \|\| fundKey === 'multi-asset'\) && <FundPerformanceChart funds=\{\[fundKey\]\} \/>\}/);
  assert.match(read('src/lib/types.ts'), /export const activeFunds: Fund\[\] = \['long-short', 'multi-asset'\];/);
  assert.match(read('src/lib/types.ts'), /export const closedFunds: Fund\[\] = \['dps', 'pir'\];/);
  // A closed fund's record shows once its months and both dates are there.
  assert.match(read('src/lib/fund-record.ts'), /return !!\(entry\.profile\?\.inception_date && entry\.profile\?\.end_date\);/);
});

// ── The Privacy Policy ──────────────────────────────────────────────

test('the Privacy Policy keeps the partner codes revealed for as long as the account exists', () => {
  const policy = read('src/pages/PrivacyPolicy.tsx').replace(/\s+/g, ' ');
  assert.match(policy, /<strong>Partner codes revealed in the Workspace:<\/strong> for as long as the account exists; deleted with it\./);
  // Updated again since (Step 119: the expulsion line in section 8).
  assert.match(policy, /lastUpdated="December (3rd|5th|6th|8th|10th|11th|12th), 2026"/);
});

// ── Help, manual, How To Use ────────────────────────────────────────

test('the help, the manual and How To Use describe the rebuilt record', () => {
  assert.match(read('src/lib/workspace-guide.ts'), /\{ id: 'dps-record', title: /);
  assert.match(read('src/lib/workspace-manual.ts'), /Diversified Passive Selection Fund's monthly returns/);
  const how = read('src/components/admin/HowToUse.tsx');
  const recent = how.slice(how.indexOf('const RECENT_IMPROVEMENTS = ['));
  assert.ok(recent.indexOf('Diversified Passive Selection Fund') > 0 && recent.indexOf('Diversified Passive Selection Fund') < recent.indexOf('(Step 116)'), 'Step 117 first');
  assert.ok(read('AGENTS.md').includes('fund-track-record-dps.json'));
});

test('no em dash in anything Step 117 added or changed', () => {
  for (const f of [
    migrationPath(DPS), 'scripts/step117.test.mjs', 'scripts/fixtures/fund-track-record-dps.json', 'src/pages/PrivacyPolicy.tsx',
    'src/lib/workspace-guide.ts', 'src/lib/workspace-manual.ts', 'src/components/admin/HowToUse.tsx', 'AGENTS.md',
  ]) {
    assert.ok(!read(f).includes(EM_DASH), `${f} has an em dash`);
  }
});
