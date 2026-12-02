import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

// =====================================================================
// A MEMBER CODE UNDER A SCRATCH CARD (Step 116), in My Profile >
// Membership > Member exclusive benefits.
// ---------------------------------------------------------------------
// Each partner company's code is covered by a panel in the Society's
// colour, as on a scratch card. The member scratches it with the pointer
// or a finger; once about half is cleared the rest falls away and the
// code is theirs. The Reveal button beside it (and Enter or Space on the
// panel) scratches it for them in one stroke, so nobody needs a mouse.
//
// IT IS REMEMBERED for each member and each code, on every device
// (member_benefit_reveals, written by reveal_member_benefit): a scratched
// code is shown uncovered the next time. A new code from the same
// company is covered again.
//
// The motion is transform and opacity only, and none of it plays under
// reduced motion: the panel simply goes.
// =====================================================================

const BRUSH = 16;          // the scratch's radius, in CSS pixels
const CLEARED = 0.5;       // the share of the panel that uncovers the rest

function accentColour(el: Element, name: string, alpha = 1): string {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  return v ? `hsl(${v} / ${alpha})` : `rgba(28, 16, 77, ${alpha})`;
}

export function ScratchCode({ code, name, revealed: initiallyRevealed, onReveal }: {
  code: string;
  /** The company, for the labels a screen reader hears. */
  name: string;
  /** Scratched before (the database remembers it). */
  revealed: boolean;
  /** Remember that it has been scratched. */
  onReveal: () => void;
}) {
  const { toast } = useToast();
  const [revealed, setRevealed] = useState(initiallyRevealed);
  const [fading, setFading] = useState(false);
  const [justRevealed, setJustRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const moves = useRef(0);
  const done = useRef(initiallyRevealed);

  // A new code (or one scratched on another device) arrives with the list.
  useEffect(() => {
    if (initiallyRevealed) { done.current = true; setRevealed(true); }
  }, [initiallyRevealed]);

  const still = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  /** The panel, drawn at the box's size. */
  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box || done.current) return;
    const w = box.clientWidth;
    const h = box.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    // The Society's colour, with a sheen across it and fine diagonal lines,
    // as the foil of a scratch card.
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, accentColour(box, '--accent', 1));
    g.addColorStop(0.5, accentColour(box, '--accent', 0.88));
    g.addColorStop(1, accentColour(box, '--accent', 1));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    for (let x = -h; x < w; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + h, 0);
      ctx.stroke();
    }
    const font = getComputedStyle(box).fontFamily || 'sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.font = `600 11px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SCRATCH TO REVEAL', w / 2, h / 2);
    moves.current = 0;
  }, []);

  useEffect(() => {
    if (revealed) return undefined;
    paint();
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return undefined;
    let width = box.clientWidth;
    const ro = new ResizeObserver(() => {
      if (box.clientWidth === width) return;
      width = box.clientWidth;
      paint();
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [revealed, paint]);

  /** Uncovered: the panel falls away and the choice is remembered. */
  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    onReveal();
    if (still()) { setRevealed(true); setJustRevealed(true); return; }
    setFading(true);
    window.setTimeout(() => { setRevealed(true); setJustRevealed(true); setFading(false); }, 320);
  }, [onReveal]);

  /** How much of the panel is cleared, sampled. */
  const cleared = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !canvas.width || !canvas.height) return 0;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let clear = 0;
    let all = 0;
    for (let i = 3; i < data.length; i += 4 * 8) { all += 1; if (data[i] < 128) clear += 1; }
    return all ? clear / all : 0;
  };

  const scratch = (x: number, y: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = BRUSH * 2;
    ctx.beginPath();
    const from = last.current ?? { x, y };
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(x + 0.01, y);
    ctx.stroke();
    last.current = { x, y };
    moves.current += 1;
    if (moves.current % 6 === 0 && cleared() >= CLEARED) finish();
  };

  /** The pointer's place on the panel, in its own CSS pixels (correct under the workspace's zoom too). */
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const r = canvas.getBoundingClientRect();
    const box = boxRef.current;
    const w = box?.clientWidth || r.width;
    const h = box?.clientHeight || r.height;
    return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h };
  };

  /** One stroke across the panel, for the button and the keyboard. */
  const autoScratch = () => {
    if (done.current) return;
    const box = boxRef.current;
    if (!box || still()) { finish(); return; }
    const w = box.clientWidth;
    const h = box.clientHeight;
    const rows = Math.max(2, Math.ceil(h / (BRUSH * 1.4)));
    const points: { x: number; y: number }[] = [];
    for (let i = 0; i <= rows; i += 1) {
      const y = (i / rows) * h;
      points.push(i % 2 === 0 ? { x: -BRUSH, y } : { x: w + BRUSH, y });
    }
    const start = performance.now();
    const length = 520;
    last.current = points[0];
    const step = (t: number) => {
      if (done.current) return;
      const p = Math.min(1, (t - start) / length);
      const pos = p * (points.length - 1);
      const i = Math.min(points.length - 2, Math.floor(pos));
      const f = pos - i;
      scratch(points[i].x + (points[i + 1].x - points[i].x) * f, points[i].y + (points[i + 1].y - points[i].y) * f);
      if (p < 1) requestAnimationFrame(step);
      else finish();
    };
    requestAnimationFrame(step);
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
      <div ref={boxRef} className="relative min-w-0 flex-1 overflow-hidden rounded-lg font-body">
        <code
          aria-hidden={!revealed}
          className={`block truncate rounded-lg border border-dashed border-accent/40 bg-accent/5 px-3 py-2 text-center font-body text-base font-semibold tracking-wider text-accent ${revealed ? 'select-all' : 'select-none'} ${justRevealed ? 'animate-in fade-in-0 zoom-in-95 duration-300 motion-reduce:animate-none' : ''}`}
        >
          {code}
        </code>
        {!revealed && (
          <canvas
            ref={canvasRef}
            role="button"
            tabIndex={0}
            data-ro
            aria-label={`Scratch to reveal the code for ${name}`}
            className={`absolute inset-0 h-full w-full cursor-pointer touch-none rounded-lg transition-opacity duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 motion-reduce:transition-none ${fading ? 'opacity-0' : 'opacity-100'}`}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = null; const p = at(e); scratch(p.x, p.y); }}
            onPointerMove={(e) => { if (e.buttons === 0 && e.pointerType === 'mouse') return; if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const p = at(e); scratch(p.x, p.y); }}
            onPointerUp={(e) => { last.current = null; if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); if (cleared() >= CLEARED) finish(); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); autoScratch(); } }}
          />
        )}
      </div>
      {revealed ? (
        <Button data-ro type="button" size="sm" variant="outline" className="h-11 shrink-0 lg:h-10" onClick={() => void copy()} aria-label={`Copy the code for ${name}`}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      ) : (
        <Button data-ro type="button" size="sm" variant="outline" className="h-11 shrink-0 lg:h-10" onClick={autoScratch} disabled={fading} aria-label={`Reveal the code for ${name}`}>
          <Sparkles aria-hidden="true" />
          Reveal
        </Button>
      )}
      <span className="sr-only" aria-live="polite">{justRevealed ? `The code for ${name} is ${code}.` : ''}</span>
    </div>
  );
}

export default ScratchCode;
