import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { buildSky, skyNight, type SkyMap, type SkyView } from '@/lib/milan-sky';
import { SKY_DATA } from '@/lib/milan-sky-data';
import { paintSky } from '@/components/admin/motion/sky-draw';

// =====================================================================
// THE NIGHT SKY BEHIND THE WELCOME (Step 127), on My Profile > Membership.
// ---------------------------------------------------------------------
// The President asked to try the semester story's sky behind the welcome:
// the real sky over Milan on the semester's night (`skyNight`), drawn by
// the story's own painter (`paintSky`, from src/lib/milan-sky.ts), at the
// card's own size. The card is wide and short, so it looks higher than
// the story does, above the horizon's band: the stars and the Milky Way
// alone. The brightest stars twinkle as in the story, with the same
// opacity layer (`.sr-twinkle`), which stops under reduced motion.
// Loaded on its own (the page imports it lazily), so the star catalogue
// never weighs on the rest of the workspace.
// =====================================================================

/** Higher than the story's view: the card is wide and short. */
const HERO_VIEW: SkyView = { az: 150, fov: 112, ground: 14 };

type Twinkle = { x: number; y: number; size: number; rgb: string; d: number; delay: number; amp: number };

export default function HeroSky({ semesterKey }: { semesterKey: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [twinkles, setTwinkles] = useState<Twinkle[]>([]);
  useEffect(() => {
    const el = box.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return undefined;
    const when = skyNight(semesterKey);
    let w = 0;
    let h = 0;
    const draw = () => {
      const rect = el.getBoundingClientRect();
      const cw = Math.round(el.clientWidth || rect.width);
      const ch = Math.round(el.clientHeight || rect.height);
      if (!cw || !ch || (cw === w && ch === h)) return;
      w = cw; h = ch;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      const map: SkyMap = buildSky(SKY_DATA, { width: canvas.width, height: canvas.height, when, view: HERO_VIEW });
      const ctx = canvas.getContext('2d');
      if (ctx) { ctx.clearRect(0, 0, canvas.width, canvas.height); paintSky(ctx, SKY_DATA, map); }
      const bright = map.stars.filter((s) => !s.planet && s.mag < 2.2).slice(-12);
      setTwinkles(bright.map((s, i) => ({
        x: s.x / dpr, y: s.y / dpr, size: Math.max(8, (s.r / dpr) * 8),
        rgb: s.rgb.join(', '), d: 1.8 + ((i * 0.618) % 1) * 1.8, delay: ((i * 0.37) % 1) * 2.4,
        amp: 0.5,
      })));
    };
    draw();
    let timer = 0;
    const ro = new ResizeObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(draw, 160); });
    ro.observe(el);
    return () => { ro.disconnect(); window.clearTimeout(timer); };
  }, [semesterKey]);
  return (
    <div ref={box} className="absolute inset-0 overflow-hidden" aria-hidden="true" data-hero-sky>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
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
  );
}
