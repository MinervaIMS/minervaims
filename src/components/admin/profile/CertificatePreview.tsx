import { useEffect, useRef, useState } from 'react';
import { Award, Expand } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { ownCertificatePreview } from '@/lib/certificate-api';
import { A4_ASPECT_RATIO, loadPdfJs } from '@/lib/pdfjs';
import { useTiltLight } from '@/components/admin/motion/useTiltLight';
import { growFrom, play, prefersLessMotion } from '@/lib/motion';

// =====================================================================
// THE CERTIFICATE ITSELF, IN SMALL (Step 120), on My Profile > Membership.
// ---------------------------------------------------------------------
// The card used to describe the certificate ("Certifies your role as",
// the role, the semester, who signs it); the President asked to see the
// certificate instead. This is its first page, drawn from the very PDF
// the member downloads (membership-certificate `own-preview`, a read that
// issues nothing): the issued certificate as it downloads, or, before the
// first download, the certificate as it will be, its number to come.
//
// Pressed, it opens larger in a window. The PDF is asked for once the
// card is on screen and kept in memory for the visit (nothing is stored
// in the browser), so coming back to the page draws it at once.
// =====================================================================

const memory = new Map<string, ArrayBuffer>();

async function drawPage(data: ArrayBuffer, canvas: HTMLCanvasElement, cssWidth: number): Promise<void> {
  const pdfjs = await loadPdfJs();
  // pdf.js takes the buffer over: it is given a copy, so the one kept in
  // memory can draw the page again.
  const doc = await pdfjs.getDocument({ data: data.slice(0) }).promise;
  const page = await doc.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const dpr = Math.min(3, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const scale = (cssWidth * dpr) / base.width;
  const viewport = page.getViewport({ scale });
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  await page.render({ canvasContext: ctx, viewport }).promise;
}

/** One sheen across the certificate, left to right (nothing under reduced motion). */
function sweep(el: HTMLElement, delay = 0): void {
  if (prefersLessMotion()) return;
  play(el, [
    { transform: 'translate3d(-130%, 0, 0) skewX(-18deg)', opacity: 0 },
    { transform: 'translate3d(-40%, 0, 0) skewX(-18deg)', opacity: 1, offset: 0.35 },
    { transform: 'translate3d(130%, 0, 0) skewX(-18deg)', opacity: 0 },
  ], { duration: 1400, delay, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' });
}

export function CertificatePreview({ version, label }: {
  /** Changes when the certificate does (its number once issued), so a new one is drawn. */
  version: string;
  /** What the picture is, for a screen reader: the role and the semester. */
  label: string;
}) {
  const { session, user } = useAuth();
  const key = `${user?.id ?? 'anon'}:${version}`;
  const box = useRef<HTMLButtonElement>(null);
  const small = useRef<HTMLCanvasElement>(null);
  const large = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState<ArrayBuffer | null>(() => memory.get(key) ?? null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'failed'>(memory.has(key) ? 'ready' : 'idle');
  const [open, setOpen] = useState(false);
  // Step 122: the certificate catches the light. It tilts and
  // glares under the pointer, a sheen crosses it once when it is drawn, and
  // pressed, it grows out of its card into the window.
  useTiltLight(box, state === 'ready');
  const sheen = useRef<HTMLSpanElement>(null);
  const largeBox = useRef<HTMLDivElement>(null);
  const largeSheen = useRef<HTMLSpanElement>(null);
  // In its window too, where the certificate is large enough to hold the light.
  const [largeReady, setLargeReady] = useState(false);
  useTiltLight(largeBox, open && largeReady);
  const opener = useRef<DOMRect | null>(null);

  // Asked for once the card is on screen.
  useEffect(() => {
    if (data || !session) return undefined;
    const el = box.current;
    if (!el) return undefined;
    let cancelled = false;
    const load = () => {
      setState('loading');
      ownCertificatePreview(session)
        .then((buf) => { if (cancelled) return; memory.set(key, buf); setData(buf); setState('ready'); })
        .catch(() => { if (!cancelled) setState('failed'); });
    };
    if (typeof IntersectionObserver === 'undefined') { load(); return () => { cancelled = true; }; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); load(); }
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => { cancelled = true; io.disconnect(); };
  }, [data, session, key]);

  useEffect(() => {
    if (!data || !small.current || !box.current) return;
    void drawPage(data, small.current, box.current.clientWidth || 160)
      .then(() => { if (sheen.current) sweep(sheen.current, 260); })
      .catch(() => setState('failed'));
  }, [data]);

  useEffect(() => {
    if (!open) setLargeReady(false);
    if (!open || !data) return;
    // The window's canvas exists once the dialog has opened.
    const id = window.requestAnimationFrame(() => {
      const c = large.current;
      if (largeBox.current) growFrom(largeBox.current, opener.current, 460);
      if (c) void drawPage(data, c, Math.min(560, window.innerWidth - 48))
        .then(() => { setLargeReady(true); if (largeSheen.current) sweep(largeSheen.current, 120); })
        .catch(() => undefined);
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, data]);

  return (
    <>
      <button
        ref={box}
        type="button"
        data-ro
        data-certificate-preview={state}
        onClick={() => { if (state === 'ready') { opener.current = box.current?.getBoundingClientRect() ?? null; setOpen(true); } }}
        aria-label={`Your certificate: ${label}. Open it larger`}
        disabled={state !== 'ready'}
        className="cert-lit group relative block w-full overflow-hidden rounded-[3px] bg-white text-left shadow-[0_1px_2px_rgba(0,0,0,0.08),0_8px_22px_-10px_hsl(var(--accent)/0.35)] ring-1 ring-black/5 transition-shadow duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default"
        style={{ aspectRatio: `1 / ${A4_ASPECT_RATIO}` }}
      >
        <canvas ref={small} className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true" />
        {/* The light on the paper (Step 124): felt as shading around where it
            falls, moving with the pointer; and a sheen that crosses it once. */}
        <span className="lit lit--paper" aria-hidden="true"><span className="lit__shade" data-lit="shade" /><span className="lit__glare" data-lit="glare" /></span>
        <span ref={sheen} className="cert-sheen" aria-hidden="true" />
        {state !== 'ready' && (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted/30 text-muted-foreground" aria-hidden="true">
            <Award className={`h-6 w-6 text-accent/60 ${state === 'loading' ? 'motion-safe:animate-pulse' : ''}`} />
            <span className="px-2 text-center text-[11px] leading-tight">{state === 'failed' ? 'The preview could not be drawn' : 'Drawing your certificate'}</span>
          </span>
        )}
        {state === 'ready' && (
          <span className="pointer-events-none absolute bottom-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-background/90 text-accent opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true">
            <Expand className="h-3.5 w-3.5" />
          </span>
        )}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] w-[calc(100%-1.5rem)] max-w-[600px] overflow-y-auto p-4 sm:p-6">
          <DialogTitle className="font-serif text-xl font-normal text-accent">Your membership certificate</DialogTitle>
          <DialogDescription className="text-sm">{label}</DialogDescription>
          <div ref={largeBox} className="cert-lit relative mx-auto mt-2 w-full overflow-hidden rounded-[3px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.08),0_16px_40px_-18px_hsl(var(--accent)/0.45)] ring-1 ring-black/5" style={{ maxWidth: 560 }} data-motion>
            <canvas ref={large} className="block h-auto w-full" aria-hidden="true" />
            <span className="lit lit--paper" aria-hidden="true"><span className="lit__shade" data-lit="shade" /><span className="lit__glare" data-lit="glare" /></span>
            <span ref={largeSheen} className="cert-sheen" aria-hidden="true" />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default CertificatePreview;
