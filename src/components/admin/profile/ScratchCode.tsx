import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Gift, RotateCcw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import logoMark from '@/assets/logo-white.svg';
import fullLogoWhite from '@/assets/full_logo_white.svg.asset.json';

// =====================================================================
// A MEMBER CODE IN A SEALED PACK (Step 119; a scratch card in Step 116),
// in My Profile > Membership > Member exclusive benefits.
// ---------------------------------------------------------------------
// Each partner company's code waits in a sealed pack in the Society's
// colour, with the full Minerva logo. Opening it is a moment of its own,
// as a card pack opens in a football video game, drawn simply: the pack
// comes forward on a dark stage, lifts while a soft light gathers behind
// it, opens with a flash, and the code's card turns over into view with
// one shine across it. Then it is the member's: Copy, and Done. Skip, or
// Esc, goes straight to the card. Since the President's review: no
// borders, no light rays, no sparks, one glow.
//
// Step 120: the sealed tile reads at once as a button with a code under
// it (the code as dots, a white "Reveal code" button, a light passing
// over it now and then); the opening is a fifth slower; and an opened
// code can be opened again ("Open again" beside Copy), as the President
// asked.
//
// IT IS REMEMBERED for each member and each code, on every device
// (member_benefit_reveals, written by reveal_member_benefit, called at
// the burst): an opened code is shown uncovered the next time. A new code
// from the same company comes sealed again.
//
// The stage is a dialog in a portal (focus kept inside it, Esc closes
// it), rendered only while open. Every movement is transform and opacity
// (index.css, Step 119 block), and none of it plays under reduced
// motion: the card is simply there.
// =====================================================================

/**
 * The moments of the opening, in milliseconds from the tap. Step 120: a
 * fifth slower than Step 119's (950, 380, 700), as the President asked, so
 * the reveal reads as deliberate rather than quick.
 */
export const PACK_TIMING = { charge: 1140, burst: 460, settle: 840 } as const;

type Phase = 'sealed' | 'charge' | 'burst' | 'card';

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function ScratchCode({ code, name, logo, revealed: initiallyRevealed, onReveal }: {
  code: string;
  /** The company, for the labels a screen reader hears. */
  name: string;
  /** The company's logo, on the card once it turns over. */
  logo?: string | null;
  /** Opened before (the database remembers it). */
  revealed: boolean;
  /** Remember that it has been opened. */
  onReveal: () => void;
}) {
  const { toast } = useToast();
  const [revealed, setRevealed] = useState(initiallyRevealed);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('sealed');
  const [copied, setCopied] = useState(false);
  const timers = useRef<number[]>([]);
  const remembered = useRef(initiallyRevealed);

  // A new code (or one opened on another device) arrives with the list.
  useEffect(() => {
    if (initiallyRevealed) { remembered.current = true; setRevealed(true); }
  }, [initiallyRevealed]);
  useEffect(() => () => { timers.current.forEach((t) => window.clearTimeout(t)); }, []);

  const remember = useCallback(() => {
    if (remembered.current) return;
    remembered.current = true;
    onReveal();
  }, [onReveal]);

  const later = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)); };

  /**
   * The pack opens: the stage, the charge, the burst, the card. Step 120:
   * an opened code can be opened again, as often as the member likes
   * ("Open again" beside Copy); only the first opening is remembered.
   */
  const openPack = () => {
    if (open) return;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setOpen(true);
    if (reducedMotion()) { remember(); setPhase('card'); setRevealed(true); return; }
    setPhase('charge');
    later(PACK_TIMING.charge, () => { remember(); setPhase('burst'); });
    later(PACK_TIMING.charge + PACK_TIMING.burst, () => { setPhase('card'); setRevealed(true); });
  };

  /** Straight to the card. */
  const skip = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    remember();
    setPhase('card');
    setRevealed(true);
  };

  const close = () => {
    if (phase !== 'card') skip();
    setOpen(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ title: 'The code could not be copied', description: 'Select it and copy it by hand.', variant: 'destructive' });
    }
  };

  return (
    <div className="flex items-center gap-2" data-scratch-code={revealed ? 'revealed' : 'covered'}>
      {revealed && !open ? (
        <>
          <code className="block min-w-0 flex-1 select-all truncate rounded-lg border border-dashed border-accent/40 bg-accent/5 px-3 py-2 text-center font-body text-base font-semibold tracking-wider text-accent">
            {code}
          </code>
          <Button data-ro type="button" size="sm" variant="outline" className="h-11 shrink-0 lg:h-10" onClick={() => void copy()} aria-label={`Copy the code for ${name}`}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          {/* Step 120: the opening, again, whenever the member likes. */}
          <Button data-ro data-pack-replay type="button" size="sm" variant="ghost" className="h-11 shrink-0 px-2.5 text-muted-foreground hover:text-accent lg:h-10" onClick={openPack} aria-label={`Open the pack for ${name} again`} title="Open the pack again">
            <RotateCcw aria-hidden="true" />
            <span className="hidden sm:inline">Open again</span>
          </Button>
        </>
      ) : (
        // The sealed pack, in the tile. The code is not in the page until
        // the pack is opened (aria-hidden={!revealed} on the card below).
        // Step 120: unmistakably a button with a code under it: the hidden
        // code as dots, a white "Reveal code" button on the right, and a
        // light passing over the pack now and then.
        <button
          type="button"
          data-ro
          data-pack-open
          onClick={openPack}
          aria-label={`Reveal the code for ${name}`}
          className="mpack-tile group relative flex min-h-[3.75rem] min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-lg py-2.5 pl-3 pr-2.5 text-left font-body text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2"
        >
          <img src={logoMark} alt="" width={32} height={32} className="h-8 w-8 shrink-0 object-contain" />
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] uppercase tracking-[0.16em] opacity-80">Member code</span>
            <span className="mpack-tile__mask block overflow-hidden whitespace-nowrap text-base leading-tight" aria-hidden="true">&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;</span>
          </span>
          <span className="mpack-tile__cta relative inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-medium text-accent" aria-hidden="true">
            <Sparkles className="h-4 w-4" />
            Reveal code
          </span>
          <span className="mpack-tile__sheen" aria-hidden="true" />
        </button>
      )}

      <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
        <DialogContent className="mpack-stage max-w-none border-0 bg-transparent p-0 shadow-none sm:max-w-none" data-pack-phase={phase}>
          <DialogTitle className="sr-only">Your member code for {name}</DialogTitle>
          <DialogDescription className="sr-only">{phase === 'card' ? `The code is ${code}.` : 'Opening your pack.'}</DialogDescription>
          <div className="mpack" data-phase={phase}>
            <span className="mpack__glow" aria-hidden="true" />

            {phase !== 'card' && (
              <div className="mpack__pack" aria-hidden="true">
                <span className="mpack__half mpack__half--top"><span className="mpack__face" /></span>
                <span className="mpack__half mpack__half--bottom"><span className="mpack__face" /></span>
                <img className="mpack__logo" src={fullLogoWhite.url} alt="" width={160} height={160} />
              </div>
            )}

            <span className="mpack__flash" aria-hidden="true" />

            {phase === 'card' && (
              <div className="mpack__card" aria-hidden={!revealed}>
                <div className="mpack__cardinner">
                  <div className="flex h-14 items-center justify-center">
                    {logo
                      ? <img src={logo} alt="" className="max-h-12 max-w-[70%] object-contain" />
                      : <span className="flex items-center gap-2 text-accent"><Gift className="h-5 w-5" aria-hidden="true" /><span className="font-serif text-xl">{name}</span></span>}
                  </div>
                  <p className="mt-3 font-body text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Your member code</p>
                  <p className="mt-2 break-all font-body text-2xl font-semibold tracking-wider text-accent select-all" data-pack-code>{code}</p>
                  <p className="mt-3 font-body text-xs text-muted-foreground">For you alone: please keep it within Minerva.</p>
                  <span className="mpack__cardshine" aria-hidden="true" />
                </div>
              </div>
            )}

            <div className="mpack__actions">
              {phase === 'card' ? (
                <>
                  <Button data-ro type="button" className="h-11" onClick={() => void copy()} aria-label={`Copy the code for ${name}`}>
                    {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                    {copied ? 'Copied' : 'Copy code'}
                  </Button>
                  <Button data-ro type="button" variant="outline" className="h-11 border-white/60 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={close}>Done</Button>
                </>
              ) : (
                <Button data-ro type="button" variant="ghost" className="h-11 text-white/80 hover:bg-white/10 hover:text-white" onClick={skip}>Skip</Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default ScratchCode;
