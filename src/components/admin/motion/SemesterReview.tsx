import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2, Pause, Play, X } from 'lucide-react';
import fullLogoWhite from '@/assets/full_logo_white.svg.asset.json';
import { useAuth } from '@/contexts/AuthContext';
import { prefersLessMotion } from '@/lib/motion';
import { buildSky, skyNight, type SkyMap } from '@/lib/milan-sky';
import { SKY_DATA } from '@/lib/milan-sky-data';
import { storyNumber, storyScenes, type StoryRole, type StoryScene } from '@/lib/semester-review';
import { UsedTicket } from '@/components/admin/events/EventTicket';
import { NightAlumniGlobe } from '@/components/AlumniGlobe';
import { paintSky } from '@/components/admin/motion/sky-draw';
import { cardTicket, loadStoryData, type StoryData } from '@/components/admin/motion/semester-story';
import { useStoryShare } from '@/components/admin/motion/useStoryShare';

// =====================================================================
// YOUR SEMESTER, IN REVIEW (Step 123b). Opened from My Profile >
// Commitment: a short story of the member's semester told in their own
// records and the Society's, on the sky over Milan on a December night
// (src/lib/milan-sky.ts), with the full logo, the Society's purple a
// little softer, and the words of src/lib/semester-review.ts. Each part
// stays a few seconds and moves on by itself; a tap or the arrow keys
// move through it, Escape closes it, and Download saves every part as a
// picture. Transform and opacity only; under reduced motion nothing
// moves and the parts wait for a tap. Nothing is written anywhere.
// =====================================================================

const SCENE_MS = 4200;
const SOCIETY_MS = 6200;

export interface SemesterReviewProps {
  semesterKey: string;
  label: string;
  firstName: string | null;
  roles: StoryRole[];
  /** The member's published reports dated in the semester. */
  mine: { title: string; role: string | null }[];
  /** A Board preview before members can open it. */
  preview?: string | null;
  onClose: () => void;
}

/** The night's sky behind the story, at the screen's own size, with its brightest stars twinkling. */
function StorySky({ semesterKey }: { semesterKey: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [twinkles, setTwinkles] = useState<{ x: number; y: number; size: number; rgb: string; d: number; delay: number; amp: number }[]>([]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const when = skyNight(semesterKey);
    const draw = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const map: SkyMap = buildSky(SKY_DATA, { width: canvas.width, height: canvas.height, when });
      const ctx = canvas.getContext('2d');
      if (ctx) { ctx.clearRect(0, 0, canvas.width, canvas.height); paintSky(ctx, SKY_DATA, map); }
      // The bright stars scintillate, the more the lower they stand; a planet shines steadily.
      const bright = map.stars.filter((s) => !s.planet && s.mag < 1.9).slice(-18);
      setTwinkles(bright.map((s, i) => ({
        x: s.x / dpr, y: s.y / dpr, size: Math.max(10, (s.r / dpr) * 9),
        rgb: s.rgb.join(', '), d: 1.6 + ((i * 0.618) % 1) * 1.8, delay: ((i * 0.37) % 1) * 2.4,
        amp: Math.min(0.85, 0.35 + Math.max(0, 30 - s.alt) / 50),
      })));
    };
    draw();
    let timer = 0;
    const onResize = () => { window.clearTimeout(timer); timer = window.setTimeout(draw, 180); };
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('resize', onResize); window.clearTimeout(timer); };
  }, [semesterKey]);
  return (
    <>
      <canvas ref={canvasRef} className="semester-review__sky" aria-hidden />
      <div aria-hidden className="absolute inset-0 pointer-events-none">
        {twinkles.map((t, i) => (
          <span
            key={i}
            className="sr-twinkle"
            style={{
              left: t.x, top: t.y, width: t.size, height: t.size,
              background: `radial-gradient(circle, rgba(${t.rgb}, 0.95) 0%, rgba(${t.rgb}, 0.28) 22%, rgba(${t.rgb}, 0) 62%)`,
              '--sr-d': `${t.d.toFixed(2)}s`, '--sr-delay': `${t.delay.toFixed(2)}s`, '--sr-amp': t.amp.toFixed(2),
            } as CSSProperties}
          />
        ))}
      </div>
    </>
  );
}

function Kicker({ children, delay = 0 }: { children: string; delay?: number }) {
  return <p className="sr-in text-[11px] uppercase tracking-[0.24em] text-accent-foreground/70 sm:text-xs" style={{ animationDelay: `${delay}s` }}>{children}</p>;
}

function Scene({ scene }: { scene: StoryScene }) {
  switch (scene.kind) {
    case 'open':
      return (
        <>
          <img src={fullLogoWhite.url} alt="Minerva Investment Management Society" className="sr-logo h-48 w-48 object-contain sm:h-60 sm:w-60" />
          <h2 className="sr-in mt-6 font-serif text-5xl leading-none sm:text-7xl" style={{ animationDelay: '0.45s' }}>{scene.label}</h2>
          <p className="sr-in mt-5 max-w-md font-serif text-xl italic leading-snug text-accent-foreground/90 sm:text-2xl" style={{ animationDelay: '0.75s' }}>{scene.thanks}</p>
        </>
      );
    case 'role':
      return (
        <>
          <Kicker>{scene.kicker}</Kicker>
          {/* Step 124: the role of the semester alone, in white, and its thank-you. */}
          <div className="sr-in mt-6 max-w-lg" style={{ animationDelay: '0.25s' }} data-story-role>
            {scene.roles.map((r) => <p key={r} className="font-serif text-4xl leading-tight sm:text-5xl">{r}</p>)}
          </div>
          <p className="sr-in mt-7 max-w-md font-serif text-xl italic leading-snug text-accent-foreground/85 sm:text-2xl" style={{ animationDelay: '0.75s' }} data-story-role-thanks>{scene.thanks}</p>
        </>
      );
    case 'events':
      return (
        <>
          <Kicker>{scene.kicker}</Kicker>
          <p className="sr-in mt-3 max-w-lg font-serif text-3xl leading-tight sm:text-4xl" style={{ animationDelay: '0.15s' }}>{scene.headline}</p>
          <div className="relative mt-10 h-[15rem] w-full max-w-lg sm:h-[19rem]">
            {scene.cards.slice(0, 7).map((card, i, all) => {
              const n = all.length;
              const angle = n === 1 ? 0 : -22 + (44 * i) / (n - 1);
              return (
                <div
                  key={`${card.title}-${i}`}
                  className="sr-fan absolute bottom-0 left-[calc(50%-4.25rem)] h-[12.75rem] w-[8.5rem] sm:left-[calc(50%-5.25rem)] sm:h-[15.75rem] sm:w-[10.5rem]"
                  style={{ '--fan': `${angle}deg`, animationDelay: `${0.35 + i * 0.07}s`, transformOrigin: '50% 140%' } as CSSProperties}
                  data-motion
                >
                  <div className="sr-rim h-full"><UsedTicket ticket={cardTicket(card, i)} /></div>
                </div>
              );
            })}
          </div>
        </>
      );
    case 'reports':
      return (
        <>
          <Kicker>{scene.kicker}</Kicker>
          <p className="sr-in mt-3 max-w-lg font-serif text-3xl leading-tight sm:text-4xl" style={{ animationDelay: '0.15s' }}>{scene.headline}</p>
          <ul className="mt-7 w-full max-w-md space-y-3 text-left">
            {scene.items.map((r, i) => (
              <li key={`${r.title}-${i}`} className="sr-in flex items-start gap-3 rounded-xl bg-accent-foreground/10 px-4 py-3" style={{ animationDelay: `${0.3 + i * 0.16}s` }}>
                <span className="mt-1 h-8 w-1 shrink-0 rounded-full bg-accent-foreground/60" />
                <span className="min-w-0">
                  <span className="block font-serif text-lg leading-snug">{r.title}</span>
                  <span className="mt-0.5 block text-[12px] text-accent-foreground/70">{r.meta}</span>
                </span>
              </li>
            ))}
          </ul>
          {scene.more > 0 && <p className="sr-in mt-4 font-serif text-lg italic text-accent-foreground/75" style={{ animationDelay: `${0.3 + scene.items.length * 0.16}s` }}>and {storyNumber(scene.more)} more</p>}
        </>
      );
    case 'division':
      return (
        <>
          <Kicker>{scene.kicker}</Kicker>
          <div className="mt-8 flex flex-col items-center gap-7">
            {scene.figures.map((f, i) => (
              <div key={f.label} className="sr-in" style={{ animationDelay: `${0.2 + i * 0.2}s` }}>
                <p className="font-serif text-6xl leading-none sm:text-7xl">{storyNumber(f.value)}</p>
                <p className="mt-2 text-sm text-accent-foreground/75">{f.label}</p>
              </div>
            ))}
          </div>
        </>
      );
    case 'society':
      return (
        <>
          <Kicker>{scene.kicker}</Kicker>
          <div className="mt-6 flex flex-wrap items-start justify-center gap-x-10 gap-y-4">
            {scene.figures.map((f, i) => (
              <div key={f.label} className="sr-in" style={{ animationDelay: `${0.2 + i * 0.2}s` }}>
                <p className="font-serif text-5xl leading-none sm:text-6xl">{storyNumber(f.value)}</p>
                <p className="mt-2 max-w-[11rem] text-sm leading-snug text-accent-foreground/75">{f.label}</p>
              </div>
            ))}
          </div>
          <div className="sr-globe mt-6 h-56 w-56 sm:h-72 sm:w-72" style={{ animationDelay: '0.55s' }}>
            <NightAlumniGlobe still={prefersLessMotion()} />
          </div>
          <p className="sr-in mt-3 font-serif text-4xl leading-none sm:text-5xl" style={{ animationDelay: '0.8s' }}>{storyNumber(scene.alumni)}</p>
          <p className="sr-in mt-2 text-sm text-accent-foreground/75" style={{ animationDelay: '0.9s' }}>{scene.alumni === 1 ? 'alumnus across the world' : 'alumni across the world'}</p>
        </>
      );
    case 'close':
      return (
        <>
          <img src={fullLogoWhite.url} alt="" aria-hidden className="sr-press h-44 w-44 object-contain sm:h-56 sm:w-56" />
          <h2 className="sr-in mt-6 max-w-xl font-serif text-4xl leading-tight sm:text-5xl" style={{ animationDelay: '0.45s' }}>{scene.title}</h2>
          <p className="sr-in mt-4 max-w-md text-[15px] leading-relaxed text-accent-foreground/80" style={{ animationDelay: '0.7s' }}>{scene.line}</p>
        </>
      );
    default:
      return null;
  }
}

export function SemesterReview({ semesterKey, label, firstName, roles, mine, preview = null, onClose }: SemesterReviewProps) {
  const { session } = useAuth();
  const stories = useStoryShare();
  const still = useMemo(() => prefersLessMotion(), []);
  const [data, setData] = useState<StoryData | null>(null);
  const [at, setAt] = useState(0);
  // Step 130 (WCAG 2.2.2): the story moves on by itself, so it can be
  // paused, and resumed from the start of the part being read.
  const [paused, setPaused] = useState(false);
  const [run, setRun] = useState(0);
  const togglePause = useCallback(() => {
    setPaused((p) => {
      if (p) setRun((r) => r + 1);
      return !p;
    });
  }, []);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    loadStoryData(session, semesterKey).then((d) => { if (live) setData(d); }).catch(() => { if (live) setData({ stats: null, attended: [] }); });
    return () => { live = false; };
  }, [session, semesterKey]);

  const scenes = useMemo(() => storyScenes({
    label, firstName, roles,
    attended: (data?.attended ?? []).map((t) => ({ title: t.title, date: (t.start_at || t.date).slice(0, 10), kind: t.event_type, online: t.online })),
    mine, stats: data?.stats ?? null,
  }), [label, firstName, roles, data, mine]);
  const ready = data !== null;
  const index = Math.min(at, scenes.length - 1);
  const scene = scenes[index];
  const last = index >= scenes.length - 1;
  const duration = scene.kind === 'society' ? SOCIETY_MS : SCENE_MS;

  const next = useCallback(() => setAt((i) => Math.min(i + 1, scenes.length - 1)), [scenes.length]);
  const back = useCallback(() => setAt((i) => Math.max(0, i - 1)), []);

  // Each part moves on by itself (never before the story's parts are known).
  useEffect(() => {
    if (still || last || !ready || paused) return undefined;
    const t = window.setTimeout(next, duration);
    return () => window.clearTimeout(t);
  }, [index, still, last, ready, paused, run, next, duration]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') back();
      else if (e.key === 'p' || e.key === 'P' || e.key === 'k' || e.key === 'K') togglePause();
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); previous?.focus?.(); };
  }, [onClose, next, back, togglePause]);

  // Step 124: the story's own button shares it as Instagram stories (useStoryShare).
  const save = () => {
    if (!ready) return;
    void stories.run(semesterKey, async () => ({ scenes, opts: { label, semesterKey, attended: data?.attended ?? [] } }));
  };
  const saving = stories.busy;

  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="semester-review fixed inset-0 z-[90] overflow-hidden bg-black text-accent-foreground outline-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Your ${label}, in review`}
      data-semester-review
      data-motion
    >
      <div className="fitbg" aria-hidden="true">
        <span className="fitbg__glow fitbg__glow--a" />
        <span className="fitbg__glow fitbg__glow--b" />
        <span className="fitbg__horizon" />
      </div>
      <StorySky semesterKey={semesterKey} />
      <div className="semester-review__veil" aria-hidden />
      {/* The parts, as bars along the top. */}
      <div className="absolute inset-x-4 top-4 z-10 flex gap-1.5 sm:inset-x-8 sm:top-6" aria-hidden>
        {scenes.map((s, i) => (
          <span key={`${s.kind}-${i}`} className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-accent-foreground/20">
            <span
              key={i === index ? `run-${index}-${run}` : `idle-${i}`}
              className={`absolute inset-0 origin-left rounded-full bg-accent-foreground ${i === index && !still && !last && ready ? 'semester-review__fill' : ''}`}
              style={{ transform: `scaleX(${i < index || (i === index && (still || last)) ? 1 : 0})`, animationDuration: `${duration}ms`, animationPlayState: paused ? 'paused' : undefined }}
            />
          </span>
        ))}
      </div>
      <div className="absolute right-2 top-7 z-20 flex items-center gap-1 sm:right-6 sm:top-10">
        {!still && !last && (
          <button type="button" onClick={togglePause} className="flex h-11 w-11 items-center justify-center rounded-full text-accent-foreground/80 hover:text-accent-foreground" aria-label={paused ? 'Play the story' : 'Pause the story'} title={paused ? 'Play (P)' : 'Pause (P)'} data-story-pause>
            {paused ? <Play className="h-5 w-5" aria-hidden /> : <Pause className="h-5 w-5" aria-hidden />}
          </button>
        )}
        <button type="button" onClick={save} disabled={!ready || saving} className="flex h-11 w-11 items-center justify-center rounded-full text-accent-foreground/80 hover:text-accent-foreground disabled:opacity-50" aria-label={stories.label} title={stories.label} data-story-download>
          {saving ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Download className="h-5 w-5" aria-hidden />}
        </button>
        <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full text-accent-foreground/80 hover:text-accent-foreground" aria-label="Close">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      {preview && (
        <p className="absolute inset-x-6 bottom-5 z-20 text-center text-[12px] text-accent-foreground/65" data-story-preview>{preview}</p>
      )}
      {/* A tap on the left goes back, anywhere else moves on. */}
      <button type="button" aria-label="Back" className="absolute inset-y-0 left-0 z-[5] w-1/3 cursor-w-resize" onClick={back} />
      <button type="button" aria-label={last ? 'Close' : 'Next'} className="absolute inset-y-0 right-0 z-[5] w-2/3 cursor-e-resize" onClick={last ? onClose : next} />

      <div key={`${scene.kind}-${index}`} className="pointer-events-none relative z-[6] flex h-full flex-col items-center justify-center px-6 text-center" data-scene={scene.kind} aria-live="polite">
        <Scene scene={scene} />
      </div>
    </div>,
    document.body,
  );
}

export default SemesterReview;
