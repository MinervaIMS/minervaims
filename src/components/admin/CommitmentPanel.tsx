import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Armchair, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import {
  ONE_ASSOCIATION, commitmentText, myDeclarations, signCommitment, typedNameOk,
  type MyDeclarations,
} from '@/lib/declarations-api';
import { DeclarationBody } from '@/components/shared/DeclarationBody';
import { CommitmentSeal } from '@/components/admin/motion/CommitmentSeal';
import sealUrl from '@/assets/full-logo-color-mark.svg';
import { prefersLessMotion } from '@/lib/motion';

// =====================================================================
// The semester commitment (Step 97), on My Profile, Commitment.
// ---------------------------------------------------------------------
// When the semester's commitment waits for an answer, the panel opens the
// Commitment page (the email's button lands here, ?commitment=1):
// confirm or decline, with the text of each, a ticked box and a typed
// name. While the Board asks for it, confirming also signs the
// one-association declaration, as a separate signature with its own box
// and name. Answered, the page shows the answer and what was signed
// (profile/CommitmentPage). Nothing waits: nothing shows.
//
// Step 97B: it works on a phone too (mobile-policy), because the request
// arrives by email and is most often opened on one.
// =====================================================================

const shell = 'w-full rounded-xl border border-separator bg-background p-5 sm:p-6';

function TextBox({ text }: { text: Parameters<typeof DeclarationBody>[0]['text'] }) {
  return <DeclarationBody text={text} className="border border-separator p-3 text-sm text-foreground space-y-2" />;
}

export function useMyDeclarations() {
  const { session } = useAuth();
  const [data, setData] = useState<MyDeclarations | null>(null);
  const load = async () => {
    try { setData(await myDeclarations(session)); } catch { setData(null); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);
  return { data, reload: load };
}

/** Step 122: the word before the answer (shown, never signed). */
const PLACE_NOTE_LEAD = 'We would love to have you with us for one more semester.';
// Step 123: the point the President asked to stand out, said first and on its own.
const PLACE_NOTE_POINT = 'Confirming now and stepping back later takes someone else\'s place.';
const PLACE_NOTE = 'Places in the Society are limited, and each one held is a place that a younger you, eager to join and to learn, cannot take. A place left during the semester stays empty: the student who could have had it will already have been turned away.';
const PLACE_NOTE_ASK = 'If you are not sure you can, or want to, give this semester the time it asks, please tell us now: saying you cannot commit is a generous answer, and it opens the door to someone else.';
// Shown once I confirm is chosen, beside the words to sign (never part of them).
const PLACE_HOLD = 'You are holding a place for the whole semester: if you step back later, it cannot go to anyone else.';

export function CommitmentPanel({ data, onDone }: { data: MyDeclarations | null; onDone: () => void }) {
  const { session } = useAuth();
  const { toast } = useToast();
  const [params] = useSearchParams();
  const ref = useRef<HTMLElement>(null);
  const [decision, setDecision] = useState<'confirmed' | 'declined' | ''>('');
  const [agreed, setAgreed] = useState(false);
  const [name, setName] = useState('');
  const [declAgreed, setDeclAgreed] = useState(false);
  const [declName, setDeclName] = useState('');
  const [busy, setBusy] = useState(false);
  // Step 122: a recorded commitment is sealed before the page moves on.
  const [sealed, setSealed] = useState<string | null>(null);
  // The seal is fetched as soon as Confirm is chosen, so it is there to be pressed.
  useEffect(() => { if (decision === 'confirmed') { const i = new Image(); i.src = sealUrl; } }, [decision]);

  // From the email's button: bring the panel into view, if it is not
  // already. It leads the Commitment page, so on most screens it is, and
  // the band above it (who you are) stays where it is.
  useEffect(() => {
    if (!data?.request || params.get('commitment') !== '1' || !ref.current) return;
    const top = ref.current.getBoundingClientRect().top;
    if (top > window.innerHeight * 0.6) {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      ref.current.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }
  }, [data, params]);

  if (!data?.campaign || !data.request) return null;
  const semester = data.campaign.semester_label;

  // Answered: the one line is SignaturesStrip's.
  if (data.request.status !== 'pending') return null;

  const needsDeclaration = decision === 'confirmed' && data.required && !data.declarationSigned;
  const text = decision ? commitmentText(semester, decision) : null;
  const ready = !!decision && agreed && typedNameOk(name) && (!needsDeclaration || (declAgreed && typedNameOk(declName)));

  const submit = async () => {
    if (!decision || !ready) return;
    setBusy(true);
    try {
      await signCommitment(session, {
        decision, typed_name: name.trim(), agreed,
        declaration: needsDeclaration ? { typed_name: declName.trim(), agreed: declAgreed } : undefined,
      });
      toast({ title: 'Thank you, your answer is recorded', description: needsDeclaration ? 'Two short receipts are on their way to your email address: your answer, and the declaration.' : 'A receipt is on its way to your email address.' });
      if (decision === 'confirmed' && !prefersLessMotion()) setSealed(name.trim());
      else onDone();
    } catch (e) {
      toast({ title: 'Could not record your answer', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally { setBusy(false); }
  };

  return (
    <section ref={ref} id="commitment" aria-labelledby="commitment-heading" className={`${shell} relative overflow-hidden scroll-mt-4 border-accent/40`}>
      {sealed !== null && <CommitmentSeal name={sealed} semester={semester} onFinish={onDone} />}
      <div className="mb-4 pb-3 border-b border-separator">
        <h2 id="commitment-heading" className="font-serif text-xl text-accent leading-tight">Your commitment for {semester}</h2>
        <p className="mt-1 text-sm text-muted-foreground">Every member is asked once a semester. Please answer: if you cannot commit, the Board would rather know now.</p>
      </div>
      {/* Step 122: a warm, honest word before the answer, as the President
          asked; Step 123 sets its point apart: confirming now and stepping
          back later takes someone else's place. None of it is part of the
          words signed (declaration-text.ts), so no version changes with it. */}
      <aside aria-label="Before you answer" className="mb-5 max-w-3xl" data-commitment-note>
        <p className="font-serif text-lg italic leading-snug text-accent">{PLACE_NOTE_LEAD}</p>
        <div className="mt-3 flex gap-3 border-l-[3px] border-accent bg-accent/[0.05] px-4 py-3" data-commitment-point>
          <Armchair aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div>
            <p className="font-serif text-[1.08rem] leading-snug text-accent">{PLACE_NOTE_POINT}</p>
            <p className="mt-1 text-sm leading-relaxed text-foreground/80">{PLACE_NOTE}</p>
          </div>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{PLACE_NOTE_ASK}</p>
      </aside>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <RadioGroup value={decision} onValueChange={(v) => { setDecision(v as 'confirmed' | 'declined'); setAgreed(false); }} className="gap-2" aria-label="Your answer">
            {([['confirmed', 'I confirm my commitment for this semester'], ['declined', 'I cannot commit this semester']] as const).map(([v, l]) => (
              <label key={v} htmlFor={`cm-${v}`} className={`flex items-center gap-3 border p-3 cursor-pointer text-sm ${decision === v ? 'border-accent bg-accent/5' : 'border-separator'}`}>
                <RadioGroupItem id={`cm-${v}`} value={v} />
                <span>{l}</span>
              </label>
            ))}
          </RadioGroup>
          <div aria-live="polite">
            {decision === 'confirmed' && (
              <p className="flex items-start gap-2 text-[13px] leading-snug text-accent" data-commitment-hold>
                <Armchair aria-hidden className="mt-px h-4 w-4 shrink-0" />{PLACE_HOLD}
              </p>
            )}
          </div>
          {text && (
            <>
              <TextBox text={text} />
              <label htmlFor="cm-agree" className="flex items-start gap-2 text-sm cursor-pointer">
                <Checkbox id="cm-agree" checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
                <span>{text.agreement}</span>
              </label>
              <div className="space-y-1.5">
                <Label htmlFor="cm-name">Sign by writing your full name</Label>
                <Input id="cm-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" autoComplete="off" className="font-serif text-lg h-11" />
              </div>
            </>
          )}
        </div>
        {needsDeclaration && (
          <div className="space-y-4 lg:border-l lg:border-separator lg:pl-6">
            <div className="text-xs uppercase tracking-wider text-accent">A separate signature: {ONE_ASSOCIATION.title.toLowerCase()}</div>
            <TextBox text={ONE_ASSOCIATION} />
            <label htmlFor="cm-decl-agree" className="flex items-start gap-2 text-sm cursor-pointer">
              <Checkbox id="cm-decl-agree" checked={declAgreed} onCheckedChange={(v) => setDeclAgreed(v === true)} className="mt-0.5" />
              <span>{ONE_ASSOCIATION.agreement}</span>
            </label>
            <div className="space-y-1.5">
              <Label htmlFor="cm-decl-name">Sign the declaration by writing your full name</Label>
              <Input id="cm-decl-name" value={declName} onChange={(e) => setDeclName(e.target.value)} placeholder="Your full name" autoComplete="off" className="font-serif text-lg h-11" />
            </div>
          </div>
        )}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button variant="solid" className="h-11 lg:h-10" disabled={!ready || busy} onClick={submit}>{busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : 'Sign and send'}</Button>
        <span className="text-xs text-muted-foreground">The time is recorded with your signature.</span>
      </div>
    </section>
  );
}
