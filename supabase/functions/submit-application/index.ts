/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { audited } from '../_shared/activity.ts';
import { isAllowedBocconiEmail, DOMAIN_REJECTED_MESSAGE } from '../_shared/bocconi-email.ts';
import { readFileField, readTextField } from '../_shared/form-file.ts';
import { overLimit, TOO_MANY } from '../_shared/rate-limit.ts';
import { plainName } from '../_shared/plain-text.ts';

// =====================================================================
// submit-application — public endpoint for the internal application form.
// ---------------------------------------------------------------------
// New flow (report items 1 & 2): the applicant creates their account AND
// their application in a single step. The client first calls
// supabase.auth.signUp (which sends the confirmation email and returns the
// still-unconfirmed user id), then calls THIS function with that user id +
// the application fields + documents. There is no separate "sign in first"
// step and no approval-pending step.
//
// A valid applicant is someone whose email is on one of the university's
// domains (see _shared/bocconi-email.ts), who has not already applied in
// the current round, and who has completed all required fields. Such a person becomes a `candidate` immediately;
// confirming their email simply verifies the address.
// =====================================================================

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// =====================================================================
// THE DIVISIONS THIS FORM ACCEPTS, AND THE TWO RULES THAT GO WITH THEM.
// ---------------------------------------------------------------------
// This list held the five research divisions and stopped there, while the
// form has been offering a sixth for some time: MEDIA AND OPERATIONS, the
// joint intake, stored as `media`. Every application to it was therefore
// refused here with "Invalid first-choice division", and would have been
// refused a few lines further down in any case, because the written
// answer was required unconditionally and that intake sets no written
// question for anybody to answer.
//
// Both halves are corrected together, because either one alone still
// refuses the application. The lists mirror `APPLY_DIVISIONS`,
// `RANKED_APPLY_DIVISIONS` and `NO_WRITTEN_ANSWER_DIVISIONS` in
// src/lib/applications-api.ts, which is what the form itself reads.
// =====================================================================

/** Everything the form offers as a first choice. */
const DIVISIONS = ['equity', 'investment', 'macro', 'portfolio', 'quant', 'media'];
/** The two funds of Portfolio Management (Step 119), as src/lib/portfolio-fund.ts names them. */
const PORTFOLIO_FUNDS = ['long-short', 'multi-asset'];

/** The five a candidate ranks. Only these can be a SECOND choice. */
const RANKED_DIVISIONS = ['equity', 'investment', 'macro', 'portfolio', 'quant'];

/** Intakes that set no written question, so no answer is asked for. */
const NO_WRITTEN_ANSWER = ['media'];
const YEARS = ['bachelor_1', 'bachelor_2', 'bachelor_3', 'master_1', 'master_2', 'exchange'];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function uploadPdf(supabase: any, userId: string, kind: string, file: File): Promise<string> {
  const path = `${userId}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`;
  const buf = await file.arrayBuffer();
  const { error } = await supabase.storage.from('applications').upload(path, buf, {
    contentType: 'application/pdf', upsert: false,
  });
  if (error) throw new Error(`Failed to upload ${kind}: ${error.message}`);
  return path;
}

Deno.serve(audited('submit-application', async (req, audit) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Step 106: at most 60 applications in ten minutes from one address,
    // far above what applicants do, even on the last evening from the
    // university network, and far below what a script does. See
    // _shared/rate-limit.ts.
    if (await overLimit(supabase, req, 'submit-application', 60, 600)) {
      return json({ error: TOO_MANY }, 429);
    }

    const form = await req.formData();
    // =====================================================================
    // ASKED, NOT ASSUMED. See _shared/form-file.ts for what these two
    // replace and why it mattered: `form.get('answer') as File | null` is
    // a cast that enforces nothing, and when the field arrived as the
    // text "null" - which is what `FormData.append` makes of a missing
    // attachment - the PDF check below called `.arrayBuffer()` on a
    // string and the whole submission became an HTTP 500. Every
    // application to Media and Operations went that way, because that is
    // the one intake with no written question and therefore nothing to
    // attach.
    //
    // A real upload is unaffected. Anything else now reads as no file at
    // all, which lands on the written refusal a few lines down instead of
    // on a stack trace.
    // =====================================================================
    const get = (k: string) => readTextField(form, k);
    const providedUserId = get('user_id');
    const cv = readFileField(form, 'cv');
    const answer = readFileField(form, 'answer');

    const fields = {
      // Names are kept to what a name is (Step 106, _shared/plain-text.ts).
      first_name: plainName(get('first_name')), surname: plainName(get('surname')), bocconi_id: get('bocconi_id'),
      email: get('email'), phone: get('phone'), linkedin_url: get('linkedin_url'),
      degree_course: get('degree_course'), academic_year: get('academic_year'),
      first_choice: get('first_choice'), second_choice: get('second_choice'),
      portfolio_fund: get('portfolio_fund'),
    };
    if (!fields.email) return json({ error: 'Missing email.' }, 400);

    // ── Resolve the account SERVER-SIDE ───────────────────────────────────────
    // The client has just signed up (which sends the branded confirmation email
    // and creates the auth user + profile). We resolve that account here — by the
    // id it passed if valid, otherwise by looking the email up in profiles — so a
    // retry after a hiccup still works (no dependency on the sign-up response).
    // THE CALLER MUST OWN THE ACCOUNT. Either they are signed in as it
    // (their session token), or it is the brand-new, still-unconfirmed
    // account their own sign-up created moments ago. An established account
    // can never be named by id or address alone.
    let sessionUserId = '';
    const authHeader = req.headers.get('Authorization') || '';
    if (authHeader.startsWith('Bearer ')) {
      const { data: who } = await supabase.auth.getUser(authHeader.slice(7));
      if (who?.user) sessionUserId = who.user.id;
    }
    let userId = '';
    if (sessionUserId) {
      userId = sessionUserId;
    } else if (providedUserId && /^[0-9a-f-]{36}$/i.test(providedUserId)) {
      userId = providedUserId;
    }
    if (!userId) return json({ error: 'We could not find your new account yet. Please wait a moment and retry.' }, 400);
    const { data: got, error: userErr } = await supabase.auth.admin.getUserById(userId);
    const account = got?.user;
    if (userErr || !account) return json({ error: 'We could not find your account. Please retry.' }, 400);
    if ((account.email || '').toLowerCase() !== fields.email.toLowerCase()) {
      return json({ error: 'We could not find your account. Please retry.' }, 400);
    }
    if (!sessionUserId) {
      const fresh = !account.email_confirmed_at
        && Date.now() - new Date(account.created_at).getTime() < 2 * 60 * 60 * 1000;
      if (!fresh) return json({ error: 'Please sign in to your account, then submit the application again.' }, 401);
    }
    // The application, recorded against the candidate's account (their name
    // only; nothing else they wrote goes into the log).
    audit.actor({ id: account.id, email: account.email ?? fields.email });
    audit.request('submit', {});
    audit.subject(`${fields.first_name ?? ''} ${fields.surname ?? ''}`.trim() || 'Application', null);

    // ── Eligibility ──
    // The application is only open to the university's own addresses. This
    // also stops a mistyped domain (e.g. "@srudbocconi.it") from quietly
    // creating a second candidate account.
    //
    // THE DOMAIN IS READ FROM THE ACCOUNT, not from the form, so the
    // address judged here is the one the confirmation email would reach.
    // The list is `_shared/bocconi-email.ts`, which the form and the auth
    // email hook read too, so the three cannot disagree about who the
    // university is.
    const accountEmail = (account.email || fields.email).trim();
    if (!isAllowedBocconiEmail(accountEmail)) {
      return json({ error: DOMAIN_REJECTED_MESSAGE }, 403);
    }


    // Existing members / staff cannot apply.
    const { data: roleRows } = await supabase.from('user_roles').select('role').eq('user_id', userId);
    const isStaffAlready = (roleRows || []).some(
      (r: { role: string }) => !['member', 'pending', 'candidate'].includes(r.role),
    );
    if (isStaffAlready) return json({ error: 'Members of the association cannot submit an application.' }, 403);

    // Applications open strictly by the scheduled window, and a division
    // may have stopped taking them before the window ends.
    const { data: settings } = await supabase
      .from('application_settings')
      .select('semester_label, start_date, end_date, closed_divisions')
      .limit(1).single();
    const now = Date.now();
    const start = settings?.start_date ? new Date(settings.start_date).getTime() : null;
    const end = settings?.end_date ? new Date(settings.end_date).getTime() : null;
    if (start === null || end === null) return json({ error: 'Applications are currently closed.' }, 403);
    if (now < start) return json({ error: 'Applications have not opened yet.' }, 403);
    if (now > end) return json({ error: 'Applications have closed.' }, 403);
    const semester = settings!.semester_label as string;

    // =====================================================================
    // THE DIVISIONS THAT FILLED THEIR PLACES BEFORE THE ROUND ENDED.
    // ---------------------------------------------------------------------
    // The form stops offering them, which is where an ordinary applicant
    // meets this rule. THE RULE ITSELF IS HERE, because the form is a
    // client: it is read once when the page loads, so a tab left open
    // through the moment a division closes still holds it, and a request
    // built by hand never consulted the form at all.
    //
    // Intersected with the divisions the form offers, so a stray value in
    // the column can only ever close something that could be applied to.
    // =====================================================================
    const closedDivisions = ((settings?.closed_divisions ?? []) as string[])
      .filter((d) => DIVISIONS.includes(d));
    if (closedDivisions.length >= DIVISIONS.length) {
      return json({ error: 'Applications have closed: every division has filled its places.' }, 403);
    }

    // One application per person per round. A retry that finds the row already
    // there is treated as SUCCESS (idempotent), so a flaky first attempt never
    // leaves the applicant stuck — it just resumes at the confirm-email step.
    const { data: existingByUser } = await supabase.from('applications')
      .select('id').eq('user_id', userId).eq('semester_label', semester).maybeSingle();
    if (existingByUser) {
      return json({ success: true, id: existingByUser.id, verified: !!account.email_confirmed_at, already: true });
    }
    const { data: existingByEmail } = await supabase.from('applications')
      .select('id, user_id').ilike('email', fields.email.replace(/[\\%_]/g, (c) => '\\' + c)).eq('semester_label', semester).maybeSingle();
    if (existingByEmail && existingByEmail.user_id === userId) {
      return json({ success: true, id: existingByEmail.id, verified: !!account.email_confirmed_at, already: true });
    }
    if (existingByEmail) return json({ error: 'An application with this email already exists for this round.' }, 409);

    // ── Field validation ──
    const required: [string, string][] = [
      ['first_name', fields.first_name], ['surname', fields.surname], ['bocconi_id', fields.bocconi_id],
      ['email', fields.email], ['phone', fields.phone], ['degree_course', fields.degree_course],
      ['academic_year', fields.academic_year], ['first_choice', fields.first_choice],
    ];
    for (const [k, v] of required) if (!v) return json({ error: `Missing required field: ${k}` }, 400);
    if (!YEARS.includes(fields.academic_year)) return json({ error: 'Invalid academic year.' }, 400);
    if (!DIVISIONS.includes(fields.first_choice)) return json({ error: 'Invalid first-choice division.' }, 400);
    if (fields.second_choice && !RANKED_DIVISIONS.includes(fields.second_choice)) return json({ error: 'Invalid second-choice division.' }, 400);
    if (fields.second_choice && fields.second_choice === fields.first_choice) return json({ error: 'Choose two different divisions.' }, 400);
    // WHICH FUND (Step 119). Both funds belong to Portfolio Management; an
    // applicant who names it, first or second, says which fund they would
    // join (src/lib/portfolio-fund.ts). Kept only when it applies.
    const namesPortfolio = fields.first_choice === 'portfolio' || fields.second_choice === 'portfolio';
    if (namesPortfolio && !PORTFOLIO_FUNDS.includes(fields.portfolio_fund)) {
      return json({ error: 'Please choose which Portfolio Management fund you would like to join.' }, 400);
    }
    const portfolioFund = namesPortfolio ? fields.portfolio_fund : null;
    if (closedDivisions.includes(fields.first_choice)) {
      return json({ error: 'That division has filled its places and is no longer taking applications. Please choose another first choice.' }, 409);
    }
    if (fields.second_choice && closedDivisions.includes(fields.second_choice)) {
      return json({ error: 'That division has filled its places and is no longer taking applications. Please choose another second choice, or leave it empty.' }, 409);
    }
    if (!cv) return json({ error: 'Please attach your CV (PDF).' }, 400);
    // The written answer is required only where the division sets a
    // question, which is the rule the form already applies: Media and
    // Operations asks none, so an applicant to it attaches nothing.
    const answerRequired = !NO_WRITTEN_ANSWER.includes(fields.first_choice);
    if (answerRequired && !answer) return json({ error: 'Please attach your written answer (PDF).' }, 400);
    const documents: [string, File][] = answer ? [['CV', cv], ['answer', answer]] : [['CV', cv]];
    for (const [label, f] of documents) {
      if (f.size > 10 * 1024 * 1024) return json({ error: `${label} must be under 10 MB.` }, 400);
      // An empty attachment is its own mistake and deserves its own
      // sentence: read as bytes it is simply "not a PDF", which sends
      // somebody looking for a corrupt file they do not have.
      if (f.size === 0) return json({ error: `${label} appears to be empty. Please attach the file again.` }, 400);
      // Trust the actual bytes, not the client-supplied MIME type or filename:
      // every real PDF starts with the "%PDF-" magic signature. Reading
      // them is the one step here that touches the upload itself, so a
      // failure to read is answered rather than thrown: a truncated or
      // aborted upload is the applicant's problem to retry, not a crash.
      let magic = '';
      try {
        const head = new Uint8Array(await f.slice(0, 5).arrayBuffer());
        magic = String.fromCharCode(...head);
      } catch (readError) {
        console.error(`Could not read ${label}:`, readError);
        return json({ error: `${label} could not be read. Please attach the file again.` }, 400);
      }
      if (magic !== '%PDF-') return json({ error: `${label} must be a valid PDF file.` }, 400);
    }

    const cvPath = await uploadPdf(supabase, userId, 'cv', cv);
    const answerPath = answer ? await uploadPdf(supabase, userId, 'answer', answer) : null;

    const { data: created, error: insErr } = await supabase.from('applications').insert({
      user_id: userId, semester_label: semester,
      first_name: fields.first_name, surname: fields.surname, bocconi_id: fields.bocconi_id,
      email: fields.email, phone: fields.phone, linkedin_url: fields.linkedin_url || null,
      degree_course: fields.degree_course, academic_year: fields.academic_year,
      cv_path: cvPath, answer_path: answerPath,
      first_choice: fields.first_choice, second_choice: fields.second_choice || null,
      portfolio_fund: portfolioFund,
      status: 'received',
    }).select('id').single();
    if (insErr) throw insErr;

    // The applicant role is granted on EMAIL CONFIRMATION by the
    // assign_applicant_role_on_confirm() trigger — completing the form is only
    // half of the requirement. If this account is somehow ALREADY confirmed
    // (e.g. a re-application from a verified account), grant it now so they are
    // never left roleless; otherwise the trigger will grant it when they verify.
    if (account.email_confirmed_at) {
      const { data: elevated } = await supabase.from('user_roles')
        .select('role').eq('user_id', userId);
      const hasElevated = (elevated || []).some(
        (r: { role: string }) => !['member', 'pending', 'candidate'].includes(r.role),
      );
      if (!hasElevated) {
        await supabase.from('user_roles').delete().eq('user_id', userId).in('role', ['member', 'pending']);
        const { data: hasCand } = await supabase.from('user_roles').select('id').eq('user_id', userId).eq('role', 'candidate').maybeSingle();
        if (!hasCand) await supabase.from('user_roles').insert({ user_id: userId, role: 'candidate', division: null });
      }
    }

    // Keep the account's display name in sync with the application.
    await supabase.auth.admin.updateUserById(userId, {
      user_metadata: { ...(account.user_metadata || {}), full_name: `${fields.first_name} ${fields.surname}` },
    });

    return json({ success: true, id: created.id, verified: !!account.email_confirmed_at });
  } catch (error) {
    console.error('submit-application error:', error);
    return json({ error: 'An unexpected error occurred. Please try again.' }, 500);
  }
}));
