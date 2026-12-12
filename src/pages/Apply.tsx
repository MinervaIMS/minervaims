import { useEffect, useMemo, useRef, useState } from 'react';
import { Seo } from '@/components/shared/Seo';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BOCCONI_PROGRAMMES } from '@/lib/bocconi';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useAccess } from '@/hooks/useAccess';
import { useApplicationSettings } from '@/hooks/useApplicationSettings';
import { supabase } from '@/integrations/supabase/client';
import { callFunction, friendlyError } from '@/lib/errors';
import { divisionLabels, type OrgDivision } from '@/lib/roles';
import { FIT_NAMES, FIT_TO_DIVISION, isFitDestination } from '@/lib/division-fit';
import { FIT_TO_FUND, PORTFOLIO_FUNDS, PORTFOLIO_FUND_LABELS, needsFund, type PortfolioFund } from '@/lib/portfolio-fund';
import { ApplyBackground } from '@/components/shared/ApplyBackground';
import { WallpaperLayer } from '@/components/shared/WallpaperLayer';
import { useHideSiteFooter } from '@/components/layout/ChromeContext';
import { PasswordStrengthIndicator } from '@/components/shared/PasswordStrengthIndicator';
import { AuthButton } from '@/components/shared/AuthUI';
import { CARD_LOCKUP, CARD_LOCKUP_SIZE } from '@/lib/card-lockup';
// Step 129: the see-through seal at 480 pixels (36 kB) in place of the
// 630 kB hosted SVG, over the card's own animation.
import sealClear from '@/assets/seal-clear.webp';
import PixelCardSuccess from '@/components/shared/PixelCardSuccess';
import { WORKSPACE_BASE } from '@/lib/workspace-base';
import { isAllowedBocconiEmail, DOMAIN_REJECTED_MESSAGE, EMAIL_PLACEHOLDER, ALLOWED_DOMAINS_SENTENCE } from '@/lib/bocconi-email';
import {
  listQuestions, getMyApplication, submitApplication,
  ACADEMIC_YEAR_LABELS, APPLY_DIVISIONS, RANKED_APPLY_DIVISIONS,
  applyDivisionLabel, hasWrittenAnswer, hasSecondChoice, isApplyDivisionOpen,
  type AcademicYear, type ApplicationQuestion,
} from '@/lib/applications-api';
import { PASSWORD_HINT, PASSWORD_MIN } from '@/lib/password-rule';
import { clearApplyDraft, readApplyDraft, writeApplyDraft, type ApplyDraft } from '@/lib/apply-draft';

// The divisions an applicant may choose now live in `applications-api`,
// with the rules that go with them (which are ranked, which set a
// written question). See APPLY_DIVISIONS.
//
// The accepted address domains live in `bocconi-email`, which the
// endpoint mirrors. This file used to hold a `STUD_EMAIL` regular
// expression of its own, and never called it.

function Shell({ children }: { children: React.ReactNode }) {
  // This page is the backdrop-plus-one-card shape, hand-rolled rather
  // than through AuthLayout, so it declares the same thing directly.
  useHideSiteFooter();
  return (
    <>
      <Seo page="/apply" />
      <div className="min-h-screen w-full relative flex items-start justify-center px-4 pt-[calc(84px+env(safe-area-inset-top)+theme(spacing.8))] pb-12">
        {/* Step 120: still and full screen; only the card scrolls. */}
        <WallpaperLayer base="#05030F"><ApplyBackground /></WallpaperLayer>
        {/* Flat white card per the Minerva Forms design: sharp corners, hairline
            border, deep drop shadow. */}
        {/* z-[55]: the card passes OVER the fixed navigation while scrolling,
            which is the intended behaviour for the forms.
            The dropdowns are not hidden by it any more because the OVERLAY
            LAYER moved above the card rather than the card below the
            navigation: every Radix portal is now z-[70]. The whole scale is
            written down once, at the top of index.css. */}
        <div data-clarity-mask="True" className="relative z-[55] w-full max-w-2xl bg-white border border-[#D9D9D9] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.55)] px-6 sm:px-10 py-10">
          <div className="flex justify-center mb-6">
            <img
              src={CARD_LOCKUP}
              alt="Minerva Investment Management Society"
              width={CARD_LOCKUP_SIZE}
              height={CARD_LOCKUP_SIZE}
              decoding="sync"
              className="card-lockup"
              style={{ '--lockup-h': '100px' } as React.CSSProperties}
            />
          </div>
          {children}
        </div>
      </div>
    </>
  );
}

/** Uppercase section kicker with a hairline, per the Minerva Forms design. */
function SectionKicker({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-8 mb-4 pb-2 border-b border-[#D9D9D9]">
      <span className="font-body text-xs font-semibold tracking-[0.1em] uppercase text-muted-foreground">{children}</span>
    </div>
  );
}

/** "Choose file | filename" picker row, per the Minerva Forms design. */
function FilePicker({ label, file, onChange, id }: {
  label: React.ReactNode;
  file: File | null;
  onChange: (f: File | null) => void;
  id: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="font-body text-sm font-medium">{label}</Label>
      {/* REACHABLE BY KEYBOARD (Step 130b). The input was `hidden`, which
          takes it out of the tab order, so a candidate without a mouse
          could not attach a CV and therefore could not apply. It is now
          visually hidden but focusable (Space or Enter opens the picker),
          its name is the label above plus the file chosen, and the row
          draws the inputs' focus ring while the keyboard is on it. */}
      <label className="flex items-stretch h-10 border border-input bg-white cursor-pointer overflow-hidden [&:has(:focus-visible)]:ring-2 [&:has(:focus-visible)]:ring-ring [&:has(:focus-visible)]:ring-offset-2">
        <span className="flex items-center px-3.5 bg-muted border-r border-input text-[13px] text-foreground whitespace-nowrap font-body">Choose file</span>
        <span className="flex items-center px-3 text-sm text-muted-foreground truncate font-body">{file?.name ?? 'No file selected'}</span>
        <input id={id} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
      </label>
    </div>
  );
}

// The success screen shown after the applicant confirms their email. The pixel
// animation fills the whole white card, then fades away gradually, with the
// confirmation message and workspace button on top. On mount it triggers the
// one-off "application received" email (idempotent server-side).
function SuccessScreen() {
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();
  // ONE REQUEST PER PAGE LOAD. `refreshProfile` in the dependency list made
  // this effect run again whenever its identity changed, and React's
  // development double-mount ran it twice more; each run asked the server to
  // send the "application received" email, so the candidate received two or
  // three copies within milliseconds. The ref keeps the latest callback
  // without re-triggering, and the flag makes a repeat run a no-op.
  const refreshRef = useRef(refreshProfile);
  refreshRef.current = refreshProfile;
  const firedRef = useRef(false);
  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    let active = true;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!active || !session) return;
      try { await callFunction('applicant-notify', { session }); }
      catch { /* non-blocking */ }
      // Pull the freshly-inserted candidate role into client state before the
      // user clicks through, so the workspace guard sees them as a candidate.
      try { await refreshRef.current(); } catch { /* non-blocking */ }
    })();
    return () => { active = false; };
  }, []);

  return (
    <>
      <Seo title="Application Submitted" description="Your application to Minerva Investment Management Society has been received." noindex />
      {/* CENTRED IN THE SPACE THE PAGE ACTUALLY HAS, not pinned under the
          navigation. `items-start` put the card's top edge at exactly the
          padding line, a hand's width below the header, with the rest of the
          viewport empty beneath it - so on a laptop the card read as hanging
          off the navbar rather than sitting on the page.

          This is the measure AuthLayout already uses for every other card of
          this kind (sign in, check your email, reset password): centre on the
          cross axis, and let the top padding stand as the minimum clearance
          from the header so a tall card still starts below it rather than
          under it. Nothing else about the card, the content or the field
          behind it changes. */}
      <div className="min-h-screen w-full relative flex items-center justify-center px-4 pt-[calc(84px+env(safe-area-inset-top)+theme(spacing.8))] pb-12 lg:pb-[7.5vh]">
        {/* Step 120: still and full screen; only the card scrolls. */}
        <WallpaperLayer base="#05030F"><ApplyBackground /></WallpaperLayer>
        <div className="relative z-[55] w-full max-w-md overflow-hidden bg-white rounded-lg shadow-2xl border border-separator">
          {/* Animation fills the entire card, behind the content. */}
          <div className="absolute inset-0">
            <PixelCardSuccess />
          </div>
          <div className="relative z-10 px-8 py-12 text-center">
            <img
              src={sealClear}
              width={480}
              height={480}
              alt="Minerva Investment Management Society"
              className="card-lockup mx-auto mb-6"
              style={{ '--lockup-h': '116px' } as React.CSSProperties}
            />
            <h1 className="font-serif text-accent mb-3" style={{ fontSize: '26px', fontWeight: 400 }}>Application submitted</h1>
            <p className="font-body text-foreground mb-2" style={{ fontSize: '16px', lineHeight: 1.55 }}>
              Your email is verified and your application has been submitted successfully.
            </p>
            <p className="font-body text-sm text-muted-foreground mb-7">
              You are now an applicant. Follow your application and, once invited, book your interview from your workspace.
            </p>
            <AuthButton onClick={() => navigate(WORKSPACE_BASE)}>Go To Your Workspace</AuthButton>
          </div>
        </div>
      </div>
    </>
  );
}

const EMPTY_APPLICATION = {
  first_name: '', surname: '', bocconi_id: '', email: '', phone: '', linkedin_url: '',
  degree_course: '', academic_year: '' as AcademicYear | '', first_choice: '' as OrgDivision | '', second_choice: '' as OrgDivision | '',
  portfolio_fund: '' as PortfolioFund | '',
};
type ApplicationFields = typeof EMPTY_APPLICATION;

const PROGRAMME_NAMES = new Set(BOCCONI_PROGRAMMES.flatMap((g) => g.options));

/**
 * What a kept draft puts back into the form (Step 131, D17): the typed
 * details as they were, and each choice only if it is still one of the
 * form's own options. Never the password, the files or the consent tick,
 * which the draft does not hold.
 */
function fromDraft(d: ApplyDraft | null): Partial<ApplicationFields> {
  if (!d) return {};
  const out: Partial<ApplicationFields> = {};
  for (const k of ['first_name', 'surname', 'bocconi_id', 'email', 'phone', 'linkedin_url'] as const) if (d[k]) out[k] = d[k];
  if (d.degree_course && PROGRAMME_NAMES.has(d.degree_course)) out.degree_course = d.degree_course;
  if (d.academic_year && d.academic_year in ACADEMIC_YEAR_LABELS) out.academic_year = d.academic_year as AcademicYear;
  if (d.first_choice && APPLY_DIVISIONS.includes(d.first_choice as OrgDivision)) out.first_choice = d.first_choice as OrgDivision;
  if (d.second_choice && out.first_choice && hasSecondChoice(out.first_choice) && RANKED_APPLY_DIVISIONS.includes(d.second_choice as OrgDivision) && d.second_choice !== out.first_choice) {
    out.second_choice = d.second_choice as OrgDivision;
  }
  if (d.portfolio_fund && (PORTFOLIO_FUNDS as string[]).includes(d.portfolio_fund) && needsFund(out.first_choice ?? '', out.second_choice ?? '')) {
    out.portfolio_fund = d.portfolio_fund as PortfolioFund;
  }
  return out;
}

export default function Apply() {
  const { user, session } = useAuth();
  const { isStaff } = useAccess();
  const { settings, isLoading } = useApplicationSettings();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const submittedReturn = params.get('submitted') === '1';
  const previewMode = params.get('preview') === '1';

  const [questions, setQuestions] = useState<ApplicationQuestion[]>([]);
  const [alreadyApplied, setAlreadyApplied] = useState(false);
  // A withdrawn application still counts: one per person per round, and
  // withdrawing closes a candidacy rather than reopening the intake. The
  // gate is the same, but the reason given for it is not.
  const [withdrew, setWithdrew] = useState(false);
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [consent, setConsent] = useState(false);
  

  // THE DRAFT KEPT IN THIS TAB (Step 131, D17): what was typed before the
  // page reloaded comes back, read once when the form opens. A staff
  // preview neither reads nor keeps one.
  const [restored] = useState<Partial<ApplicationFields>>(() => (previewMode ? {} : fromDraft(readApplyDraft())));
  const [draftShown, setDraftShown] = useState(() => Object.keys(restored).length > 0);
  const [f, setF] = useState<ApplicationFields>(() => ({ ...EMPTY_APPLICATION, ...restored }));
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [cv, setCv] = useState<File | null>(null);
  const [answer, setAnswer] = useState<File | null>(null);

  // =====================================================================
  // FROM THE DIVISION FIT RESULT (Step 97). The test sends only its
  // destination, as `?fit=ER`; the first choice is filled in with the
  // division it belongs to (both funds are Portfolio Management), once,
  // when the open divisions are known, and only if that division is still
  // taking applications. It is a suggestion: the select stays free.
  // =====================================================================
  const fit = params.get('fit');
  const fitDestination = isFitDestination(fit) ? fit : null;
  const [fitApplied, setFitApplied] = useState<string | null>(null);
  useEffect(() => {
    if (!fitDestination || fitApplied || isLoading) return;
    const division = FIT_TO_DIVISION[fitDestination];
    setFitApplied(fitDestination);
    if (!settings.openDivisions.includes(division)) return;
    // A fund result fills in the fund too (Step 119), as a suggestion.
    const fund = FIT_TO_FUND[fitDestination] ?? '';
    setF((cur) => (cur.first_choice ? cur : { ...cur, first_choice: division, portfolio_fund: fund }));
  }, [fitDestination, fitApplied, isLoading, settings.openDivisions]);
  const fitShown = fitDestination && f.first_choice === FIT_TO_DIVISION[fitDestination];

  useEffect(() => {
    (async () => {
      try {
        setQuestions(await listQuestions());
        if (user) {
          const mine = await getMyApplication();
          setAlreadyApplied(!!mine);
          setWithdrew(mine?.status === 'withdrawn');
          // An application already sent needs no draft.
          if (mine) clearApplyDraft();
        }
      } catch { /* ignore */ } finally { setChecking(false); }
    })();
  }, [user]);

  // Keep what is typed, a moment after each change (Step 131, D17). Only the
  // fields of `f` reach the draft: the password, the files and the consent
  // tick live in state of their own and are never written.
  const sentRef = useRef(false);
  useEffect(() => {
    if (previewMode || sentRef.current) return undefined;
    const t = window.setTimeout(() => { if (!sentRef.current) writeApplyDraft(f); }, 400);
    return () => window.clearTimeout(t);
  }, [f, previewMode]);

  /** Start the form again: every field empty, and no draft kept. */
  const clearForm = () => {
    clearApplyDraft();
    setF({ ...EMPTY_APPLICATION });
    setDraftShown(false);
  };

  /** Whether this application needs a written answer at all. */
  const needsAnswer = hasWrittenAnswer(f.first_choice);

  const questionFor = useMemo(
    () => (f.first_choice ? questions.find((q) => q.division === f.first_choice)?.question : ''),
    [questions, f.first_choice],
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const required = ['first_name', 'surname', 'bocconi_id', 'email', 'phone', 'degree_course', 'academic_year', 'first_choice'] as const;
    for (const k of required) if (!f[k]) { toast({ title: 'Please complete all required fields', variant: 'destructive' }); return; }
    // =====================================================================
    // THE ADDRESS IS CHECKED BEFORE ANYTHING IS CREATED.
    // ---------------------------------------------------------------------
    // This is the whole point of where this line sits. Submitting used to
    // call `supabase.auth.signUp` first and let the endpoint judge the
    // address afterwards, so somebody applying from a private address
    // received a confirmation email, followed it, confirmed an account,
    // and only then learned that the application behind it had been
    // refused. An account with nothing attached to it was left behind
    // each time.
    //
    // Nothing is created and nothing is sent until the domain is known to
    // be one the association accepts. The endpoint asks again for itself,
    // and the auth email hook refuses to post a confirmation to an
    // address outside the list whatever asked it to.
    // =====================================================================
    // Portfolio Management, as first or second choice, asks which fund
    // (Step 119): information for the recruiters, checked again by the
    // endpoint.
    if (needsFund(f.first_choice, f.second_choice) && !f.portfolio_fund) {
      toast({ title: 'Please choose a fund', description: 'Tell us which of the two Portfolio Management funds you would like to join.', variant: 'destructive' });
      return;
    }
    if (!isAllowedBocconiEmail(f.email)) {
      toast({
        title: 'That address is not a Bocconi one',
        description: DOMAIN_REJECTED_MESSAGE,
        variant: 'destructive',
      });
      return;
    }
    if (password.length < PASSWORD_MIN) { toast({ title: `Choose a password of at least ${PASSWORD_MIN} characters`, variant: 'destructive' }); return; }
    if (password !== confirm) { toast({ title: 'The two passwords do not match', variant: 'destructive' }); return; }
    if (!cv) { toast({ title: 'Please attach your CV (PDF)', variant: 'destructive' }); return; }
    // A DIVISION CAN FILL ITS PLACES WHILE THIS FORM IS OPEN. The settings
    // are read once, when the page loads, so a form left open for an hour
    // can still be holding a division that has since closed. The endpoint
    // refuses it either way; this turns a rejection into a sentence that
    // says which control to change.
    if (!isApplyDivisionOpen(f.first_choice, settings.closedDivisions)) {
      toast({
        title: `${applyDivisionLabel(f.first_choice as OrgDivision)} has filled its places`,
        description: 'That division stopped taking applications while this form was open. Please choose another first choice.',
        variant: 'destructive',
      });
      return;
    }
    if (f.second_choice && !isApplyDivisionOpen(f.second_choice, settings.closedDivisions)) {
      toast({
        title: `${applyDivisionLabel(f.second_choice as OrgDivision)} has filled its places`,
        description: 'That division stopped taking applications while this form was open. Please choose another second choice, or leave it empty.',
        variant: 'destructive',
      });
      return;
    }
    // The written answer is required only where the division sets a
    // question. Media and Operations does not, so an applicant to it is
    // never asked for a document that does not exist.
    if (hasWrittenAnswer(f.first_choice) && !answer) { toast({ title: 'Please attach your written answer (PDF)', variant: 'destructive' }); return; }
    if (!consent) { toast({ title: 'Please confirm the consent statement to continue', variant: 'destructive' }); return; }

    setSubmitting(true);
    try {
      // 1. Ensure the applicant's account exists and send the branded
      //    confirmation email. supabase.auth.signUp both creates the (still
      //    unconfirmed) account and fires the confirmation email via the auth
      //    email hook. This is the applicant path (separate from /auth), and
      //    the account only ever becomes an *applicant* once the email is
      //    confirmed (a database trigger grants the role then). A retry with an
      //    existing UNCONFIRMED account simply resends the email and continues,
      //    because the server resolves the account by email, so applicants can
      //    never get stuck on "email already registered".
      let userId = '';
      let hasSession = false;
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: f.email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/apply?submitted=1`,
          data: { full_name: `${f.first_name.trim()} ${f.surname.trim()}` },
        },
      });
      if (signUpErr) {
        const already = /already|registered|exists/i.test(signUpErr.message || '');
        if (already) {
          // Existing account: if it is unconfirmed, resend the confirmation. The
          // server resolves it by email below, so we still proceed.
          try { await supabase.auth.resend({ type: 'signup', email: f.email }); } catch { /* ignore */ }
        } else {
          toast({ title: 'Could not start your application', description: signUpErr.message, variant: 'destructive' });
          return;
        }
      } else {
        userId = signUpData.user?.id ?? '';
        hasSession = !!signUpData.session;
      }

      // 2. Submit the application. The server resolves the account (by id or, on
      //    a retry, by email), creates the row idempotently and reports whether
      //    the email is already verified.
      // =====================================================================
      // A MISSING ATTACHMENT IS LEFT OUT, NOT SENT AS THE WORD "null".
      // ---------------------------------------------------------------------
      // `FormData.append` takes a string or a Blob and coerces anything
      // else, so `append('answer', null)` posts the four characters
      // "null" as the field's value. The server then had a truthy
      // `answer` that was not a file, read its first five bytes to check
      // the PDF signature, and threw - which reached the applicant as
      // "an unexpected error occurred" and stopped the application dead.
      //
      // It happened to exactly one group, every time: Media and
      // Operations sets no written question, so `answer` is deliberately
      // null for them (see the reset a few hundred lines above). Nobody
      // else was affected, which is why it looked intermittent.
      //
      // The server no longer trusts the field either - see
      // _shared/form-file.ts - but a form should not send a value it does
      // not have.
      // =====================================================================
      const fd = new FormData();
      if (userId) fd.append('user_id', userId);
      Object.entries(f).forEach(([k, v]) => fd.append(k, v));
      fd.append('cv', cv);
      if (answer) fd.append('answer', answer);

      let verified = false;
      const attempt = async (): Promise<void> => {
        const res = await submitApplication(fd);
        verified = !!res.verified;
      };
      try { await attempt(); }
      catch (e) {
        const m = e instanceof Error ? e.message.toLowerCase() : '';
        if (m.includes('already exists') || m.includes('already submitted')) {
          verified = hasSession; // an application already exists for this email
        } else {
          await attempt(); // one retry for a transient failure
        }
      }

      // The application is sent: its draft is erased, and no later change
      // of this page writes it again (Step 131, D17).
      sentRef.current = true;
      clearApplyDraft();

      // 3. Route to the right screen.
      if (hasSession) {
        // Email confirmation disabled → session already active → success.
        navigate('/apply?submitted=1', { replace: true });
      } else if (verified) {
        // Confirmed account but not signed in → they just need to sign in.
        toast({ title: 'Application received', description: 'This email is already verified: please sign in to view your application.' });
        navigate('/auth', { replace: true });
      } else {
        // The normal path: confirm the email to finish the application.
        navigate(`/application-check-email?email=${encodeURIComponent(f.email)}`, { replace: true });
      }
    } catch (err) {
      toast({ title: 'Could not submit your application', description: err instanceof Error ? err.message : undefined, variant: 'destructive' });
    } finally { setSubmitting(false); }
  };

  // ── Screens ──────────────────────────────────────────────────────────────
  if (submittedReturn) return <SuccessScreen />;

  if (isLoading || checking) return <Shell><div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div></Shell>;


  // Applications closed - unless an authorised member is previewing the
  // form. `acceptingApplications` is false both after the closing date and
  // when every division has filled its places before it.
  if (!settings.acceptingApplications && !(previewMode && isStaff)) {
    return <Shell>
      <h1 className="font-serif text-3xl text-accent text-center mb-3">Applications are closed</h1>
      <p className="font-body text-muted-foreground text-center">Recruitment is not open at the moment. Please check back next semester.</p>
      <div className="text-center mt-6"><Link to="/join" className="tap-24 text-accent underline font-body">Back to Join</Link></div>
    </Shell>;
  }

  if (alreadyApplied) {
    return <Shell>
      <h1 className="font-serif text-3xl text-accent text-center mb-3">
        {withdrew ? 'Application withdrawn' : 'Application received'}
      </h1>
      <p className="font-body text-muted-foreground text-center mb-6">
        {withdrew
          ? `You withdrew your application for ${settings.semesterLabel}. Only one application per person is accepted in each round, so a new one cannot be submitted for this intake. You are welcome to apply again in a future round.`
          : `You have already submitted an application for ${settings.semesterLabel}. Applications cannot be edited after submission.`}
      </p>
      <div className="text-center"><Button asChild className="font-body"><Link to={WORKSPACE_BASE}>View status</Link></Button></div>
    </Shell>;
  }

  const readOnly = previewMode && !settings.acceptingApplications; // staff preview when closed

  return (
    <Shell>
      {readOnly && (
        <div className="mb-6 border border-amber-300 bg-amber-50 text-amber-800 text-sm font-body px-4 py-2 rounded text-center">
          Preview mode: applications are currently closed. This is how the form appears to applicants; it cannot be submitted here.
        </div>
      )}
      <h1 className="font-serif text-3xl text-accent text-center mb-2">Application Form ({settings.semesterLabel})</h1>
      <div className="font-body text-sm text-muted-foreground space-y-2 mb-8 max-w-xl mx-auto text-center">
        <p>Complete the form below to create your account and submit your application in one step. We hold interviews on a <strong>rolling basis</strong> until spots are filled, so apply as soon as you are ready.</p>
        <p>Questions about the process? Contact us at <a href="mailto:as.minerva@unibocconi.it" className="text-accent underline">as.minerva@unibocconi.it</a>.</p>
        <p className="text-xs">Your application cannot be edited after submission. Fields marked * are required.</p>
      </div>
      {/* Step 131 (D17): said once, when a draft kept in this tab came back. */}
      {draftShown && (
        <p className="-mt-4 mb-6 max-w-xl mx-auto text-center font-body text-xs text-muted-foreground" data-apply-draft>
          We kept what you had typed in this tab. Your password and files are never kept, so please add them again.{' '}
          <button type="button" onClick={clearForm} className="tap-24 text-accent underline underline-offset-2">Clear the form</button>
        </p>
      )}

      {/* Sectioned layout per the Minerva Forms design: personal details,
          account credentials, academic profile, division preferences and
          documents, each opened by an uppercase kicker with a hairline. */}
      <form onSubmit={submit} className="font-body">
        <SectionKicker>Personal details</SectionKicker>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="First name *" id="apply-first-name"><Input id="apply-first-name" autoComplete="given-name" value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} placeholder="e.g. Maria" /></Field>
          <Field label="Surname *" id="apply-surname"><Input id="apply-surname" autoComplete="family-name" value={f.surname} onChange={(e) => setF({ ...f, surname: e.target.value })} placeholder="e.g. Rossi" /></Field>
          <Field label="Bocconi ID / matriculation *" id="apply-bocconi-id"><Input id="apply-bocconi-id" value={f.bocconi_id} onChange={(e) => setF({ ...f, bocconi_id: e.target.value })} placeholder="e.g. 3123456" /></Field>
          <Field label="Phone *" id="apply-phone"><Input id="apply-phone" autoComplete="tel" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+39 333 000 0000" /></Field>
        </div>
        <div className="mt-4">
          <Field label="LinkedIn (optional)" id="apply-linkedin"><Input id="apply-linkedin" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={f.linkedin_url} onChange={(e) => setF({ ...f, linkedin_url: e.target.value })} placeholder="https://linkedin.com/in/…" /></Field>
        </div>

        <SectionKicker>Account credentials</SectionKicker>
        <Field label="Bocconi email *" id="apply-email" hint={`Your university address: ${ALLOWED_DOMAINS_SENTENCE}.`}><Input id="apply-email" aria-describedby="apply-email-hint" type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder={EMAIL_PLACEHOLDER} /></Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start mt-4">
          <Field label="Password *" id="apply-password">
            <Input id="apply-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={PASSWORD_HINT} autoComplete="new-password" />
            {password.length > 0 && <div className="mt-2"><PasswordStrengthIndicator password={password} /></div>}
          </Field>
          <Field label="Confirm password *" id="apply-confirm">
            <Input
              id="apply-confirm"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter your password"
              autoComplete="new-password"
              aria-invalid={confirm.length > 0 && confirm !== password ? true : undefined}
              aria-describedby={confirm.length > 0 && confirm !== password ? 'apply-confirm-note' : undefined}
            />
            {confirm.length > 0 && confirm !== password && <p id="apply-confirm-note" className="text-xs text-destructive mt-1">Passwords do not match.</p>}
          </Field>
        </div>

        <SectionKicker>Academic profile</SectionKicker>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Bocconi programme *" id="apply-programme">
            <Select value={f.degree_course} onValueChange={(v) => setF({ ...f, degree_course: v })}>
              <SelectTrigger id="apply-programme"><SelectValue placeholder="Select your programme" /></SelectTrigger>
              <SelectContent>
                {BOCCONI_PROGRAMMES.map((g) => (
                  <SelectGroup key={g.label}>
                    <SelectLabel>{g.label}</SelectLabel>
                    {g.options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Academic year *" id="apply-year">
            <Select value={f.academic_year} onValueChange={(v) => setF({ ...f, academic_year: v as AcademicYear })}>
              <SelectTrigger id="apply-year"><SelectValue placeholder="Select your year" /></SelectTrigger>
              <SelectContent>{(Object.keys(ACADEMIC_YEAR_LABELS) as AcademicYear[]).map((y) => <SelectItem key={y} value={y}>{ACADEMIC_YEAR_LABELS[y]}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
        </div>

        <SectionKicker>Division preferences</SectionKicker>
        {/* SIX OPTIONS, AND ONE OF THEM BEHAVES DIFFERENTLY. Media and
            Operations is recruited jointly and is not one of the five
            research divisions a candidate ranks, so choosing it removes
            the second choice AND the written answer rather than leaving
            two controls on screen that do not apply to it. The rules come
            from `applications-api`, so the form asks rather than
            decides. */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="First-choice division *" id="apply-first-choice">
            <Select
              value={f.first_choice}
              onValueChange={(v) => {
                const first = v as OrgDivision;
                // Switching to a division with no second choice clears any
                // second choice already made, so nothing unreachable is
                // ever submitted.
                const second = hasSecondChoice(first) ? f.second_choice : '';
                setF({ ...f, first_choice: first, second_choice: second, portfolio_fund: needsFund(first, second) ? f.portfolio_fund : '' });
                if (!hasWrittenAnswer(first)) setAnswer(null);
              }}
            >
              <SelectTrigger id="apply-first-choice"><SelectValue placeholder="Choose a division" /></SelectTrigger>
              {/* ONLY THE DIVISIONS STILL TAKING APPLICATIONS. A division
                  that has filled its places is absent rather than present
                  and disabled: an applicant cannot act on it either way,
                  and the note under these two controls explains where it
                  went. `settings.openDivisions` is the same list the
                  endpoint checks the submission against. */}
              <SelectContent>{settings.openDivisions.map((d) => <SelectItem key={d} value={d}>{applyDivisionLabel(d)}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          {hasSecondChoice(f.first_choice) && (
            <Field label="Second-choice division (optional)" id="apply-second-choice">
              <Select value={f.second_choice} onValueChange={(v) => setF({ ...f, second_choice: v as OrgDivision, portfolio_fund: needsFund(f.first_choice, v) ? f.portfolio_fund : '' })}>
                <SelectTrigger id="apply-second-choice"><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent>{RANKED_APPLY_DIVISIONS.filter((d) => d !== f.first_choice && settings.openDivisions.includes(d)).map((d) => <SelectItem key={d} value={d}>{applyDivisionLabel(d)}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          )}
        </div>

        {/* WHICH FUND (Step 119). Both funds belong to Portfolio
            Management; an applicant who names it says which fund they
            would join. Information for the recruiters: the selection is
            the same for both. */}
        {needsFund(f.first_choice, f.second_choice) && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4" data-apply-fund>
            <Field label="Which fund? *" id="apply-fund">
              <Select value={f.portfolio_fund} onValueChange={(v) => setF({ ...f, portfolio_fund: v as PortfolioFund })}>
                <SelectTrigger id="apply-fund" aria-label="Which fund? The Portfolio Management fund you would like to join"><SelectValue placeholder="Choose a fund" /></SelectTrigger>
                <SelectContent>{PORTFOLIO_FUNDS.map((k) => <SelectItem key={k} value={k}>{PORTFOLIO_FUND_LABELS[k]}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>
        )}

        {/* The Division Fit suggestion, while it is still the choice made;
            otherwise the way to the test, for anyone unsure. */}
        {fitShown && fitDestination ? (
          <p className="mt-3 font-body text-sm text-muted-foreground">
            Suggested by your Division Fit result: {FIT_NAMES[fitDestination]}. You can change it.
          </p>
        ) : (
          <p className="mt-3 font-body text-sm text-muted-foreground">
            Not sure which division suits you? Take the{' '}
            <Link to="/join/division-fit" className="text-accent underline underline-offset-4">Division Fit test</Link>{' '}
            (less than 3 minutes).
          </p>
        )}

        {/* WHY A DIVISION IS MISSING FROM THE LIST ABOVE. Without this the
            absence reads as a fault, or as a division that no longer
            exists. It is the same fact /join states under the Apply
            block, in the place where the applicant meets its consequence. */}
        {settings.closedDivisions.length > 0 && (
          <p className="mt-3 font-body text-sm text-muted-foreground">
            {settings.closedDivisions.map(applyDivisionLabel).join(', ')}{' '}
            {settings.closedDivisions.length > 1 ? 'have' : 'has'} filled{' '}
            {settings.closedDivisions.length > 1 ? 'their places' : 'its places'} for {settings.semesterLabel} and{' '}
            {settings.closedDivisions.length > 1 ? 'are' : 'is'} not taking applications. The divisions above are the ones still open.
          </p>
        )}

        {/* Division question */}
        <div className="mt-4">
          {!f.first_choice ? (
            <p className="text-xs text-muted-foreground">Select your first-choice division to see its written question.</p>
          ) : hasWrittenAnswer(f.first_choice) ? (
            <div className="border border-accent/30 bg-accent/5 p-4">
              <div className="text-xs uppercase tracking-[0.08em] font-semibold text-accent mb-1.5">Written question ({applyDivisionLabel(f.first_choice)})</div>
              <p className="text-sm text-foreground leading-relaxed">{questionFor || 'The question for this division will be published shortly.'}</p>
              <p className="text-xs text-muted-foreground mt-2">Answer the question for your first-choice division. Maximum one page, plus an Appendix of up to two pages for any charts and tables. Minimum 10pt font. You may also answer additional divisions. If you do, combine everything into the same PDF.</p>
            </div>
          ) : (
            <div className="border border-accent/30 bg-accent/5 p-4">
              <div className="text-xs uppercase tracking-[0.08em] font-semibold text-accent mb-1.5">No written question ({applyDivisionLabel(f.first_choice)})</div>
              <p className="text-sm text-foreground leading-relaxed">
                This division does not set a written question. Your CV is the only document you need to attach.
              </p>
            </div>
          )}
        </div>

        <SectionKicker>Your documents</SectionKicker>
        {/* Document instructions */}
        <div className="border border-[#D9D9D9] px-4 py-3.5 space-y-1.5 mb-4">
          <p className="text-[13px] font-semibold text-foreground">Document guidelines</p>
          <p className="text-[13px] leading-relaxed text-muted-foreground">• <strong className="text-foreground">CV</strong>: one page, finance-style layout, your most recent version. PDF named <code className="bg-muted px-1 text-foreground">Surname_Name_CV.pdf</code>.</p>
          {needsAnswer && (
            <p className="text-[13px] leading-relaxed text-muted-foreground">• <strong className="text-foreground">Written answer</strong>: a single PDF named <code className="bg-muted px-1 text-foreground">Surname_Name_Answer.pdf</code>. Answer the written question for your first-choice division. Maximum one page, plus an Appendix of up to two pages for any charts and tables. Minimum 10pt font.</p>
          )}
        </div>

        <div className="space-y-4">
          <FilePicker id="apply-cv" label="CV (PDF) *" file={cv} onChange={setCv} />
          {needsAnswer && <FilePicker id="apply-answer" label="Written answer (PDF) *" file={answer} onChange={setAnswer} />}
        </div>

        {/* GDPR consent */}
        <label className="flex items-start gap-3 cursor-pointer mt-6">
          <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
          <span className="text-xs text-muted-foreground leading-relaxed">
            I consent to Minerva Investment Management Society collecting and processing the personal data and documents (including my CV) I submit through this form for the purpose of evaluating my application, in accordance with the GDPR (EU) 2016/679 and the society’s privacy policy. *
          </span>
        </label>

        {/* Serif submit button per the design: navy that inverts on hover,
            with the animated specular border. */}
        <button
          type="submit"
          disabled={submitting || readOnly}
          className={`relative w-full mt-6 py-4 font-serif text-lg border transition-colors duration-200 ${
            readOnly
              ? 'border-input bg-white text-[#AFA2D2] cursor-not-allowed'
              : 'border-accent bg-accent text-accent-foreground hover:bg-white hover:text-accent disabled:opacity-70'
          }`}
        >
          <span className="relative z-[2]">
            {submitting ? (
              <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Submitting</span>
            ) : readOnly ? 'Submission disabled in preview' : 'Create Account and Submit Application'}
          </span>
        </button>
      </form>
    </Shell>
  );
}

function Field({ label, children, hint, id }: { label: string; children: React.ReactNode; hint?: string; id?: string }) {
  return (
    <div className="space-y-1">
      {/* TIED TO ITS CONTROL (Step 130b). `id` is the control's own id, so
          the words above a field are its name for a screen reader and for
          voice control ("click First name"), never the example inside the
          box. */}
      <Label htmlFor={id} className="font-body">{label}</Label>
      {children}
      {/* Optional, and used only where a field has a rule the applicant
          cannot guess from its label; the control names it as its
          description through `${id}-hint`. */}
      {hint && <p id={id ? `${id}-hint` : undefined} className="font-body text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
