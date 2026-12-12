import { useEffect, useRef, useState } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { Link } from 'react-router-dom';
import { useKeyNumbers } from '@/hooks/useKeyNumbers';
import { ALUMNI_BAND } from '@/lib/pages-content/home';
import { CAREERS_LINK } from '@/lib/pages-content/shared';
import { NETWORK_PRIVATE, networkCount, networkFigures } from '@/lib/society-description';

const PIXELS_PER_SECOND_DESKTOP = 55;
const PIXELS_PER_SECOND_MOBILE  = 28;
const RESUME_DELAY_MS = 900;

interface Logo { name: string; file: string; }
interface Row  { id: string; logos: Logo[]; direction: 'left' | 'right'; }

const ROWS: Row[] = [
  {
    id: 'banking',
    direction: 'left',
    logos: [
      { name: 'Goldman Sachs',    file: 'goldman-sachs'    },
      { name: 'Citi',             file: 'citi'             },
      { name: 'J.P. Morgan',      file: 'j-p-morgan'       },
      { name: 'Morgan Stanley',   file: 'morgan-stanley'   },
      { name: 'UBS',              file: 'ubs'              },
      { name: 'Barclays',         file: 'barclays'         },
      { name: 'Bank of America',  file: 'bank-of-america'  },
      { name: 'Deutsche Bank',    file: 'deutsche-bank'    },
      { name: 'BNP Paribas',      file: 'bnp-paribas'      },
      { name: 'HSBC',             file: 'hsbc'             },
      { name: 'Macquarie',        file: 'macquarie'        },
    ],
  },
  {
    id: 'buyside',
    direction: 'right',
    logos: [
      { name: 'BlackRock',           file: 'blackrock'           },
      { name: 'PIMCO',               file: 'pimco'               },
      { name: 'Vanguard',            file: 'vanguard'            },
      { name: 'Citadel',             file: 'citadel'             },
      { name: 'D.E. Shaw & Co.',     file: 'd-e-shaw'            },
      { name: 'Squarepoint Capital', file: 'squarepoint-capital' },
      { name: 'IMC Trading',         file: 'imc'                 },
      { name: 'Ares Management',     file: 'ares-management'     },
      { name: 'Lazard',              file: 'lazard'              },
      { name: 'Rothschild & Co',     file: 'rothschild-and-co'   },
    ],
  },
  {
    id: 'advisory',
    direction: 'left',
    logos: [
      { name: 'McKinsey & Company',          file: 'mckinsey-and-company'        },
      { name: 'BCG',                         file: 'boston-consulting-group'     },
      { name: 'Bain & Company',              file: 'bain-and-company'            },
      { name: 'Oliver Wyman',                file: 'oliver-wyman'                },
      { name: 'KPMG',                        file: 'kpmg'                        },
      { name: 'European Central Bank',       file: 'european-central-bank'       },
      { name: 'International Monetary Fund', file: 'international-monetary-fund' },
      { name: 'European Investment Bank',    file: 'european-investment-bank'    },
      { name: "Banca d'Italia",              file: 'banca-d-italia'              },
      { name: 'UniCredit',                   file: 'unicredit'                   },
      { name: 'Mediobanca',                  file: 'mediobanca'                  },
      { name: 'Equita',                      file: 'equita'                      },
      { name: 'Intesa Sanpaolo',             file: 'intesa-sanpaolo'             },
      { name: 'Generali',                    file: 'generali'                    },
    ],
  },
  {
    id: 'academic',
    direction: 'right',
    logos: [
      { name: 'University of Oxford',         file: 'university-of-oxford'         },
      { name: 'University of Chicago',        file: 'university-of-chicago'        },
      { name: 'Columbia University',          file: 'columbia-university'          },
      { name: 'MIT',                          file: 'mit'                          },
      { name: 'Princeton University',         file: 'princeton-university'         },
      { name: 'London Business School',       file: 'london-business-school'       },
      { name: 'London School of Economics',   file: 'london-school-of-economics'   },
      { name: 'HEC Paris',                    file: 'hec-paris'                    },
      { name: 'Cornell University',           file: 'cornell-university'           },
      { name: 'Bocconi University',           file: 'bocconi-university'           },
      { name: 'Duke University',              file: 'duke-university'              },
      { name: 'ETH Zurich',                   file: 'eth-zurich'                   },
      { name: 'Toulouse School of Economics', file: 'toulouse-school-of-economics' },
    ],
  },
];

/**
 * On a phone the same organisations are dealt across SIX bands instead of
 * four. Nothing is added or removed: the two longest groups are split along
 * the line they already divide on (advisory firms from institutions, and
 * the international schools from the European ones), and the directions
 * keep alternating exactly as they do on a wide screen. Six shorter bands
 * fill a tall, narrow viewport far better than four long ones, and each
 * band's loop comes round sooner, so more names are read.
 *
 * The desktop and tablet arrangement above is untouched.
 */
const MOBILE_ROWS: Row[] = (() => {
  const group = (id: string) => ROWS.find((r) => r.id === id)!.logos;
  const advisory = group('advisory');
  const academic = group('academic');
  const splitAt = (logos: Logo[], names: string[]) => [
    logos.filter((l) => names.includes(l.name)),
    logos.filter((l) => !names.includes(l.name)),
  ] as const;

  const [consultancies, institutions] = splitAt(advisory, [
    'McKinsey & Company', 'BCG', 'Bain & Company', 'Oliver Wyman', 'KPMG',
  ]);
  const [schoolsAbroad, schoolsEurope] = splitAt(academic, [
    'University of Oxford', 'University of Chicago', 'Columbia University',
    'MIT', 'Princeton University', 'Cornell University', 'Duke University',
  ]);

  return [
    { id: 'banking', direction: 'left', logos: group('banking') },
    { id: 'buyside', direction: 'right', logos: group('buyside') },
    { id: 'advisory-firms', direction: 'left', logos: consultancies },
    { id: 'advisory-institutions', direction: 'right', logos: institutions },
    { id: 'academic-international', direction: 'left', logos: schoolsAbroad },
    { id: 'academic-europe', direction: 'right', logos: schoolsEurope },
  ];
})();

/**
 * Each file's own size (its <svg> width and height, or its viewBox where it
 * has none), given to the <img> so the browser knows the shape of a logo
 * before it arrives (Step 102). The CSS below still decides the drawn size,
 * so nothing on screen changes. scripts/page-speed.test.mjs checks this
 * table against the files in public/logos.
 */
const LOGO_SIZES: Record<string, [number, number]> = {
  'ares-management': [250, 78],
  'bain-and-company': [250, 28],
  'banca-d-italia': [250, 52],
  'bank-of-america': [250, 26],
  'barclays': [250, 42],
  'blackrock': [250, 36],
  'bnp-paribas': [250, 52],
  'bocconi-university': [250, 52],
  'boston-consulting-group': [250, 120],
  'citadel': [250, 30],
  'citi': [250, 162],
  'columbia-university': [250, 38],
  'cornell-university': [250, 32],
  'd-e-shaw': [250, 56],
  'deutsche-bank': [250, 48],
  'duke-university': [250, 109],
  'equita': [250, 70],
  'eth-zurich': [250, 70],
  'european-central-bank': [245, 77],
  'european-investment-bank': [250, 57],
  'generali': [251, 34],
  'goldman-sachs': [250, 106],
  'hec-paris': [250, 114],
  'hsbc': [250, 68],
  'imc': [250, 64],
  'international-monetary-fund': [250, 120],
  'intesa-sanpaolo': [250, 28],
  'j-p-morgan': [250, 52],
  'kpmg': [250, 100],
  'lazard': [248, 48],
  'london-business-school': [250, 250],
  'london-school-of-economics': [250, 250],
  'macquarie': [250, 46],
  'mckinsey-and-company': [250, 78],
  'mediobanca': [250, 65],
  'mit': [250, 130],
  'morgan-stanley': [250, 38],
  'oliver-wyman': [250, 30],
  'pimco': [250, 32],
  'princeton-university': [250, 72],
  'rothschild-and-co': [250, 44],
  'squarepoint-capital': [250, 60],
  'toulouse-school-of-economics': [250, 86],
  'ubs': [250, 96],
  'unicredit': [250, 50],
  'university-of-chicago': [250, 51],
  'university-of-oxford': [250, 74],
  'vanguard': [250, 54],
};

function LogoItem({ logo, isMobile }: { logo: Logo; isMobile: boolean }) {
  const [visible, setVisible] = useState(true);
  const [opacity, setOpacity] = useState(0);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        visibility: visible ? 'visible' : 'hidden',
      }}
    >
      <img
        src={`/logos/${logo.file}.svg`}
        alt={logo.name}
        width={LOGO_SIZES[logo.file]?.[0]}
        height={LOGO_SIZES[logo.file]?.[1]}
        draggable={false}
        loading="eager"
        decoding="async"
        onLoad={() => setOpacity(1)}
        onError={() => setVisible(false)}
        style={{
          maxHeight: isMobile ? '22px' : '40px',
          maxWidth:  isMobile ? '394px' : '650px',
          width: 'auto', height: 'auto', objectFit: 'contain',
          opacity, transition: 'opacity 0.35s ease',
          userSelect: 'none', pointerEvents: 'none', display: 'block',
        }}
      />
    </div>
  );
}

function TickerBand({ row, isMobile, near }: { row: Row; isMobile: boolean; near: boolean }) {
  const tripled = [...row.logos, ...row.logos, ...row.logos];
  const bandRef  = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  // One source of truth: float offset in pixels. Positive = track is moved
  // left by `offset` px (i.e. content appears to move right→left).
  const offsetRef = useRef(0);
  // Cached set width (scrollWidth / 3). Re-measured only on init/resize/image-load.
  const setWidthRef = useRef(0);

  const pausedRef          = useRef(false);
  const draggingRef        = useRef(false);
  const lastInteractionRef = useRef(0);

  useEffect(() => {
    const band  = bandRef.current;
    const track = trackRef.current;
    if (!band || !track) return;

    // direction: 'left'  → content moves leftward  → offset increases
    // direction: 'right' → content moves rightward → offset decreases
    const directionSign = row.direction === 'left' ? 1 : -1;
    const targetPps     = isMobile ? PIXELS_PER_SECOND_MOBILE : PIXELS_PER_SECOND_DESKTOP;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const measure = () => {
      const sw = track.scrollWidth / 3;
      if (sw > 0) setWidthRef.current = sw;
    };
    measure();

    const wrap = (v: number) => {
      const sw = setWidthRef.current;
      if (sw <= 0) return v;
      // Keep offset in [0, sw); supports negative accumulation too.
      let next = v % sw;
      if (next < 0) next += sw;
      return next;
    };

    const apply = () => {
      // translate negative offset so content visually moves in expected dir.
      track.style.transform = `translate3d(${-offsetRef.current}px, 0, 0)`;
    };
    apply();

    let lastTime = performance.now();
    let rafId    = 0;

    // THE LOOP STOPS WHEN THE BAND IS NOT ON SCREEN.
    //
    // It used to call requestAnimationFrame for the life of the page: on the
    // homepage the ticker sits between the funds section and the reports, so
    // a reader at the top of the page was paying for a frame callback and a
    // transform write sixty times a second for a band a screen and a half
    // away. On a laptop that is invisible; in the browsers embedded inside
    // other apps it is a share of a budget that is already too small, and it
    // is one of the two homepage loops behind the reported stutter.
    //
    // The observer stops the loop entirely rather than skipping work inside
    // it, so an off-screen ticker costs exactly nothing. The clock is reset
    // on resume, so the band never jumps forward by the time it spent away.
    let onScreen = true;
    const io = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entries) => {
        const next = entries.some((e) => e.isIntersecting);
        if (next === onScreen) return;
        onScreen = next;
        if (onScreen) { lastTime = performance.now(); rafId = requestAnimationFrame(tick); }
        else if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      }, { rootMargin: '25% 0px' })
      : null;
    if (io && band) io.observe(band);

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (setWidthRef.current === 0) measure();

      const idleFor = now - lastInteractionRef.current;
      const canAutoScroll =
        !reducedMotion &&
        !pausedRef.current &&
        !draggingRef.current &&
        idleFor > RESUME_DELAY_MS &&
        setWidthRef.current > 0;

      if (canAutoScroll) {
        offsetRef.current = wrap(offsetRef.current + directionSign * targetPps * dt);
        apply();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    // -------- Mouse drag (1:1 scrub) --------
    let dragStartX      = 0;
    let dragStartOffset = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      e.preventDefault();
      draggingRef.current = true;
      dragStartX      = e.clientX;
      dragStartOffset = offsetRef.current;
      try { band.setPointerCapture(e.pointerId); } catch { /* noop */ }
      lastInteractionRef.current = performance.now();
      band.style.cursor = 'grabbing';
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      // Drag right (clientX increases) → content moves right → offset decreases.
      const dx = e.clientX - dragStartX;
      offsetRef.current = wrap(dragStartOffset - dx);
      apply();
      lastInteractionRef.current = performance.now();
    };
    const stopDrag = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      try { band.releasePointerCapture(e.pointerId); } catch { /* noop */ }
      lastInteractionRef.current = performance.now();
      band.style.cursor = 'grab';
    };

    band.addEventListener('pointerdown',   onPointerDown);
    band.addEventListener('pointermove',   onPointerMove);
    band.addEventListener('pointerup',     stopDrag);
    band.addEventListener('pointercancel', stopDrag);
    band.addEventListener('pointerleave',  stopDrag);

    // -------- Touch (horizontal scrub; vertical → page scroll) --------
    let touchStartX     = 0;
    let touchStartY     = 0;
    let touchStartOff   = 0;
    let touchAxis: 'h' | 'v' | null = null;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      touchStartX   = e.touches[0].clientX;
      touchStartY   = e.touches[0].clientY;
      touchStartOff = offsetRef.current;
      touchAxis     = null;
      lastInteractionRef.current = performance.now();
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;
      if (touchAxis === null) {
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          touchAxis = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
        } else {
          return;
        }
      }
      if (touchAxis === 'h') {
        if (e.cancelable) e.preventDefault();
        offsetRef.current = wrap(touchStartOff - dx);
        apply();
        lastInteractionRef.current = performance.now();
      }
      // 'v' → let the page scroll; do nothing.
    };
    const onTouchEnd = () => {
      touchAxis = null;
      lastInteractionRef.current = performance.now();
    };
    band.addEventListener('touchstart', onTouchStart, { passive: true });
    band.addEventListener('touchmove',  onTouchMove,  { passive: false });
    band.addEventListener('touchend',   onTouchEnd,   { passive: true });
    band.addEventListener('touchcancel',onTouchEnd,   { passive: true });

    // -------- Wheel / trackpad (horizontal scrub; vertical → page) --------
    const onWheel = (e: WheelEvent) => {
      const ax = Math.abs(e.deltaX);
      const ay = Math.abs(e.deltaY);
      if (ax > ay && ax > 0) {
        e.preventDefault();
        offsetRef.current = wrap(offsetRef.current + e.deltaX);
        apply();
        lastInteractionRef.current = performance.now();
      }
      // else: vertical wheel → page scroll, untouched.
    };
    band.addEventListener('wheel', onWheel, { passive: false });

    // -------- Re-measure on resize and on image loads --------
    const ro = new ResizeObserver(() => {
      measure();
      offsetRef.current = wrap(offsetRef.current);
      apply();
    });
    ro.observe(track);

    const imgs = Array.from(track.querySelectorAll('img'));
    const onImgLoad = () => {
      measure();
      offsetRef.current = wrap(offsetRef.current);
      apply();
    };
    imgs.forEach((img) => img.addEventListener('load', onImgLoad));

    return () => {
      cancelAnimationFrame(rafId);
      io?.disconnect();
      band.removeEventListener('pointerdown',   onPointerDown);
      band.removeEventListener('pointermove',   onPointerMove);
      band.removeEventListener('pointerup',     stopDrag);
      band.removeEventListener('pointercancel', stopDrag);
      band.removeEventListener('pointerleave',  stopDrag);
      band.removeEventListener('touchstart',    onTouchStart);
      band.removeEventListener('touchmove',     onTouchMove);
      band.removeEventListener('touchend',      onTouchEnd);
      band.removeEventListener('touchcancel',   onTouchEnd);
      band.removeEventListener('wheel',         onWheel);
      ro.disconnect();
      imgs.forEach((img) => img.removeEventListener('load', onImgLoad));
    };
  }, [isMobile, row.direction, row.logos.length, near]);

  return (
    <div style={{ position: 'relative', height: isMobile ? '63px' : '114px' }}>
      <div
        ref={bandRef}
        onMouseEnter={() => { pausedRef.current = true; }}
        onMouseLeave={() => { pausedRef.current = false; }}
        style={{
          height: '100%',
          overflow: 'hidden',
          // Horizontal gestures scrub; vertical still scrolls the page.
          touchAction: 'pan-y',
          cursor: 'grab',
        }}
      >
        <div
          ref={trackRef}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: isMobile ? '50px' : '100px',
            height: '100%',
            willChange: 'transform',
            transform: 'translate3d(0,0,0)',
            backfaceVisibility: 'hidden',
          }}
        >
          {near && tripled.map((logo, i) => (
            <LogoItem key={`${logo.file}-${i}`} logo={logo} isMobile={isMobile} />
          ))}
        </div>
      </div>

      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(to right, #ffffff 0%, #ffffff 4%, transparent 18%, transparent 82%, #ffffff 96%, #ffffff 100%)',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      />
    </div>
  );
}

/** "A, B and C". */
const inWords = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

// THE NAMES IN TEXT (Step 112). The logos are pictures, fetched only when a
// reader comes near, so a search engine or a language model reading the
// page saw no firm at all. The same names are written under the bands,
// for everyone, from the first frame.
const EMPLOYERS = ROWS.filter((r) => r.id !== 'academic').flatMap((r) => r.logos.map((l) => l.name));
const ACADEMIA = ROWS.filter((r) => r.id === 'academic').flatMap((r) => r.logos.map((l) => l.name));
export const ALUMNI_TICKER_NAMES = { employers: EMPLOYERS, academia: ACADEMIA };

const AlumniTicker = () => {
  const isMobile = useIsMobile();
  const network = networkFigures(useKeyNumbers());

  // THE LOGOS ARE FETCHED WHEN THE READER COMES NEAR (Step 102).
  //
  // The ticker sits about six screens down the homepage, and its 48 logos
  // (some 230kB) used to be requested with the page, competing with the
  // first screen for the connection. The bands are drawn at their full
  // height from the start, so nothing moves; the logos are added once the
  // section is within one and a half screens, and fade in on arrival as
  // they always have. Without IntersectionObserver they are added at once.
  const sectionRef = useRef<HTMLElement | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = sectionRef.current;
    if (near || !el) return;
    if (typeof IntersectionObserver !== 'function') { setNear(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); }
    }, { rootMargin: '150% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  return (
    <section
      ref={sectionRef}
      aria-label="MIMS alumni network: employers and academic institutions"
      className="bg-background py-section-sm md:py-section"
      style={{ overflow: 'hidden' }}
    >
      <div className="container">
        <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
          {ALUMNI_BAND.heading}
        </h2>
        {/* Step 133: how large the network is, that its directory is private
            and where it is kept, in the Society's own figures (the registry's,
            exact, with their date), before the names of the employers. */}
        <p className="mb-8 max-w-4xl font-body text-body-lg text-muted-foreground md:mb-10" data-alumni-network>
          <span className="text-foreground">{networkCount(network, "Minerva's")}</span>{' '}
          {NETWORK_PRIVATE}{' '}
          <Link to={CAREERS_LINK.href} className="whitespace-nowrap text-accent underline underline-offset-4">{CAREERS_LINK.label}</Link>.
        </p>
      </div>

      {(isMobile ? MOBILE_ROWS : ROWS).map((row) => (
        <TickerBand key={row.id} row={row} isMobile={isMobile} near={near} />
      ))}

      <div className="container">
        <p className="mt-6 max-w-5xl font-body text-xs leading-relaxed text-muted-foreground" data-alumni-names>
          Our alumni work at {inWords(EMPLOYERS)}, and study and teach at {inWords(ACADEMIA)}, among others.
        </p>
      </div>
    </section>
  );
};

export default AlumniTicker;
