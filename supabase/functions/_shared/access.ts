// =====================================================================
// access.ts — the access matrix, on the server side.
// ---------------------------------------------------------------------
// WHY THIS FILE EXISTS.
//
// The workspace decides what a person may open from ONE table, in
// `src/lib/access/matrix.ts`. Every edge function decided the same
// question from a hand-written array at the top of its own file:
//
//     const MANAGE = ['admin', 'president', 'vice_president', ...];
//
// Twenty-odd arrays, each written when its function was written, none of
// them consulted when the matrix changed. They drifted, and the way that
// drift SHOWS is a page that opens and stays empty: the navigation asks
// the matrix, which says yes, and the data asks the function, which says
// no. The refusal arrives as a toast that a member reads once and then
// stops reading, so what is left on screen is a subsection with nothing
// in it and no explanation.
//
// It was not a hypothetical. Every one of these was live:
//
//   * THE ADVISOR SAW NOTHING, ANYWHERE. The role is granted `'*': 'view'`
//     - every subsection, read-only - and that wildcard exists only in the
//     client matrix. No function's array contains the string 'advisor', so
//     the editorial calendar, the treasury, the FAQs, the fees, the fund
//     performances and the rest all opened blank. The one page an advisor
//     is appointed to read is the whole workspace.
//
//   * THE HEAD OF OPERATIONS could not read the editorial calendar or the
//     ads register, both of which the matrix grants them.
//
//   * A HEAD OF DIVISION could not read the fund performances unless the
//     division happened to be `portfolio`, though the matrix grants the
//     role outright.
//
//   * THE VICE PRESIDENT could not read Settings > Users, which the matrix
//     grants as 'view'.
//
// So the arrays are replaced by the matrix itself. This file is the same
// data as `src/lib/access/matrix.ts` and must be edited WITH it; a grant
// that appears on one side and not the other is exactly the bug this
// removes. Keeping them as two files is deliberate: the client bundle and
// the Deno runtime share no module graph, and a copy that is checked is
// safer than an import that cannot exist.
//
// ---------------------------------------------------------------------
// WHAT THIS IS NOT.
//
// It is not a relaxation. Nothing here grants anything the matrix did not
// already grant; it only stops functions refusing what the matrix grants.
// The refusals that ARE deliberate - the offers flow reserved to the
// President, the treasury being append-only for the Board, a candidate
// isolated from everything - are unaffected, because they are expressed
// as their own checks and not as membership of one of these arrays.
//
// READ AND MANAGE ARE ANSWERED SEPARATELY, always. A function that used
// one array for both was, in effect, declaring that anybody allowed to
// look was allowed to write, and the only way to keep writes safe was to
// refuse the look. That is the trade this file removes.
// =====================================================================

export type Level = 'none' | 'view' | 'edit' | 'manage';

const ORDER: Record<Level, number> = { none: 0, view: 1, edit: 2, manage: 3 };

/** The association account. Holds everything, by construction. */
export const OWNER_EMAIL = 'as.minerva@unibocconi.it';

type Grants = Record<string, Level>;

/** Full access: every resource, at manage. */
const FULL: Grants = { '*': 'manage' };

// Baseline pages any signed-in member role can at least view.
const BASELINE = ['my-role', 'welcome', 'dashboard', 'calendar'];

// ---------------------------------------------------------------------
// MIRROR OF `DEFAULT_MATRIX` in src/lib/access/matrix.ts.
// Edit the two together. Anything not listed is 'none'.
// ---------------------------------------------------------------------
/** Step 128: the merged alumni role (former advisors included), as in src/lib/access/matrix.ts. */
const ALUMNI_GRANTS: Record<string, Level> = {
  'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view',
  'reports-archive': 'view', 'reports-templates': 'view', 'reports-funds': 'view',
  'events-archive': 'view', 'events-mine': 'view',
  'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view',
  'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view',
  'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view',
};

export const MATRIX: Record<string, Grants> = {
  admin: FULL,
  president: FULL,
  vice_president: {
    'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'manage',
    'reports-upload': 'manage', 'reports-archive': 'manage', 'reports-templates': 'manage', 'reports-funds': 'manage', 'reports-divisions': 'manage',
    'applications-website': 'manage', 'applications-screening': 'manage', 'applications-interview-calendar': 'manage',
    'applications-calls': 'manage',
    'applications-joiners': 'view', 'applications-form': 'manage',
    // Step 125b: Recruiting > Past Rounds.
    'applications-archive': 'manage',
    'events-create': 'manage', 'events-forms': 'manage', 'events-attendance': 'manage', 'events-archive': 'manage',
    'events-alumni-calls': 'manage', 'events-on-display': 'manage', 'events-mine': 'view',
    'people-members': 'manage', 'people-invites': 'view', 'people-alumni': 'view', 'people-rosters': 'manage', 'people-network': 'manage',
    'smm-editorial': 'manage', 'smm-ig': 'manage', 'smm-li': 'manage', 'smm-graphics': 'manage',
    'smm-other': 'manage', 'smm-brand': 'manage', 'smm-ads': 'manage',
    'ops-fee': 'manage', 'ops-treasury': 'manage', 'ops-external': 'manage', 'ops-docs': 'manage',
    'website-pages': 'view', 'website-readings': 'manage', 'website-testimonials': 'manage', 'website-partnerships': 'manage',
    'website-history': 'manage', 'website-faqs': 'manage',
    'ops-newsletter': 'view', 'ops-auto-emails': 'view',
    'settings-users': 'view', 'settings-roles': 'view', 'settings-activity': 'view',
    'settings-certificates': 'manage', 'settings-declarations': 'manage',
    // Step 131: Settings > System health, to read.
    'settings-health': 'view',
    'career-cv': 'manage', 'career-cl': 'manage', 'career-linkedin': 'manage', 'career-gpa': 'view', 'career-brainteasers': 'manage', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'manage',
    'ops-forms': 'manage',
  },
  head_of_asset_management: {
    'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view',
    'reports-upload': 'manage', 'reports-archive': 'manage', 'reports-templates': 'manage', 'reports-funds': 'manage', 'reports-divisions': 'manage',
    'applications-screening': 'manage', 'applications-interview-calendar': 'manage',
    'applications-joiners': 'view', 'applications-form': 'manage',
    'events-attendance': 'view', 'events-archive': 'view', 'events-alumni-calls': 'manage', 'events-on-display': 'view', 'events-mine': 'view',
    'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view',
    'smm-editorial': 'view', 'smm-ig': 'view', 'smm-li': 'view', 'smm-graphics': 'view',
    'smm-other': 'view', 'smm-brand': 'view', 'smm-ads': 'view',
    'ops-treasury': 'view', 'ops-external': 'view', 'ops-docs': 'view',
    'website-readings': 'manage',
    'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view',
  },
  head_of_division: {
    'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view',
    'reports-upload': 'manage', 'reports-archive': 'manage', 'reports-templates': 'manage', 'reports-funds': 'manage', 'reports-divisions': 'manage',
    'applications-screening': 'manage', 'applications-interview-calendar': 'manage',
    'applications-joiners': 'view', 'applications-form': 'manage',
    'events-attendance': 'view', 'events-archive': 'view', 'events-alumni-calls': 'manage', 'events-on-display': 'view', 'events-mine': 'view',
    'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view',
    'ops-treasury': 'view', 'ops-external': 'view', 'ops-docs': 'view',
    'website-readings': 'manage',
    'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view',
  },
  portfolio_manager: {
    'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view',
    'reports-archive': 'view', 'reports-templates': 'manage', 'reports-funds': 'manage',
    'applications-screening': 'view', 'applications-interview-calendar': 'view', 'applications-joiners': 'view',
    'events-archive': 'view', 'events-on-display': 'view', 'events-mine': 'view',
    'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'website-readings': 'manage',
    'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view',
  },
  team_leader: {
    'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view',
    'reports-archive': 'view', 'reports-templates': 'manage',
    'applications-screening': 'view', 'applications-interview-calendar': 'view', 'applications-joiners': 'view',
    'events-archive': 'view', 'events-on-display': 'view', 'events-mine': 'view',
    'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'website-readings': 'manage',
    'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view',
  },
  senior_analyst: {
    'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view',
    'reports-archive': 'view', 'reports-templates': 'manage',
    'events-on-display': 'view', 'events-mine': 'view', 'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'website-readings': 'view',
    'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view',
  },
  analyst: {
    'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view',
    'reports-archive': 'view', 'reports-templates': 'view',
    'events-on-display': 'view', 'events-mine': 'view', 'people-members': 'view', 'people-alumni': 'view', 'people-rosters': 'view', 'website-readings': 'view',
    'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view',
  },
  head_of_media: {
    'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view',
    'applications-screening': 'manage', 'applications-interview-calendar': 'manage', 'applications-joiners': 'view',
    'events-attendance': 'manage', 'events-archive': 'manage', 'events-alumni-calls': 'view', 'events-on-display': 'view', 'events-mine': 'view',
    'smm-editorial': 'manage', 'smm-ig': 'manage', 'smm-li': 'manage', 'smm-graphics': 'manage',
    'smm-other': 'manage', 'smm-brand': 'manage', 'smm-ads': 'manage',
    'ops-external': 'manage', 'ops-docs': 'manage',
    'people-members': 'view',
    'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view',
    'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view',
  },
  media_analyst: {
    'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view',
    'events-on-display': 'view', 'events-mine': 'view',
    'smm-editorial': 'manage', 'smm-ig': 'manage', 'smm-li': 'manage', 'smm-graphics': 'manage',
    'smm-other': 'manage', 'smm-brand': 'view', 'smm-ads': 'view',
    'events-attendance': 'manage',
    'people-members': 'view',
    'people-alumni': 'view', 'people-rosters': 'view',
    'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view',
  },
  // Exactly the Media & Communication Analyst's access, plus the whole of
  // Operations > Forms, which the Operations Analyst runs, and the whole of
  // Operations > Membership Fees (Step 103); and People > Network, to read
  // only (Step 116).
  operations_analyst: {
    // Step 128: sends the invitations (alumni only).
    'people-invites': 'manage',
    'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'view',
    'events-on-display': 'view', 'events-mine': 'view',
    'smm-editorial': 'manage', 'smm-ig': 'manage', 'smm-li': 'manage', 'smm-graphics': 'manage',
    'smm-other': 'manage', 'smm-brand': 'view', 'smm-ads': 'view',
    'events-attendance': 'manage',
    'people-members': 'view',
    'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view',
    'career-cv': 'view', 'career-cl': 'view', 'career-linkedin': 'view', 'career-gpa': 'view', 'career-brainteasers': 'view', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'view',
    'ops-forms': 'manage', 'ops-fee': 'manage',
  },
  head_of_operations: {
    // Step 128: sends the invitations (alumni only).
    'people-invites': 'manage',
    // Step 131: Settings > System health, to read.
    'settings-health': 'view',
    'my-role': 'manage', 'dashboard': 'view', 'welcome': 'view', 'calendar': 'manage',
    'applications-screening': 'manage', 'applications-interview-calendar': 'manage', 'applications-joiners': 'view',
    'events-create': 'manage', 'events-forms': 'manage', 'events-attendance': 'manage',
    'events-archive': 'manage', 'events-alumni-calls': 'manage', 'events-on-display': 'manage', 'events-mine': 'view',
    'people-members': 'manage', 'people-alumni': 'view', 'people-rosters': 'view', 'people-network': 'view',
    'smm-editorial': 'view', 'smm-brand': 'view', 'smm-ads': 'view',
    'ops-fee': 'manage', 'ops-treasury': 'manage', 'ops-external': 'manage', 'ops-docs': 'manage',
    'website-pages': 'view', 'website-readings': 'view', 'website-testimonials': 'manage', 'website-partnerships': 'manage',
    'website-history': 'manage', 'website-faqs': 'manage',
    'ops-newsletter': 'view', 'ops-auto-emails': 'view',
    'career-cv': 'manage', 'career-cl': 'manage', 'career-linkedin': 'manage', 'career-gpa': 'view', 'career-brainteasers': 'manage', 'career-smart': 'view', 'career-gmat': 'view', 'career-ib': 'manage',
    'ops-forms': 'manage',
  },
  // Step 128: advisors merged into the alumni role. See the matrix for why.
  advisor: ALUMNI_GRANTS,
  alumni: ALUMNI_GRANTS,
  // member / pending / candidate deliberately have no general grants.
};

// A wildcard grant needs a way to say "everything EXCEPT". Scoped to the
// ROLE that carries it: a president who is also listed as an advisor keeps
// what the presidency gives.
const DENY: Record<string, string[]> = {
  // Forms holds members' and guests' answers, files and payments: it is run by
  // the President, the Vice President and Operations, and an advisor's
  // read-everything grant does not reach it.
  // Step 125b: Past Rounds is the President's and the Vice President's page.
  // Step 128: Commitment is a member's page; alumni (former advisors) have none.
  alumni: ['my-commitment'],
  advisor: ['my-commitment'],
};

// Legacy division-baked head roles; and since Step 128 the advisor (and the
// silent advisor before it), merged into the alumni role, the President's
// decision: the twin of normalizeRole in src/lib/roles.ts and of
// public.ws_canonical_role, so a change made to the alumni row reaches a
// row that still reads advisor on every layer.
const LEGACY: Record<string, string> = {
  head_of_equity: 'head_of_division',
  head_of_investment: 'head_of_division',
  head_of_macro: 'head_of_division',
  head_of_portfolio: 'head_of_division',
  head_of_quant: 'head_of_division',
  silent_advisor: 'alumni',
  advisor: 'alumni',
};

/** Canonical form of a stored role. */
export function normalizeRole(role: string): string {
  return LEGACY[role] ?? role;
}

/** The effective level a set of stored roles has on a resource. */
// Pages made of other subsections: the same table as COMBINED_RESOURCES in
// src/lib/access/matrix.ts. Social Templates opens at the highest level its
// three tabs give, and CV & Cover Letter at the higher of its two; each
// tab's own row still decides that tab.
const COMBINED: Record<string, string[]> = {
  'smm-social': ['smm-ig', 'smm-li', 'smm-other'],
  'career-templates': ['career-cv', 'career-cl'],
  // Step 110: Recruiting > Application Setup, from Application Page and Form & Questions.
  'applications-setup': ['applications-website', 'applications-form'],
  // Step 116: Settings > Emails.
  'settings-emails': ['ops-auto-emails', 'settings-sent-emails', 'ops-newsletter'],
};

// =====================================================================
// THE PRESIDENT'S CHANGES (Step 124), on the server.
// ---------------------------------------------------------------------
// Settings > Role Permissions keeps, in public.role_access_changes, the
// cells that differ from MATRIX: for a role, a page's new level. The
// shared wrapper of every function (`audited`, _shared/activity.ts) reads
// them with the service role before the handler runs, at most every 20
// seconds per instance, and hands them here; `applicant-preview`, the one
// function outside the wrapper, does the same itself. A change replaces
// what THAT ROLE gives on THAT PAGE and nothing else, exactly as in the
// workspace (src/lib/access/matrix.ts, `roleLevel`) and in the database
// (public.ws_role_level). With no change saved, every answer below is the
// one it always was. If the changes cannot be read, the last copy read
// stands; before any copy, the code's table alone.
// =====================================================================
let CHANGES: Record<string, Record<string, Level>> = {};
let changesReadAt = 0;
let changesReading: Promise<void> | null = null;
const CHANGES_TTL_MS = 20_000;

/**
 * The pages Settings > Role Permissions can change (the keys of PAGE_RULES
 * in src/lib/access/role-access.ts, kept equal by scripts/step127.test.mjs).
 * Step 127: a change counts only on one of them, so a change saved on a
 * page that has since been locked (Invites) stays in the history but is no
 * longer applied, as in the workspace and in the database (ws_page_rule).
 */
export const EDITABLE_PAGES: readonly string[] = [
  'applications-calls', 'applications-form', 'applications-interview-calendar', 'applications-screening',
  'applications-website', 'calendar', 'career-brainteasers', 'career-cl', 'career-cv', 'career-gmat',
  'career-gpa', 'career-ib', 'career-linkedin', 'career-smart', 'events-alumni-calls', 'events-archive',
  'events-attendance', 'events-create', 'events-forms', 'events-mine', 'events-on-display', 'ops-auto-emails',
  'ops-docs', 'ops-external', 'ops-fee', 'ops-forms', 'ops-newsletter', 'ops-treasury', 'people-alumni',
  'people-members', 'people-network', 'people-rosters', 'reports-archive', 'reports-divisions', 'reports-funds',
  'reports-templates', 'reports-upload', 'settings-certificates', 'settings-roles', 'smm-ads', 'smm-brand',
  'smm-editorial', 'smm-graphics', 'smm-ig', 'smm-li', 'smm-other', 'website-faqs', 'website-history',
  'website-pages', 'website-partnerships', 'website-readings', 'website-testimonials',
];

/** Put the changes in place (from rows of public.role_access_changes). */
export function setAccessChanges(rows: { role: string; resource: string; level: string }[] | null | undefined): void {
  const next: Record<string, Record<string, Level>> = {};
  for (const r of rows ?? []) {
    if (!r || !['none', 'view', 'manage'].includes(r.level)) continue;
    if (!EDITABLE_PAGES.includes(r.resource)) continue;
    const role = normalizeRole(r.role);
    (next[role] ??= {})[r.resource] = r.level as Level;
  }
  CHANGES = next;
  changesReadAt = Date.now();
}

type ChangesClient = { from: (table: string) => { select: (cols: string) => PromiseLike<{ data: unknown; error: unknown }> } };

/** Read the changes if the copy in hand is older than 20 seconds. Never throws. */
export async function primeAccessChanges(client: ChangesClient | (() => ChangesClient)): Promise<void> {
  if (Date.now() - changesReadAt < CHANGES_TTL_MS) return;
  if (changesReading) return changesReading;
  changesReading = (async () => {
    try {
      const c = typeof client === 'function' ? client() : client;
      const { data, error } = await c.from('role_access_changes').select('role, resource, level');
      if (error) throw error;
      setAccessChanges(data as { role: string; resource: string; level: string }[]);
    } catch (_e) {
      // Keep the last copy (or none); try again in a few seconds.
      changesReadAt = Date.now() - CHANGES_TTL_MS + 5_000;
    } finally {
      changesReading = null;
    }
  })();
  return changesReading;
}

/** The President's change for this role on this page, or null. */
export function roleChange(role: string, resource: string): Level | null {
  return CHANGES[normalizeRole(role)]?.[resource] ?? null;
}

/** What one role gives on one page, with the change if there is one. */
export function roleLevel(raw: string, resource: string): Level {
  const role = normalizeRole(raw);
  const changed = roleChange(role, resource);
  if (changed) return changed;
  const grants = MATRIX[role];
  if (!grants) return 'none';
  if (DENY[role]?.includes(resource)) return 'none';
  let level: Level = 'none';
  const wildcard = grants['*'];
  if (wildcard && ORDER[wildcard] > ORDER[level]) level = wildcard;
  const exact = grants[resource];
  if (exact && ORDER[exact] > ORDER[level]) level = exact;
  if (level === 'none' && BASELINE.includes(resource) && Object.keys(grants).length > 0) return 'view';
  return level;
}

export function resolveLevel(roles: string[], resource: string): Level {
  const parts = COMBINED[resource];
  if (parts) {
    return parts.reduce<Level>((lvl, part) => {
      const l = resolveLevel(roles, part);
      return ORDER[l] > ORDER[lvl] ? l : lvl;
    }, 'none');
  }
  let level: Level = 'none';
  for (const raw of roles) {
    const l = roleLevel(raw, resource);
    if (ORDER[l] > ORDER[level]) level = l;
  }
  return level;
}

/**
 * For a function that keeps its own list of roles (a check written before
 * the matrix, often wider or narrower than it on purpose): a role the
 * President changed on any of these pages is answered from the change
 * (its level on the highest of them); every other role, from the list as
 * it was. With no change saved, exactly the list.
 */
export function allowsWithDefaults(
  roles: string[],
  email: string | undefined | null,
  resources: string[],
  required: Level,
  defaults: readonly string[],
): boolean {
  if (email && email === OWNER_EMAIL) return true;
  return roles.some((raw) => {
    const changed = resources.some((r) => roleChange(raw, r) !== null);
    if (!changed) return defaults.includes(raw);
    return resources.some((r) => ORDER[roleLevel(raw, r)] >= ORDER[required]);
  });
}

/** The roles of a caller that still count on a page: a role the page was hidden from is left out. */
export function rolesOnPage<T extends string | { role: string }>(roles: T[], resource: string): T[] {
  return roles.filter((r) => roleChange(typeof r === 'string' ? r : r.role, resource) !== 'none');
}

/**
 * The one question an edge function asks.
 *
 * `email` is checked against the association account, which holds
 * everything regardless of the rows in `user_roles`; every other caller is
 * answered from the matrix, exactly as the navigation answered it.
 */
export function allows(
  roles: string[],
  email: string | undefined | null,
  resource: string,
  required: Level = 'view',
): boolean {
  if (email && email === OWNER_EMAIL) return true;
  return ORDER[resolveLevel(roles, resource)] >= ORDER[required];
}

/** True if any of these resources is readable. For pages backed by several. */
export function allowsAny(
  roles: string[],
  email: string | undefined | null,
  resources: string[],
  required: Level = 'view',
): boolean {
  return resources.some((r) => allows(roles, email, r, required));
}

/**
 * Read the caller's roles once, from the row shape every function uses.
 * Accepts the `{ role, division }` rows as selected, and returns the plain
 * role strings the helpers above expect.
 */
export function rolesOf(rows: { role: string }[] | null | undefined): string[] {
  return (rows ?? []).map((r) => r.role);
}
