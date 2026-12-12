/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { audited } from '../_shared/activity.ts';
import { countBookableSlots } from '../_shared/interview-slots.ts';
import { divisionHeadsAndPresident, notifyStaff } from '../_shared/staff-notify.ts';
import {
  JOINT_INTAKE, RECRUITING_DIVISIONS, intakeOf, intakeLabel, placementLabel, divisionReading,
} from '../_shared/recruiting.ts';
import { readJsonObject, UNREADABLE_BODY, type LooseBody } from '../_shared/request-body.ts';
import { romeStamp12 } from '../_shared/event-time.ts';
import { declarationRequired } from '../_shared/declarations.ts';
import { applicationHistory, lockRefusal, readApplicationLock, readClosedCollections } from '../_shared/application-lock.ts';
import { applicationLock, isApplicationLocked, roundOf } from '../_shared/application-rounds.ts';
import { CODE_ROLES, archiveMatches, chunked, type ArchiveIdentity, type ArchiveMatch } from '../_shared/application-archive.ts';
import { actsOnPage, intakeOfRow, raisedRows, rowsOnPage } from '../_shared/recruiting-access.ts';
import { actorName } from '../_shared/display-name.ts';
import { readAll } from '../_shared/read-all.ts';

// A stored role such as 'senior_analyst' read as a title: "Senior Analyst".
function roleLabel(role: unknown): string {
  const r = String(role || '').trim();
  if (!r) return 'the role offered';
  return r.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}


// =====================================================================
// admin-applications — reviewer backend for the Applications pipeline.
// All reviewer access to applications goes through here (service role).
// Candidates never reach this function.
//
// WHO SEES WHAT, in one place, because it is asked three different ways
// below and the three answers are no longer the same:
//   · READING (list, get, sign-url, bulk-urls, add-note): every reviewer
//     reads every application in the semester.
//   · MOVING A CANDIDATE TO ANOTHER DIVISION (set-evaluation-division):
//     the roles with 'manage' on the page - President, Admin, Vice
//     President, Head of Asset Management, Heads of Division - for any
//     candidate.
//   · ADVANCING, INVITING, REJECTING (update-status): those same roles,
//     but only for the candidates their own division is assessing.
//
// Actions: list · get · sign-url · update-status · add-note · bulk-urls
//          · set-question · convert-to-member · set-evaluation-division
//          · set-priority
// =====================================================================


const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const FULL_ACCESS = ['admin', 'president', 'vice_president', 'head_of_asset_management'];

// Roles that may OPEN a candidacy: read the application, the personal details,
// the documents and the notes, and add a note of their own. Portfolio managers
// were missing, so every request they made was refused with 403 and the page
// they could see in the menu did not work at all.
// The Head of Media & Communication and the Head of Operations review the
// joint intake as a Head of Division reviews theirs: see
// _shared/recruiting.ts. Their division is read as that intake below.
const REVIEW_ROLES = ['head_of_division', 'team_leader', 'portfolio_manager', 'head_of_media', 'head_of_operations'];
/** Roles that review the joint intake whatever division their row carries. */
const JOINT_INTAKE_HEADS = ['head_of_media', 'head_of_operations'];

// Roles that review but must NEVER MOVE A CANDIDACY. They assess and comment;
// deciding where a candidate sits in the process belongs to the people
// accountable for the decision.
//
// THIS IS THE ENFORCEMENT, NOT THE HIDDEN BUTTON. The workspace already
// declines to draw the status control for these roles, but a hidden control is
// not a permission: the endpoint is reachable with a token. `canProgress` is
// checked below on every action that advances, invites, transfers, offers or
// converts, so the restriction holds however the request is made.
const NOTES_ONLY_ROLES = ['portfolio_manager', 'team_leader'];
const OFFER_ROLES = ['admin', 'president'];

// SENDING AN OFFER IS THE PRESIDENT'S AND THE ADMIN'S, AND NOBODY ELSE'S.
// The workspace has always said so: only `admin` and `president` hold full
// access in the client matrix, the Offers page draws no Send button for
// anyone else and tells them the action is "reserved for the President and
// Admin". The server did not agree. `send-offer` was guarded by
// `canAll || reviewerDivisions.length > 0`, and `canAll` also includes the
// Vice President and the Head of Asset Management, so those two could send
// any offer, and a divisional reviewer could send one for their own
// division, simply by calling the endpoint with their own token.
// `convert-to-member` completes the same act - it turns an applicant into a
// member - so it is held to the same rule.
const STATUSES = [
  'received', 'cv_opened', 'under_review',
  // THE FOUR INTERNAL ONES: a pause, or a decision taken and not yet
  // acted on. Nothing is attached to any of them - they are absent from
  // every email branch below, and the candidate's own status page reads
  // each as the stage they were already at.
  //
  // THERE ARE TWO HOLDS BECAUSE A STATUS ONLY MOVES FORWARD, so where a
  // hold sits decides what is still possible after it. This one is
  // BEFORE the invitation, which leaves the whole interview ahead of a
  // candidate parked on it. Mirrors STATUS_FLOW in
  // src/lib/applications-api.ts, which must be changed with it.
  'on_hold_pre_interview',
  'to_be_contacted', 'interview_invitation_sent',
  'waiting_interview_confirmation', 'interview_confirmed', 'interview_completed',
  // And these three are after it: post-interview triage. Accepted and
  // Rejected stay reachable from all of them, so none is a dead end.
  'on_hold_post_interview', 'plausible_offer', 'to_be_rejected',
  // STEP 97: THE PHONE CALL, after the interview and before the offer.
  // Listed for the order only: they are written by the recruiting-calls
  // function (invitation, booking, outcome), never set from here.
  'call_invitation_sent', 'call_confirmed', 'call_on_hold',
  'accepted', 'rejected', 'offer_accepted', 'offer_declined', 'joined',
  // LAST IN THE LIST, AND NOT SETTABLE FROM HERE. The forward-only rule
  // below compares positions in this array, so a state at the end is
  // reachable from every stage and is a dead end once reached, which is
  // exactly what a withdrawal is. It is listed so that ordering works and
  // so a withdrawn candidacy is recognised, never so a reviewer can set
  // it: withdrawing is the candidate's own act, taken in their own
  // workspace through applicant-notify, and `update-status` refuses the
  // value outright.
  'withdrawn',
];

/** A candidacy the candidate has stopped. Nothing is done to it from here. */
const WITHDRAWN = 'withdrawn';
const PUBLIC_ROLES = new Set([
  'president', 'vice_president', 'head_of_asset_management', 'head_of_division',
  'team_leader', 'senior_analyst', 'portfolio_manager', 'analyst', 'head_of_media',
  'media_analyst', 'operations_analyst', 'head_of_operations',
]);

// TWO KINDS OF NAME, and they are not interchangeable (see
// _shared/recruiting.ts). A CANDIDACY is in an intake - one of the five
// research divisions, or "Media & Communication and Operations" - and every
// email about screening, interviews or a rejection names that. An OFFER
// places somebody in a division of the register, and names that.
const INTAKE_NAME = (division: string | null | undefined) => intakeLabel(division);
const PLACEMENT_NAME = (division: string | null | undefined) => placementLabel(division);
const STATUS_URL = 'https://minervaims.org/workspace';
// Roles a new joiner may be given. Hard whitelist: the offer flow can never
// hand out leadership or admin access.
const JOIN_ROLES = new Set(['analyst', 'senior_analyst', 'team_leader', 'portfolio_manager', 'media_analyst', 'operations_analyst']);
function joinRoleDivisionError(role: string, division: string): string | null {
  if (!JOIN_ROLES.has(role)) return 'Invalid role for a new joiner.';
  if (role === 'media_analyst') return division === 'media' ? null : 'Media & Communication analysts always belong to the Media division.';
  if (role === 'operations_analyst') return division === 'operations' ? null : 'Operations Analysts always belong to Operations.';
  if (role === 'portfolio_manager') return division === 'portfolio' ? null : 'Portfolio Manager always belongs to Portfolio Management.';
  const core = ['equity', 'investment', 'macro', 'portfolio', 'quant'];
  if (role === 'team_leader' && division === 'portfolio') return "Portfolio Management's team leader is the Portfolio Manager role.";
  return core.includes(division) ? null : 'Choose one of the five research divisions.';
}
const INTERVIEW_STAGES = ['interview_invitation_sent', 'waiting_interview_confirmation', 'interview_confirmed', 'interview_completed'];
/** Step 97: the phone call's own stages. */
const CALL_STAGES = ['call_invitation_sent', 'call_confirmed', 'call_on_hold'];

// =====================================================================
// THE DIVISIONS A CANDIDATE MAY BE EVALUATED FOR.
// ---------------------------------------------------------------------
// Wider than the divisions a candidate may RANK on the form, and that is
// deliberate. The applicant ranks the five research divisions, or applies
// once to the joint Media and Operations intake (stored as `media`). An
// examiner may conclude that somebody belongs in Operations proper, or in
// Media, or in a research division nobody named, and this is the list
// that lets them say so. `board` and `none` are not divisions anybody is
// recruited into and are absent on purpose.
//
// Mirrors EVALUATION_DIVISIONS in src/lib/applications-api.ts.
// =====================================================================
//
// OPERATIONS IS NO LONGER LISTED ON ITS OWN. Media & Communication and
// Operations recruit as one intake, stored as `media`; which of the two a
// joiner ends up in is decided by the role they are offered. A request
// naming `operations` is read as that intake.
const EVALUATION_DIVISIONS = RECRUITING_DIVISIONS;

/** The status a re-evaluated candidacy returns to: "To be invited". */
const REEVALUATION_STATUS = 'to_be_contacted';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// =====================================================================
// Step 125: THE ROUNDS BEFORE THE WEBSITE'S FORM (application_archive).
// ---------------------------------------------------------------------
// A candidate who applied in one of them (Fall 2023 to Spring 2026) is
// marked as having applied before, linked the same way as the live
// rounds: the email address or the Bocconi ID, never a name. Read as an
// addition: before the Step 125 migration the table is absent, the read
// fails quietly and every application simply carries none.
// =====================================================================
/**
 * Rows read by application, fifty ids at a time (Step 125b): the ids
 * travel in the address, and every application of every round in one
 * address grows past what the data API accepts. A group that fails is
 * left out, as the single read was before.
 */
async function byApplication(ids: string[], read: (part: string[]) => PromiseLike<{ data: any[] | null; error: any }>): Promise<any[]> {
  const out: any[] = [];
  for (const part of chunked(ids)) {
    const { data, error } = await read(part);
    if (error) { console.error('admin-applications: a group was not read', error); continue; }
    out.push(...(data ?? []));
  }
  return out;
}

async function readArchiveIdentities(supabase: any): Promise<ArchiveIdentity[]> {
  const out: ArchiveIdentity[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await supabase.from('application_archive')
      .select('id, email, bocconi_id, round_key, round_label, source, preferences, stage, outcome, outcome_source, accepted_in')
      .order('id').range(from, from + 999);
    if (error) throw error;
    out.push(...((data ?? []) as ArchiveIdentity[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

Deno.serve(audited('admin-applications', async (req, audit) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.split(' ')[1]);
    if (authError || !user) return json({ error: 'Invalid token' }, 401);

    const { data: roleRows } = await supabase.from('user_roles').select('role, division').eq('user_id', user.id);
    const roles = (roleRows || []) as Array<{ role: string; division: string | null }>;
    audit.actor(user, roles.map((r) => r.role));
    const roleNames = roles.map((r) => r.role);
    const isAdminEmail = user.email === 'as.minerva@unibocconi.it';
    // =====================================================================
    // STEP 127: THE PRESIDENT'S CHANGES TO CANDIDATES SCREENING. A role the
    // President hid from the page does not count here; a role raised onto
    // it (Media & Communication analysts helping in a round, say) reviews,
    // with its own division's intake as its scope; a role set to View reads
    // and leaves notes, one set to Full also moves candidates. With no
    // change saved, every answer is the one the lists below always gave
    // (_shared/recruiting-access.ts).
    // =====================================================================
    const SCREENING = 'applications-screening';
    const onPage = rowsOnPage(roles, SCREENING);
    const raised = raisedRows(onPage, SCREENING, [...FULL_ACCESS, ...REVIEW_ROLES]);
    const canAll = isAdminEmail || onPage.some((r) => FULL_ACCESS.includes(r.role) && actsOnPage(r, SCREENING, () => true));
    const reviewerDivisions = [...new Set(
      [...onPage.filter((r) => REVIEW_ROLES.includes(r.role)), ...raised]
        .map((r) => (JOINT_INTAKE_HEADS.includes(r.role) ? JOINT_INTAKE : intakeOfRow(r)))
        .filter((d): d is string => !!d && EVALUATION_DIVISIONS.includes(d)),
    )];
    // A Board office set to View, or a role raised without a division,
    // still reads the whole intake (every reviewer does, below).
    const isReviewer = canAll || reviewerDivisions.length > 0 || raised.length > 0 || onPage.some((r) => FULL_ACCESS.includes(r.role));
    if (!isReviewer) return json({ error: 'Access denied' }, 403);
    // Step 125b: the applicant's code (one per person, as people.code),
    // for the roles that read codes in People > Time Machine.
    const showCode = isAdminEmail || roleNames.some((r) => (CODE_ROLES as readonly string[]).includes(r));

    // =====================================================================
    // EVERY REVIEWER READS THE WHOLE INTAKE.
    // ---------------------------------------------------------------------
    // A reviewer used to see only the candidates who had named their own
    // division or had been handed to it. Heads were let out of that in an
    // earlier step; team leaders and portfolio managers were not, and the
    // result was a selection round nobody below a head could judge as a
    // whole. A team leader sitting in on interviews could not see how the
    // candidate in front of them compared with the intake, and Portfolio
    // Management's own team leader - the Portfolio Manager, which is what
    // that role is - was the last reviewer who could not.
    //
    // So the answer is now the same for all three roles in REVIEW_ROLES:
    // everybody who may open this page at all reads every application in
    // the semester. It is the same information the page has always shown
    // them about their own division, for the rest of it.
    //
    // READING IS ALL IT GRANTS, and the grant is deliberately not per-role:
    // `canProgress` still decides who may move a candidacy through the
    // process, and it still excludes team leaders and portfolio managers,
    // whose powers are unchanged to the letter. What widened is the set of
    // candidates they may read and leave a note on.
    // =====================================================================
    const canSeeAllDivisions = isReviewer;

    // May this caller change where a candidate sits in the process?
    const canProgress = canAll || onPage.some((r) => actsOnPage(r, SCREENING, (role) => REVIEW_ROLES.includes(role) && !NOTES_ONLY_ROLES.includes(role)));
    const canOffer = isAdminEmail || roleNames.some((r) => OFFER_ROLES.includes(r));
    const OFFER_DENIED = 'Sending an offer is reserved for the President and the Admin.';
    const PROGRESS_DENIED = 'Your role can review candidates and add notes, but not change a candidate\'s progression. Ask the President, Vice President or a Head to move this candidacy.';

    const primaryRole = roleNames[0] || 'member';
    // =====================================================================
    // SCOPE FOLLOWS THE EVALUATION, NOT ONLY THE PREFERENCES.
    // ---------------------------------------------------------------------
    // A candidate can now be moved to a division they never named, which
    // is the whole point of the evaluation division. If scope were still
    // read from the two choices alone, the head who is actually assessing
    // them would be unable to open them, and the head who is not would
    // still see them. Both halves matter, so both are here: the two
    // preferences (a reviewer may look at anyone who asked for their
    // division) and the evaluation division (a reviewer must be able to
    // see whoever has been handed to them).
    // =====================================================================
    type ScopedApp = { first_choice: string; second_choice: string | null; evaluation_division?: string | null };

    /**
     * MAY THIS CALLER PROGRESS THIS CANDIDACY?
     *
     * Advancing a candidate, inviting them to interview and rejecting them
     * belong to the division that is assessing them: those acts speak to
     * the candidate in that division's name, and the invitation opens that
     * division's calendar. So this stays on the caller's own divisions.
     *
     * MOVING A CANDIDATE TO ANOTHER DIVISION IS A DIFFERENT ACT and is no
     * longer held to this: see `set-evaluation-division`.
     */
    const inWriteScope = (app: ScopedApp) =>
      canAll
      || reviewerDivisions.includes(intakeOf(app.first_choice))
      || (app.second_choice ? reviewerDivisions.includes(intakeOf(app.second_choice)) : false)
      || (app.evaluation_division ? reviewerDivisions.includes(intakeOf(app.evaluation_division)) : false);

    /** MAY THIS CALLER READ THIS CANDIDACY? Every reviewer reads them all. */
    const inScope = (app: ScopedApp) => canSeeAllDivisions || inWriteScope(app);

    const OUT_OF_DIVISION = 'This candidate is being assessed by another division. You can read their application, add a note and move them to another division, but advancing, inviting and rejecting them belong to the division assessing them, to the President, the Vice President or the Head of Asset Management.';

    /** The division assessing this candidate right now. */
    const evaluationOf = (app: { evaluation_division?: string | null; interview_division?: string | null; first_choice: string }) =>
      intakeOf(app.evaluation_division || app.interview_division || app.first_choice);

    const parsedBody = await readJsonObject(req);
    if (!parsedBody) return json({ error: UNREADABLE_BODY }, 400);
    const body = parsedBody as LooseBody;
    const action = typeof body.action === 'string' ? body.action : '';
    audit.request(action, body);

    // ── THE LOCK (Step 122) ────────────────────────────────────────────────
    // Closing a semester's membership fee collection locks the applications
    // received up to then (_shared/application-rounds.ts): they are read as
    // they are, and none of these actions may change one of them. Reading,
    // the documents and the move of an accepted candidate into the member
    // register (`convert-to-member`) are left as they were.
    if (['update-status', 'set-priority', 'set-evaluation-division', 'add-note', 'send-offer', 'withdraw-offer'].includes(action)) {
      const id = typeof body.id === 'string' ? body.id : '';
      if (id) {
        const { data: target } = await supabase.from('applications').select('created_at').eq('id', id).maybeSingle();
        const refusal = lockRefusal(target, await readApplicationLock(supabase));
        if (refusal) return json({ error: refusal, locked: true }, 409);
      }
    }

    // ── list ───────────────────────────────────────────────────────────────
    if (action === 'list') {
      // EVERY REVIEWER GETS THE WHOLE SEMESTER. The division filter that
      // used to be applied here is gone rather than left switched off:
      // `canSeeAllDivisions` is now true for everybody who reaches this
      // line, and a filter that can never run is a filter somebody will
      // one day believe is running.
      // Step 129: every application of every round, a thousand at a time.
      const { data, error } = await readAll((from, to) => supabase.from('applications').select('*')
        .order('created_at', { ascending: false }).order('id').range(from, to));
      if (error) throw error;
      // note counts
      const ids = (data || []).map((a: any) => a.id);
      const counts: Record<string, number> = {};
      if (ids.length) {
        const notes = await byApplication(ids, (part) => supabase.from('application_notes').select('application_id').in('application_id', part));
        for (const n of notes) counts[n.application_id] = (counts[n.application_id] || 0) + 1;
      }
      // THE PRIORITY MARKER LIVES IN ITS OWN TABLE, so that a candidate,
      // who may read their own application row in full, cannot read a
      // reviewers' judgement about themselves along with it. It is merged
      // here as a plain boolean, so the workspace receives the shape it
      // has always received.
      const flagged = new Set<string>();
      if (ids.length) {
        const prios = await byApplication(ids, (part) => supabase.from('application_priorities')
          .select('application_id').in('application_id', part));
        for (const p of prios) flagged.add(p.application_id);
      }
      // Step 97: the one-association declaration signed with an offer, so
      // Offers can show it as signed or missing (`declaration_asked`, on the
      // application, says whether it was asked when they joined). Read as an
      // addition: before the Step 97 migration the table is absent, the
      // read fails quietly and every row simply carries `null`.
      const declared: Record<string, { signed_at: string }> = {};
      if (ids.length) {
        const decl = await byApplication(ids, (part) => supabase.from('signed_documents')
          .select('application_id, signed_at').eq('kind', 'one_association').in('application_id', part));
        for (const d of decl) if (d.application_id) declared[d.application_id] = { signed_at: d.signed_at };
      }
      // Step 122: the lock, and each applicant's other applications (the
      // same email, Bocconi ID or account, in any round still kept).
      const collections = await readClosedCollections(supabase);
      const lock = applicationLock(collections);
      const history = applicationHistory(data || []);
      let archived = new Map<string, ArchiveMatch[]>();
      try {
        archived = archiveMatches(data || [], await readArchiveIdentities(supabase));
      } catch (e) { console.error('reading the earlier rounds failed', e); }
      // Step 128: an application received without a session whose account
      // has not confirmed its address yet is marked Not confirmed (the
      // President's decision on the security review's S-12).
      const unconfirmed = new Set<string>();
      if (ids.length) {
        try {
          const { data: open, error: openErr } = await supabase.rpc('applications_unconfirmed', { p_ids: ids });
          if (openErr) throw openErr;
          for (const x of (open || []) as unknown[]) {
            const id = typeof x === 'string' ? x : (x as { applications_unconfirmed?: string })?.applications_unconfirmed;
            if (id) unconfirmed.add(id);
          }
        } catch (e) { console.error('reading the unconfirmed accounts failed', e); }
      }
      const codes = new Map<string, string>();
      if (showCode && ids.length) {
        for (const c of await byApplication(ids, (part) => supabase.from('applicant_codes').select('application_id, code').in('application_id', part))) {
          codes.set(c.application_id, c.code);
        }
      }
      return json({
        applications: (data || []).map((a: any) => ({
          ...a, note_count: counts[a.id] || 0, priority: flagged.has(a.id), declaration: declared[a.id] ?? null,
          locked: isApplicationLocked(a.created_at, lock),
          earlier_ids: history.get(a.id)?.earlier ?? [], later_ids: history.get(a.id)?.later ?? [],
          archive_earlier: archived.get(a.id) ?? [],
          applicant_code: codes.get(a.id) ?? null,
          unconfirmed: unconfirmed.has(a.id),
        })),
        lock,
        collections: collections.map((c) => ({ semester_label: c.semester_label, closed: c.closed, closed_at: c.closed_at })),
      });
    }

    // ── get (single + notes) ────────────────────────────────────────────────
    if (action === 'get') {
      const { data: app } = await supabase.from('applications').select('*').eq('id', body.id).maybeSingle();
      if (!app || !inScope(app)) return json({ error: 'Not found' }, 404);
      const { data: notes } = await supabase.from('application_notes')
        .select('*').eq('application_id', app.id).order('created_at', { ascending: true });

      // =====================================================================
      // WHAT THIS CANDIDATE HAS BEEN SENT, AND WHEN.
      // ---------------------------------------------------------------------
      // Every automatic email the association sends is already recorded in
      // `email_send_log`, but only in aggregate, on a Settings page a
      // reviewer has no reason to open and no way to narrow to one person.
      // So the question a reviewer actually asks - "have we written to
      // them, when, and did it arrive?" - had no answer anywhere, and a
      // silent candidate looked the same whether they had been invited
      // three days ago or never written to at all.
      //
      // THE STATUS IS HALF THE POINT. An address that bounced or was
      // suppressed explains a silence completely, and until now nothing in
      // the recruiting pages could say so.
      //
      // Matched on the address, because that is what the log records: the
      // emails are enqueued by database functions that know the recipient
      // and not the application. `ilike` rather than `eq` because a
      // candidate types their own address on the public form and the case
      // they typed is not necessarily the case anything else used.
      //
      // The log is optional infrastructure - `admin-auto-emails` guards its
      // own read of it the same way - so a failure here costs the email
      // table and never the candidate.
      // =====================================================================
      let emails: unknown[] = [];
      try {
        const { data: sent } = await supabase.from('email_send_log')
          .select('id, template_name, status, error_message, created_at')
          .ilike('recipient_email', app.email)
          .order('created_at', { ascending: false })
          .limit(100);
        // The log stores the template KEY. A reviewer should read the name
        // the Automatic Emails page shows, so the keys are resolved here,
        // once, and the key is kept beside it for anyone who needs it.
        const keys = Array.from(new Set((sent || []).map((r: any) => r.template_name).filter(Boolean)));
        const labels: Record<string, string> = {};
        if (keys.length) {
          const { data: tpl } = await supabase.from('auto_email_templates').select('key, name').in('key', keys);
          for (const t of tpl || []) labels[t.key] = t.name;
        }
        emails = (sent || []).map((r: any) => ({ ...r, template_label: labels[r.template_name] || null }));
      } catch (e) { console.error('reading the candidate email log failed', e); }

      // The marker, read from its own table and handed over as the field
      // the workspace expects. See the `list` action above for why it is
      // not a column on the application itself.
      const { data: prio } = await supabase.from('application_priorities')
        .select('application_id').eq('application_id', app.id).maybeSingle();

      // Step 122: whether it is locked, and the same applicant's other
      // applications, read in full from the table so the window has them
      // even before the list has.
      const lock = await readApplicationLock(supabase);
      let history: unknown[] = [];
      try {
        const { data: everyone } = await readAll((from, to) => supabase.from('applications')
          .select('id, email, bocconi_id, user_id, created_at, semester_label, status, first_choice, second_choice, evaluation_division, interview_division')
          .order('id').range(from, to));
        const linked = applicationHistory(everyone || []).get(app.id);
        const byId = new Map((everyone || []).map((r: any) => [r.id, r]));
        const pick = (id: string, when: 'earlier' | 'later') => {
          const r: any = byId.get(id);
          return r ? {
            id: r.id, when, created_at: r.created_at, round: roundOf(r.created_at).label, semester_label: r.semester_label, status: r.status,
            first_choice: r.first_choice, second_choice: r.second_choice, evaluation_division: r.evaluation_division, interview_division: r.interview_division,
          } : null;
        };
        history = [...(linked?.earlier ?? []).map((id) => pick(id, 'earlier')), ...(linked?.later ?? []).map((id) => pick(id, 'later'))].filter(Boolean);
      } catch (e) { console.error('reading the earlier applications failed', e); }
      let archiveHistory: ArchiveMatch[] = [];
      try {
        archiveHistory = archiveMatches([app], await readArchiveIdentities(supabase)).get(app.id) ?? [];
      } catch (e) { console.error('reading the earlier rounds failed', e); }

      let applicantCode: string | null = null;
      if (showCode) {
        try {
          const { data: c } = await supabase.from('applicant_codes').select('code').eq('application_id', app.id).maybeSingle();
          applicantCode = c?.code ?? null;
        } catch (e) { console.error('reading the applicant code failed', e); }
      }
      // Step 128: Not confirmed, as in the list.
      let unconfirmed = false;
      if (app.user_id) {
        try {
          const { data: open } = await supabase.rpc('applications_unconfirmed', { p_ids: [app.id] });
          unconfirmed = Array.isArray(open) && open.length > 0;
        } catch (e) { console.error('reading the unconfirmed account failed', e); }
      }
      return json({
        application: { ...app, priority: !!prio, locked: isApplicationLocked(app.created_at, lock), applicant_code: applicantCode, unconfirmed },
        notes: notes || [], emails, lock, history, archive_history: archiveHistory,
      });
    }

    // ── sign-url (preview/download a document) ───────────────────────────────
    if (action === 'sign-url') {
      const { data: app } = await supabase.from('applications').select('*').eq('id', body.id).maybeSingle();
      if (!app || !inScope(app)) return json({ error: 'Not found' }, 404);
      const path = body.kind === 'answer' ? app.answer_path : app.cv_path;
      if (!path) return json({ error: 'Document not available' }, 404);

      // Opening the CV for the first time advances the status (report 10.3).
      if (body.kind === 'cv' && !app.cv_viewed_at) {
        await supabase.from('applications').update({
          cv_viewed_at: new Date().toISOString(), cv_viewed_by: user.id,
          status: app.status === 'received' ? 'cv_opened' : app.status,
        }).eq('id', app.id);
      }

      const opts = body.mode === 'download'
        ? { download: `${app.surname}_${app.first_name}_${body.kind}.pdf` }
        : undefined;
      const { data: signed, error } = await supabase.storage.from('applications').createSignedUrl(path, 300, opts);
      if (error) throw error;
      // The log says whose document, which one, and whether it was opened or saved.
      audit.subject(`${app.first_name} ${app.surname}`, app.id);
      audit.note({ document: body.kind === 'answer' ? 'answer' : 'cv', mode: body.mode === 'download' ? 'download' : 'view' });
      return json({ url: signed.signedUrl });
    }

    // ── bulk-urls (download all docs for a filtered set) ─────────────────────
    //
    // WHAT CHANGED, AND WHY IT MATTERS TO THE CLIENT.
    // Each file now also carries the applicant it belongs to (`folder`)
    // and which document it is (`kind`), and `kind: 'both'` returns the
    // CV and the written answer together. The workspace packs these into
    // a single zip, one folder per applicant when both are asked for, so
    // a reviewer gets one file to save instead of one browser tab per
    // candidate. The signed URLs are unchanged; only the shape grew, and
    // it grew by addition, so an older client still finds `name` and
    // `url` exactly where they were.
    if (action === 'bulk-urls') {
      const ids: string[] = Array.isArray(body.ids) ? body.ids : [];
      const kind = body.kind === 'answer' ? 'answer' : body.kind === 'both' ? 'both' : 'cv';
      const wanted: ('cv' | 'answer')[] = kind === 'both' ? ['cv', 'answer'] : [kind as 'cv' | 'answer'];
      const { data: apps } = await supabase.from('applications').select('*').in('id', ids);
      const out: { name: string; url: string; folder: string; kind: string }[] = [];
      for (const app of apps || []) {
        if (!inScope(app)) continue;
        // The applicant, as a person rather than as a file name: the
        // workspace uses it for the folder inside the archive.
        const person = `${app.surname ?? ''} ${app.first_name ?? ''}`.trim() || 'Applicant';
        for (const which of wanted) {
          const path = which === 'answer' ? app.answer_path : app.cv_path;
          if (!path) continue;
          const fileName = `${app.surname}_${app.first_name}_${which}.pdf`;
          const { data: signed } = await supabase.storage.from('applications')
            .createSignedUrl(path, 180, { download: fileName });
          if (signed) out.push({ name: fileName, url: signed.signedUrl, folder: person, kind: which });
        }
      }
      audit.subject(`${new Set(out.map((f) => f.folder)).size} candidates`, null);
      audit.note({ document: kind, files: out.length });
      return json({ files: out });
    }

    // ── update-status ────────────────────────────────────────────────────────
    if (action === 'update-status') {
      if (!canProgress) return json({ error: PROGRESS_DENIED }, 403);
      if (!STATUSES.includes(body.status)) return json({ error: 'Invalid status' }, 400);
      const { data: app } = await supabase.from('applications')
        .select('first_choice, second_choice, first_name, surname, email, interview_division, evaluation_division, offer_division, offer_role, status')
        .eq('id', body.id).maybeSingle();

      if (!app || !inScope(app)) return json({ error: 'Not found' }, 404);
      // Readable is not the same as movable: see `inWriteScope` above.
      if (!inWriteScope(app)) return json({ error: OUT_OF_DIVISION }, 403);

      // WITHDRAWING IS NOT A REVIEWER'S DECISION, so it is not a status a
      // reviewer may set, however this endpoint is called.
      if (body.status === WITHDRAWN) {
        return json({ error: 'Only the candidate can withdraw their own application.' }, 400);
      }
      // The phone call moves itself: an invitation is sent, a slot booked,
      // an outcome recorded, all in Recruiting, Phone Calls.
      if (CALL_STAGES.includes(body.status)) {
        return json({ error: 'The phone call stages are set in Recruiting, Phone Calls, by inviting the candidate and recording the outcome of the call.' }, 400);
      }
      // And a candidacy the candidate has stopped is not one to carry on
      // progressing. The forward-only rule below would already refuse it,
      // since `withdrawn` is last; it is said plainly here so the reviewer
      // reads why, rather than being told they are going backwards.
      if (app.status === WITHDRAWN) {
        return json({ error: 'This candidate has withdrawn their application. Their candidacy can no longer be moved on.' }, 400);
      }

      const previousStatus = app.status as string;
      // A candidacy only ever moves FORWARD. Once a stage is reached it can
      // never be taken back; the only sanctioned way to redo the interview
      // stage is the explicit division-transfer process below.
      if (STATUSES.indexOf(body.status) <= STATUSES.indexOf(previousStatus)) {
        return json({
          error: 'A candidate\'s progress cannot be moved back to an earlier stage. If, after the interview, the candidate fits another division better, use "Consider for another division" instead.',
        }, 400);
      }
      const updates: Record<string, unknown> = { status: body.status };
      // WHICH DIVISION THIS CANDIDACY IS ABOUT. One answer, used for the
      // invitation, for the booking calendar and for every email below.
      let evaluation: string = evaluationOf(app);
      if (body.status === 'interview_invitation_sent') {
        // The examiner may still name the division at the moment of the
        // invitation, which is the same control as before. What has
        // changed is what it may be set to: the evaluation division is no
        // longer confined to the candidate's own two preferences, because
        // an examiner is now allowed to conclude that somebody belongs in
        // a division they never asked for. It must still be a real
        // division and still within the examiner's own scope.
        const requested = typeof body.interview_division === 'string' ? intakeOf(body.interview_division) : null;
        const isRealDivision = !!requested && EVALUATION_DIVISIONS.includes(requested);
        const withinScope = canAll || (requested ? reviewerDivisions.includes(requested) : false);
        if (requested && isRealDivision && withinScope) {
          evaluation = requested;
        } else if (!canAll && !reviewerDivisions.includes(evaluation)) {
          // A scoped reviewer inviting somebody whose evaluation sits
          // outside their divisions invites for one of their own.
          evaluation = reviewerDivisions.includes(app.first_choice) ? app.first_choice
            : (app.second_choice && reviewerDivisions.includes(app.second_choice)) ? app.second_choice
            : (reviewerDivisions[0] ?? evaluation);
        }
        // The invitation is the moment the two fields converge: the
        // division that invited is the division that is assessing.
        updates.interview_division = evaluation;
        updates.evaluation_division = evaluation;
        // When the invitation went out. The hourly deadline job reads this to
        // remind, once at 24 hours and once at 48, any candidate who has not
        // booked a slot yet. Booking moves the status on, so a booked
        // candidate is never reminded.
        updates.interview_invited_at = new Date().toISOString();
        updates.interview_reminder_sent_at = null;
        updates.interview_reminder2_sent_at = null;

        // ═══════════════════════════════════════════════════════════
        // AN INVITATION WITHOUT A SLOT TO OFFER IS NOT AN INVITATION.
        // -----------------------------------------------------------
        // The email tells the candidate to go and book a time. If the
        // inviting division has no bookable slot the candidate opens
        // the Interview Calendar, finds nothing, and has been told by
        // the association to do something the association has not made
        // possible. The stage is also one-way: it cannot be undone
        // except through the division-transfer process.
        //
        // The workspace already asks this question before showing the
        // confirmation, but a hidden control is not a rule: this
        // endpoint is reachable with a token, the answer can change
        // between the check and the send, and the client's check could
        // not see the TIME of day at all. It is enforced here, on the
        // same definition of "bookable" the booking list itself uses -
        // active, unbooked, and still to come on the association's own
        // clock. See _shared/interview-slots.ts.
        // ═══════════════════════════════════════════════════════════
        let bookable = 0;
        try {
          bookable = await countBookableSlots(supabase, evaluation);
        } catch (slotErr) {
          console.error('Could not count interview slots:', slotErr);
          return json({
            error: 'The interview slots for this division could not be checked, so the invitation was not sent. Please try again.',
          }, 503);
        }
        if (bookable === 0) {
          return json({
            error: `${INTAKE_NAME(evaluation) || evaluation} has no interview slot a candidate could book: every slot is either taken, closed or already past. Open at least one future slot in Recruiting, Interview Calendar, then invite this candidate.`,
          }, 409);
        }
      }
      const invitedDivision = evaluation;

      const { error } = await supabase.from('applications').update(updates).eq('id', body.id);
      if (error) throw error;
      audit.subject(`${app.first_name} ${app.surname}`, body.id);
      audit.note({ from: previousStatus, to: body.status });

      // Automatic emails (report item 18). The confirmation prompt is shown in
      // the workspace UI before this action is called.
      try {
        if (body.status === 'interview_invitation_sent' && previousStatus !== 'interview_invitation_sent') {
          await supabase.rpc('enqueue_app_email', {
            p_key: 'interview_invitation', p_to: app.email,
            p_vars: {
              first_name: app.first_name,
              division_name: INTAKE_NAME(invitedDivision),
              division_slug: invitedDivision || '',
              // The "how to prepare" sentence, written for the intake: the
              // research divisions keep their reports link word for word,
              // and the joint intake is no longer sent to a page that does
              // not exist. See _shared/recruiting.ts.
              division_reading: divisionReading(invitedDivision),
              status_url: STATUS_URL,
              // The booking window, as the two reminders write it (Step 96):
              // three days from the invitation, on Rome's clock.
              book_by: romeStamp12(new Date(Date.parse(String(updates.interview_invited_at || new Date().toISOString())) + 72 * 3600 * 1000)),
            },
          });
        } else if (body.status === 'rejected' && previousStatus !== 'rejected') {
          const afterInterview = INTERVIEW_STAGES.includes(previousStatus) || !!app.interview_division;
          await supabase.rpc('enqueue_app_email', {
            p_key: afterInterview ? 'rejection_post_interview' : 'rejection_pre_interview',
            p_to: app.email,
            p_vars: {
              first_name: app.first_name,
              division_name: INTAKE_NAME(evaluation),
            },
          });
        } else if (body.status === 'offer_accepted' && previousStatus !== 'offer_accepted') {
          await supabase.rpc('enqueue_app_email', {
            p_key: 'acceptance_received', p_to: app.email,
            p_vars: {
              first_name: app.first_name,
              division_name: app.offer_division ? PLACEMENT_NAME(app.offer_division) : INTAKE_NAME(evaluation),
              status_url: STATUS_URL,
            },
          });
        }
      } catch (e) { console.error('status email enqueue failed', e); }

      // Staff notice: an acceptance recorded here is news for the heads of the
      // division and for the President in office.
      if (body.status === 'offer_accepted' && previousStatus !== 'offer_accepted') {
        try {
          const offerDivision = (app.offer_division || evaluation) as string;
          await notifyStaff(
            supabase, 'staff_offer_accepted',
            await divisionHeadsAndPresident(supabase, offerDivision),
            {
              candidate_name: `${app.first_name} ${app.surname}`,
              division_name: PLACEMENT_NAME(offerDivision) || offerDivision || '',
              offer_role: roleLabel(app.offer_role),
            },
            `${body.id}:offer_accepted`,
          );
        } catch (e) { console.error('staff acceptance notice failed', e); }
      }

      return json({ success: true });

    }

    // ── reject-remaining (Step 110) ─────────────────────────────────────────
    // =====================================================================
    // REJECT EVERY CANDIDATE STILL WAITING, ONCE APPLICATIONS HAVE CLOSED.
    // ---------------------------------------------------------------------
    // At the end of a round the candidates nobody progressed were rejected
    // one by one. This rejects, in one act, every candidate of the current
    // round still waiting for a decision, for one division (the one
    // assessing them) or for all of them, and sends each the rejection
    // email the single reject sends (before or after the interview, as
    // their path was). Three rules, all checked here:
    //   * only the President, the Vice-President or the association
    //     account, even for one division;
    //   * only once that division (or the whole round) has closed: the
    //     round's end has passed, or the division stopped taking
    //     applications early;
    //   * never a candidate with an appointment still standing (an
    //     interview or a phone call booked or offered), an offer, or a
    //     decision already taken: those are answered one by one.
    // =====================================================================
    if (action === 'reject-remaining') {
      const presidency = isAdminEmail || roleNames.some((r) => r === 'president' || r === 'vice_president');
      if (!presidency) return json({ error: 'Rejecting the remaining candidates is reserved for the President and the Vice-President.' }, 403);
      const division = typeof body.division === 'string' ? body.division : '';
      const all = division === 'all';
      if (!all && !EVALUATION_DIVISIONS.includes(division)) return json({ error: 'Choose a division, or every division.' }, 400);

      const { data: settings } = await supabase.from('application_settings')
        .select('semester_label, start_date, end_date, closed_divisions').limit(1).maybeSingle();
      const round = (settings?.semester_label as string | undefined) ?? '';
      if (!round) return json({ error: 'There is no recruiting round to close.' }, 409);
      const end = settings?.end_date ? Date.parse(settings.end_date as string) : NaN;
      const roundOver = !settings?.start_date || !settings?.end_date || Number.isNaN(end) || Date.now() > end;
      const closedEarly = new Set(((settings?.closed_divisions ?? []) as string[]).map((d) => intakeOf(d)));
      const closed = roundOver || (all ? EVALUATION_DIVISIONS.every((d) => closedEarly.has(d)) : closedEarly.has(division));
      if (!closed) {
        return json({ error: all
          ? 'Applications are still open. Every remaining candidate can be rejected once the round has closed.'
          : `${INTAKE_NAME(division) || division} is still taking applications. Its remaining candidates can be rejected once it has closed.` }, 409);
      }

      // Waiting for a decision, with nothing standing: no slot booked or
      // offered, no call, no offer, nothing decided.
      const WAITING = ['received', 'cv_opened', 'under_review', 'on_hold_pre_interview', 'to_be_contacted',
        'interview_invitation_sent', 'interview_completed', 'on_hold_post_interview', 'plausible_offer', 'to_be_rejected', 'call_on_hold'];
      const STANDING = ['waiting_interview_confirmation', 'interview_confirmed', 'call_invitation_sent', 'call_confirmed'];
      const { data: rows, error: listErr } = await supabase.from('applications')
        .select('id, first_name, surname, email, status, first_choice, second_choice, evaluation_division, interview_division, created_at')
        .eq('semester_label', round).in('status', [...WAITING, ...STANDING]);
      if (listErr) throw listErr;
      type Waiting = { id: string; first_name: string; surname: string; email: string; status: string; first_choice: string; second_choice: string | null; evaluation_division: string | null; interview_division: string | null; created_at: string };
      // Step 122: a locked application is kept as it is, so it is left alone.
      const lock = await readApplicationLock(supabase);
      const inDivision = ((rows || []) as Waiting[]).filter((a) => (all || evaluationOf(a) === division) && !isApplicationLocked(a.created_at, lock));
      const standing = inDivision.filter((a) => STANDING.includes(a.status));
      const toReject = inDivision.filter((a) => WAITING.includes(a.status));

      const rejected: string[] = [];
      for (const a of toReject) {
        // Only if it is still where it was read: a candidate moved on a
        // moment ago is left alone.
        const { data: done, error: upErr } = await supabase.from('applications')
          .update({ status: 'rejected' }).eq('id', a.id).eq('status', a.status).select('id');
        if (upErr || !done?.length) continue;
        rejected.push(`${a.first_name} ${a.surname}`);
        try {
          const afterInterview = INTERVIEW_STAGES.includes(a.status) || !!a.interview_division;
          await supabase.rpc('enqueue_app_email', {
            p_key: afterInterview ? 'rejection_post_interview' : 'rejection_pre_interview',
            p_to: a.email,
            p_vars: { first_name: a.first_name, division_name: INTAKE_NAME(evaluationOf(a)) },
          });
        } catch (e) { console.error('rejection email enqueue failed', e); }
      }
      const scope = all ? 'every division' : (INTAKE_NAME(division) || division);
      audit.subject(`${rejected.length} remaining ${rejected.length === 1 ? 'candidate' : 'candidates'}, ${scope}, ${round}`, null);
      audit.note({ division: all ? 'all' : division, round, rejected, kept_with_an_appointment: standing.map((a) => `${a.first_name} ${a.surname}`) });
      return json({ success: true, rejected: rejected.length, kept: standing.map((a) => ({ name: `${a.first_name} ${a.surname}`, status: a.status })) });
    }

    // ── set-evaluation-division ──────────────────────────────────────────────
    // =====================================================================
    // MOVING A CANDIDACY TO A DIFFERENT DIVISION.
    // ---------------------------------------------------------------------
    // The one sanctioned exception to forward-only progress, and the only
    // way a candidacy ever revisits an earlier stage. It replaces the old
    // `transfer-division`, which could only run after the interview and
    // only between the five research divisions; both limits were wrong.
    // An examiner reading a CV can already see that somebody belongs in
    // Operations, and having to interview them for the wrong division
    // first, in order to be allowed to say so, helped nobody.
    //
    // What happens, and why each part is here:
    //
    //   · the candidacy RETURNS TO "To be invited", because it is starting
    //     again with a different set of examiners. A candidate who had
    //     been invited, or interviewed, by the old division has not been
    //     invited or interviewed by the new one.
    //   · `interview_division` is CLEARED, so the applicant's own
    //     workspace stops offering the old division's calendar, and any
    //     booking they held is released rather than left occupying a slot
    //     the old division could give to somebody else.
    //   · `evaluation_division_previous` remembers where they came from,
    //     which is what caps this at TWO PROCESSES: once it is set, the
    //     only move on offer is back.
    //
    // The candidate is notified of the new evaluation division; a later
    // interview invitation is still sent by `update-status` in the usual way.
    // =====================================================================
    if (action === 'set-priority') {
      // =====================================================================
      // PRIORITY IS A MARKER, NOT A STAGE.
      // ---------------------------------------------------------------------
      // It says "look at this one first" and nothing else: it does not move
      // the candidacy, does not touch the status, and sends no email. So it
      // is deliberately NOT held to `inWriteScope`, for the same reason
      // reassignment is not: the person who notices a candidate worth
      // prioritising is often not in the division currently holding them,
      // and a head who could see the whole intake but only flag their own
      // share could not do the one thing the marker is for.
      //
      // `canProgress` is exactly the set the workspace offers the toggle to
      // (President, Admin, Vice President, Head of Asset Management and the
      // Heads of Division), and this is the enforcement: the control is
      // hidden for everybody else, and a hidden control is not a permission.
      // =====================================================================
      if (!canProgress) return json({ error: PROGRESS_DENIED }, 403);
      if (typeof body.priority !== 'boolean') {
        return json({ error: 'Priority must be on or off.' }, 400);
      }
      const next = body.priority as boolean;

      const { data: app } = await supabase.from('applications')
        .select('id, first_choice, second_choice, first_name, surname, evaluation_division')
        .eq('id', body.id).maybeSingle();
      if (!app || !inScope(app)) return json({ error: 'Not found' }, 404);

      const { data: existing } = await supabase.from('application_priorities')
        .select('application_id').eq('application_id', app.id).maybeSingle();
      const current = !!existing;

      // Already in the requested state: nothing to write, nothing to log.
      if (current === next) return json({ success: true, priority: next });

      // A ROW IS THE FLAG. Setting it records who and when; clearing it
      // removes the row, so "off" leaves nothing behind to misread.
      const { error } = next
        ? await supabase.from('application_priorities')
            .upsert({ application_id: app.id, set_by: user.id, set_at: new Date().toISOString() },
                    { onConflict: 'application_id' })
        : await supabase.from('application_priorities')
            .delete().eq('application_id', app.id);
      if (error) throw error;

      audit.subject(`${app.first_name} ${app.surname}`, app.id);
      audit.note({ event: 'priority_change', priority: next });

      return json({ success: true, priority: next });
    }

    if (action === 'set-evaluation-division') {
      // =====================================================================
      // WHOEVER MAY MOVE A CANDIDACY MAY MOVE ANY CANDIDACY.
      // ---------------------------------------------------------------------
      // `canProgress` is already the right set of people and nobody else:
      // the President and the Admin, the Vice President and the Head of
      // Asset Management, and the Heads of Division. Those are the roles
      // the access matrix grants 'manage' on this page, and every other
      // reviewer is excluded a line above.
      //
      // What used to be checked as well was whether the CANDIDATE belonged
      // to the caller's division, and that was the wrong question for this
      // action in particular. Reassignment exists precisely because a
      // candidate is in the wrong place: the person who notices is, by
      // definition, usually not the division holding them. A head who could
      // see the whole intake but could only reassign their own share could
      // take somebody out of their division and never bring anybody in.
      //
      // THE REST OF THE PROCESS IS UNCHANGED. Advancing, inviting and
      // rejecting still belong to the assessing division (`inWriteScope` on
      // `update-status`), the two-process cap below still holds, and the
      // move is still recorded in the activity log with both divisions.
      // =====================================================================
      if (!canProgress) return json({ error: PROGRESS_DENIED }, 403);
      const target = typeof body.division === 'string' ? intakeOf(body.division) : null;
      if (!target || !EVALUATION_DIVISIONS.includes(target)) {
        return json({ error: 'Choose a valid division to evaluate this candidate for.' }, 400);
      }
      const { data: app } = await supabase.from('applications')
        .select('id, first_choice, second_choice, first_name, surname, email, interview_division, evaluation_division, evaluation_division_previous, status, user_id, call_invited_at')
        .eq('id', body.id).maybeSingle();
      if (!app || !inScope(app)) return json({ error: 'Not found' }, 404);

      // An outcome the candidate has already been told about, or acted on,
      // is not something to reopen from here.
      if (app.status === WITHDRAWN) {
        return json({ error: 'This candidate has withdrawn their application, so it cannot be considered for another division.' }, 400);
      }
      if (['offer_accepted', 'offer_declined', 'joined'].includes(app.status)) {
        return json({ error: 'This candidacy has reached its final outcome and its division can no longer be changed.' }, 400);
      }

      const current = evaluationOf(app);
      if (target === current) return json({ error: 'This candidate is already being evaluated for this division.' }, 400);

      // THE TWO-PROCESS CAP. Once a candidacy has been moved once, the
      // pair of divisions is fixed and the only move left is between them.
      const previous = intakeOf(app.evaluation_division_previous as string | null) || null;
      if (previous && target !== previous) {
        return json({
          error: `This candidate has already been moved once. They can only be evaluated for ${INTAKE_NAME(current)} or ${INTAKE_NAME(previous)}; a candidacy is never opened in a third division.`,
        }, 400);
      }

      const { error } = await supabase.from('applications')
        .update({
          evaluation_division: target,
          evaluation_division_previous: current,
          // Starting again with new examiners: the invitation and the
          // stage that followed it belonged to the old division. The count
          // of slots taken goes with them: a candidate handed to another
          // division has not used up a change of THEIR time.
          interview_division: null,
          interview_bookings_made: 0,
          // The phone call (Step 97) belonged to the old selection too: the
          // candidate's Phone Call page goes, and a new call follows the new
          // interview. A call still to come is released by the database
          // (release_call_booking_on_exit).
          ...(app.call_invited_at ? {
            call_invited_at: null, call_invited_by: null, call_reminder_sent_at: null, call_bookings_made: 0,
            call_outcome: null, call_outcome_at: null, call_outcome_by: null,
          } : {}),
          status: STATUSES.indexOf(app.status) > STATUSES.indexOf(REEVALUATION_STATUS)
            ? REEVALUATION_STATUS
            : app.status,
        })
        .eq('id', app.id);
      if (error) throw error;

      // Release any interview slot held for the division they are leaving,
      // so it goes back to that division rather than being held by a
      // candidate who is no longer theirs to interview. Freeing the slot
      // itself is the `interview_booking_delete` trigger's job, so the
      // booking is simply deleted and the slot follows.
      try {
        await supabase.from('interview_bookings').delete().eq('application_id', app.id);
      } catch (e) { console.error('releasing the old interview booking failed', e); }

      audit.subject(`${app.first_name} ${app.surname}`, app.id);
      audit.note({ event: 'evaluation_division_change', from: current, to: target, previous_status: app.status });

      // Notify the candidate only after the evaluation move has succeeded.
      try {
        const { error: mailError } = await supabase.rpc('enqueue_app_email', {
          p_key: 'division_reassignment',
          p_to: app.email,
          p_vars: {
            first_name: app.first_name,
            from_division: INTAKE_NAME(current),
            to_division: INTAKE_NAME(target),
          },
        });
        if (mailError) console.error('division reassignment email enqueue failed', mailError);
      } catch (e) { console.error('division reassignment email enqueue failed', e); }

      return json({ success: true, evaluation_division: target, evaluation_division_previous: current });
    }

    // ── add-note ───────────────────────────────────────────────────────────
    if (action === 'add-note') {
      // `body.body?.trim()` called a string method on whatever arrived; a
      // note that is not text is now simply an empty note.
      const noteText = typeof body.body === 'string' ? body.body.trim() : '';
      if (!noteText) return json({ error: 'Empty note' }, 400);
      // `evaluation_division` belongs in this select as much as the two
      // preferences do: a reviewer handed a candidate who named neither of
      // their divisions could open that candidate and then be refused when
      // they tried to write the note they had opened them to write.
      const { data: app } = await supabase.from('applications').select('first_choice, second_choice, evaluation_division').eq('id', body.id).maybeSingle();
      if (!app || !inScope(app)) return json({ error: 'Not found' }, 404);
      // Step 128: the note is signed with the register's name (_shared/display-name.ts).
      const { error } = await supabase.from('application_notes').insert({
        application_id: body.id, author_id: user.id,
        author_name: await actorName(supabase, user), body: noteText,
      });
      if (error) throw error;
      return json({ success: true });
    }

    // ── set-question (division head edits their division's question) ─────────
    if (action === 'set-question') {
      // UNCHANGED IN WHO MAY DO IT. The written questions belong to the
      // research divisions; the joint intake asks none, and the Heads who
      // run it now review candidates without being given this page (the
      // matrix grants them no 'applications-form'). So the scope here is
      // the reviewer roles as they were before the joint intake joined
      // them, read straight from the role rows.
      const questionDivisions = roles
        .filter((r) => ['head_of_division', 'team_leader', 'portfolio_manager'].includes(r.role) && r.division)
        .map((r) => r.division as string);
      const division = typeof body.division === 'string' ? body.division : '';
      if (!EVALUATION_DIVISIONS.includes(division)) return json({ error: 'Choose a division.' }, 400);
      if (!canAll && !questionDivisions.includes(division)) return json({ error: 'Out of scope' }, 403);
      // Questions freeze while applications are open: from the scheduled
      // opening until the close no question can change, so every applicant
      // answers the same question.
      const { data: aset } = await supabase.from('application_settings')
        .select('start_date, end_date').limit(1).maybeSingle();
      if (aset?.start_date && aset?.end_date) {
        const now = Date.now();
        const openFrom = new Date(aset.start_date).getTime();
        const openTo = new Date(aset.end_date).getTime();
        if (now >= openFrom && now <= openTo) {
          return json({ error: 'Questions are locked while applications are open. They can be edited again once the application window closes.' }, 403);
        }
      }
      const { error } = await supabase.from('application_questions')
        .upsert({ division, question: typeof body.question === 'string' ? body.question : '', updated_at: new Date().toISOString(), updated_by: user.id });
      if (error) throw error;
      return json({ success: true });
    }

    // ── send-offer (New Joiners): extend an offer to join with a 3-day window ─
    if (action === 'send-offer') {
      if (!canOffer) return json({ error: OFFER_DENIED }, 403);
      if (!canAll && reviewerDivisions.length === 0) return json({ error: 'Access denied' }, 403);
      const { data: app } = await supabase.from('applications').select('*').eq('id', body.id).maybeSingle();
      if (!app || !inScope(app)) return json({ error: 'Not found' }, 404);
      // A place cannot be offered to somebody who has stopped applying.
      if (app.status === WITHDRAWN) {
        return json({ error: 'This candidate has withdrawn their application, so no offer can be sent to them.' }, 400);
      }
      const role = body.role as string;
      const division = body.division as string;
      if (!role || !division) return json({ error: 'Role and division are required' }, 400);
      const pairError = joinRoleDivisionError(role, division);
      if (pairError) return json({ error: pairError }, 400);
      if (!canAll && !reviewerDivisions.includes(division)) return json({ error: 'You can only offer your own division' }, 403);

      const now = new Date();
      const deadline = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
      const { error } = await supabase.from('applications').update({
        status: 'accepted',
        offer_sent_at: now.toISOString(),
        offer_deadline: deadline.toISOString(),
        offer_reminder_sent_at: null,
        offer_role: role,
        offer_division: division,
        offer_fee_due: body.fee_due !== false,
        // An offer sent again after a withdrawal is a live offer: the
        // withdrawal mark goes. Only written when there is one, so this
        // update never names a column an older database does not have.
        ...(app.offer_withdrawn_at ? { offer_withdrawn_at: null, offer_withdrawn_by: null } : {}),
      }).eq('id', app.id);
      if (error) throw error;

      // The deadline is 72 hours from the moment the offer is sent, so the
      // label carries the time as well: "5 Sep 2026, 6:40 pm CEST" reads as
      // an hour-precise cut-off, where a bare date does not. Written as the
      // reminder and the expiry email write it (public.rome_stamp12).
      const deadlineLabel = romeStamp12(deadline);
      // The signature names the sitting President. The placeholder was never
      // filled by anything, so candidates received the literal token.
      let presidentName = 'The President';
      try {
        // The website admin account also carries the president role and must
        // never be named in a candidate-facing signature.
        const { data: pres } = await supabase.from('members')
          .select('first_name, surname, email').eq('role', 'president')
          .eq('membership_status', 'active');
        const real = (pres || []).find((m: any) => (m.email || '').toLowerCase() !== 'as.minerva@unibocconi.it');
        if (real) presidentName = `${real.first_name} ${real.surname}`.trim();
      } catch (e) { console.error('president lookup failed', e); }
      try {
        await supabase.rpc('enqueue_app_email', {
          p_key: 'offer_to_join', p_to: app.email,
          p_vars: {
            first_name: app.first_name,
            division_name: PLACEMENT_NAME(division),
            acceptance_deadline: deadlineLabel,
            status_url: STATUS_URL,
            deadline: deadlineLabel,
            president_name: presidentName,
          },
        });
      } catch (e) { console.error('offer email enqueue failed', e); }

      // Staff notice: the heads of the division and the President in office are
      // told an offer has gone out, with the role and the reply-by moment.
      try {
        await notifyStaff(
          supabase, 'staff_offer_sent',
          await divisionHeadsAndPresident(supabase, division),
          {
            candidate_name: `${app.first_name} ${app.surname}`,
            division_name: PLACEMENT_NAME(division) || division,
            offer_role: roleLabel(role),
            offer_deadline: deadlineLabel,
          },
          `${app.id}:offer_sent`,
        );
      } catch (e) { console.error('staff offer notice failed', e); }
      return json({ success: true });

    }

    // =====================================================================
    // ── withdraw-offer ─────────────────────────────────────────────────────
    // An offer can be withdrawn while it is still open: the candidate was
    // selected ("accepted") and has not answered. The candidacy moves to
    // "rejected", the withdrawal is recorded, and the candidate is told:
    //
    //   - offer already sent: the "Offer withdrawn" email, which says the
    //     offer they received is withdrawn;
    //   - offer never sent: the usual post-interview rejection, since the
    //     candidate never learnt of an offer and must not learn of one now.
    //
    // Same permission as sending an offer. An answered offer (accepted by
    // the candidate, declined or expired, or a joiner) is not withdrawn
    // here: an acceptance has already made them a member.
    // =====================================================================
    if (action === 'withdraw-offer') {
      if (!canOffer) return json({ error: 'Withdrawing an offer is reserved for the President and the Admin.' }, 403);
      if (!canAll && reviewerDivisions.length === 0) return json({ error: 'Access denied' }, 403);
      const { data: app } = await supabase.from('applications').select('*').eq('id', body.id).maybeSingle();
      if (!app || !inScope(app)) return json({ error: 'Not found' }, 404);
      if (app.status !== 'accepted') {
        const why: Record<string, string> = {
          offer_accepted: 'The candidate has already accepted this offer, so it can no longer be withdrawn here.',
          joined: 'This candidate has already joined the association.',
          offer_declined: 'This offer was declined or has expired, so there is nothing to withdraw.',
          rejected: 'This candidacy is already closed.',
          withdrawn: 'The candidate has withdrawn their application.',
        };
        return json({ error: why[app.status] || 'Only an offer that is ready or awaiting a reply can be withdrawn.' }, 400);
      }
      const division = (app.offer_division || evaluationOf(app)) as string;
      if (!canAll && !reviewerDivisions.includes(division)) return json({ error: 'You can only withdraw offers of your own division' }, 403);

      const wasSent = !!app.offer_sent_at;
      // Conditional on the status still being "accepted", so an offer the
      // candidate accepts in the same moment is not withdrawn behind them.
      const { data: changed, error } = await supabase.from('applications').update({
        status: 'rejected',
        offer_withdrawn_at: new Date().toISOString(),
        offer_withdrawn_by: user.id,
        offer_deadline: null,
      }).eq('id', app.id).eq('status', 'accepted').select('id');
      if (error) throw error;
      if (!changed || changed.length === 0) {
        return json({ error: 'The offer changed while you were withdrawing it. Reload the page to see its current state.' }, 409);
      }

      try {
        if (wasSent) {
          await supabase.rpc('enqueue_app_email', {
            p_key: 'offer_withdrawn', p_to: app.email,
            p_vars: {
              first_name: app.first_name,
              division_name: app.offer_division ? PLACEMENT_NAME(app.offer_division) : INTAKE_NAME(evaluationOf(app)),
            },
          });
        } else {
          await supabase.rpc('enqueue_app_email', {
            p_key: 'rejection_post_interview', p_to: app.email,
            p_vars: { first_name: app.first_name, division_name: INTAKE_NAME(evaluationOf(app)) },
          });
        }
      } catch (e) { console.error('withdrawal email enqueue failed', e); }

      return json({ success: true, email: wasSent ? 'offer_withdrawn' : 'rejection_post_interview' });
    }

    // ── convert-to-member (New Joiners, report 10.5) ─────────────────────────
    if (action === 'convert-to-member') {
      if (!canOffer) return json({ error: OFFER_DENIED }, 403);
      if (!canAll && reviewerDivisions.length === 0) return json({ error: 'Access denied' }, 403);
      const { data: app } = await supabase.from('applications').select('*').eq('id', body.id).maybeSingle();
      if (!app || !inScope(app)) return json({ error: 'Not found' }, 404);
      // Converting completes the same act as sending the offer, so it is
      // held to the same rule.
      if (app.status === WITHDRAWN) {
        return json({ error: 'This candidate has withdrawn their application, so they cannot be added as a member from here.' }, 400);
      }
      const role = body.role as string;
      const division = body.division as string;
      if (!role || !division) return json({ error: 'Role and division are required' }, 400);
      const pairError = joinRoleDivisionError(role, division);
      if (pairError) return json({ error: pairError }, 400);
      if (!canAll && !reviewerDivisions.includes(division)) return json({ error: 'You can only assign your own division' }, 403);

      // Create / update the member record linked to the applicant's account.
      const memberPayload = {
        user_id: app.user_id, first_name: app.first_name, surname: app.surname,
        email: app.email, phone: app.phone, linkedin_url: app.linkedin_url,
        division, role, account_status: 'approved', membership_status: 'active',
        fee_status: body.fee_due === false ? 'exempt' : 'unpaid',
        is_public: PUBLIC_ROLES.has(role),
      };
      const { data: existingMember } = await supabase.from('members').select('id').eq('user_id', app.user_id).maybeSingle();
      if (existingMember) {
        await supabase.from('members').update(memberPayload).eq('id', existingMember.id);
      } else {
        await supabase.from('members').insert(memberPayload);
      }

      // Promote the account from candidate to the assigned role.
      if (app.user_id) {
        await supabase.from('user_roles').delete().eq('user_id', app.user_id);
        await supabase.from('user_roles').insert({ user_id: app.user_id, role, division });
      }
      // Converted by hand while the declaration is asked at offers (Step 97):
      // they joined without signing it, so Offers shows it as missing and it
      // can be collected with the semester commitment.
      const declarationAsked = await declarationRequired(supabase, 'offer');
      await supabase.from('applications').update({ status: 'joined', ...(declarationAsked ? { declaration_asked: true } : {}) }).eq('id', app.id);

      // Welcome / "offer accepted" email: the candidate joins as an analyst and
      // is prompted to complete their member profile (report item 18.6).
      try {
        await supabase.rpc('enqueue_app_email', {
          p_key: 'acceptance_received', p_to: app.email,
          p_vars: {
            first_name: app.first_name,
            division_name: app.offer_division ? PLACEMENT_NAME(app.offer_division) : INTAKE_NAME(app.interview_division || app.first_choice),
            status_url: STATUS_URL,
          },
        });
      } catch (e) { console.error('welcome email enqueue failed', e); }

      // Staff notice: converting a candidate by hand is an acceptance too.
      try {
        const joinDivision = division;
        await notifyStaff(
          supabase, 'staff_offer_accepted',
          await divisionHeadsAndPresident(supabase, joinDivision),
          {
            candidate_name: `${app.first_name} ${app.surname}`,
            division_name: PLACEMENT_NAME(joinDivision) || joinDivision,
            offer_role: roleLabel(role),
          },
          `${app.id}:offer_accepted`,
        );
      } catch (e) { console.error('staff acceptance notice failed', e); }

      return json({ success: true });

    }

    return json({ error: 'Invalid action' }, 400);
  } catch (error) {
    console.error('admin-applications error:', error);
    return json({ error: 'An unexpected error occurred. Please try again.' }, 500);
  }
}));
