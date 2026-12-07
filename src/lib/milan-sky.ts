// =====================================================================
// THE SKY OVER MILAN IN DECEMBER (Step 123b): the semester story's sky.
// ---------------------------------------------------------------------
// The sky is computed, not drawn: every star of the catalogue down to
// magnitude 5.2 (src/lib/milan-sky-data.ts, from the Hipparcos-based
// XHIP compilation) is carried from its J2000 position to the night
// shown (precession), turned into its altitude and azimuth over Milan
// (45.4642 N, 9.19 E), lifted by the air's refraction, dimmed by the
// air it crosses (more near the horizon, as the eye sees it) and coloured
// by its own colour index, softened as the eye softens it. The planets
// stand where they are that night (JPL's approximate orbital elements,
// valid 1800 to 2050), with their brightness. The night is the new moon
// of the December of the semester's academic year, at 23:00 in Rome, so
// no Moon washes the stars out. The Milky Way is its catalogued outline,
// faint, and the constellations' figures are traced very lightly.
//
// The same sky every time for a semester, on the screen and in the
// pictures downloaded (one pure function: `buildSky`).
// =====================================================================

export const MILAN = { lat: 45.4642, lon: 9.19 };
/** Faintest star drawn (the catalogue subset holds nothing fainter). */
export const SKY_LIMIT_MAG = 5.2;
/** The air's dimming, in magnitudes per airmass (a clear night by Milan). */
export const SKY_EXTINCTION = 0.28;
/**
 * Where the map looks: towards the south-east, where the winter sky
 * rises. `az` is the middle of the picture, `fov` its width in degrees of
 * azimuth, and `ground` the altitude at its foot (a little below the
 * horizon, so the land shows as a thin dark band).
 */
export const SKY_VIEWS = {
  wide: { az: 132, fov: 128, ground: -3 },  // a computer
  tall: { az: 140, fov: 60, ground: -4 },   // a phone and the pictures
} as const;
export type SkyView = { az: number; fov: number; ground: number };

const RAD = Math.PI / 180;
const norm360 = (x: number) => ((x % 360) + 360) % 360;

/** Julian date of an instant. */
export function julianDate(ms: number): number {
  return ms / 86400000 + 2440587.5;
}

/** Greenwich mean sidereal time, in degrees. */
export function siderealDegrees(jd: number): number {
  const d = jd - 2451545;
  const t = d / 36525;
  return norm360(280.46061837 + 360.98564736629 * d + 0.000387933 * t * t - (t * t * t) / 38710000);
}

/** J2000 right ascension and declination (degrees) carried to the date (IAU 1976 precession). */
export function precess(raDeg: number, decDeg: number, jd: number): [number, number] {
  const t = (jd - 2451545) / 36525;
  const as = (s: number) => (s / 3600) * RAD;
  const zeta = as(2306.2181 * t + 0.30188 * t * t + 0.017998 * t * t * t);
  const z = as(2306.2181 * t + 1.09468 * t * t + 0.018203 * t * t * t);
  const theta = as(2004.3109 * t - 0.42665 * t * t - 0.041833 * t * t * t);
  const a0 = raDeg * RAD;
  const d0 = decDeg * RAD;
  const A = Math.cos(d0) * Math.sin(a0 + zeta);
  const B = Math.cos(theta) * Math.cos(d0) * Math.cos(a0 + zeta) - Math.sin(theta) * Math.sin(d0);
  const C = Math.sin(theta) * Math.cos(d0) * Math.cos(a0 + zeta) + Math.cos(theta) * Math.sin(d0);
  return [norm360((Math.atan2(A, B) + z) / RAD), Math.asin(Math.max(-1, Math.min(1, C))) / RAD];
}

/** Altitude and azimuth (degrees, azimuth from north through east) over Milan. */
export function altAz(raDeg: number, decDeg: number, lstDeg: number, lat = MILAN.lat): [number, number] {
  const H = (lstDeg - raDeg) * RAD;
  const d = decDeg * RAD;
  const p = lat * RAD;
  const alt = Math.asin(Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H) * Math.cos(d), Math.cos(p) * Math.sin(d) - Math.sin(p) * Math.cos(d) * Math.cos(H));
  return [alt / RAD, norm360(az / RAD)];
}

/** Refraction lifts a star near the horizon (Saemundsson), degrees. */
export function refraction(altDeg: number): number {
  if (altDeg < -1.5) return 0;
  return 1.02 / Math.tan((altDeg + 10.3 / (altDeg + 5.11)) * RAD) / 60;
}

/** Air crossed, relative to straight up (Kasten and Young). */
export function airmass(altDeg: number): number {
  const h = Math.max(altDeg, 0);
  return 1 / (Math.sin(h * RAD) + 0.50572 * Math.pow(h + 6.07995, -1.6364));
}

/** A star's colour from its B-V index: its temperature (Ballesteros), as the eye softens it. */
export function starColour(bv: number): [number, number, number] {
  const b = Math.max(-0.35, Math.min(2.0, bv));
  const T = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
  // A black body's colour in sRGB (fitted curve, 1000 K to 40000 K).
  const t = T / 100;
  let r: number; let g: number; let bl: number;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; }
  else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); }
  if (t >= 66) bl = 255;
  else if (t <= 19) bl = 0;
  else bl = 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (x: number) => Math.max(0, Math.min(255, x));
  // The eye sees star colours faintly: halfway towards white.
  const soft = (x: number) => Math.round(255 - (255 - c(x)) * 0.52);
  return [soft(r), soft(g), soft(bl)];
}

// ── The night ────────────────────────────────────────────────────────

/** The year whose December belongs to a semester's academic year. */
export function decemberYear(semesterKey: string): number {
  const [y, season] = semesterKey.split('-');
  const year = parseInt(y, 10);
  return season === 'fall' ? year : year - 1;
}

/** The new moon of a December (Meeus's mean lunation), as a UTC date. */
export function decemberNewMoon(year: number): Date {
  const jdOf = (k: number) => 2451550.09766 + 29.530588861 * k;
  let k = Math.round((year + 349 / 365.25 - 2000) * 12.3685);
  for (let i = 0; i < 4; i += 1) {
    const date = new Date((jdOf(k) - 2440587.5) * 86400000);
    if (date.getUTCFullYear() === year && date.getUTCMonth() === 11) return date;
    k += date.getUTCFullYear() < year || (date.getUTCFullYear() === year && date.getUTCMonth() < 11) ? 1 : -1;
  }
  return new Date(Date.UTC(year, 11, 15));
}

/** The night shown for a semester: its December's new moon, at 23:00 in Rome (22:00 UTC). */
export function skyNight(semesterKey: string): number {
  const nm = decemberNewMoon(decemberYear(semesterKey));
  return Date.UTC(nm.getUTCFullYear(), nm.getUTCMonth(), nm.getUTCDate(), 22, 0, 0);
}

// ── The planets (JPL approximate elements, J2000, rates per century) ──

type Elements = [a: number, e: number, i: number, L: number, w: number, node: number,
  da: number, de: number, di: number, dL: number, dw: number, dnode: number];
const ORBITS: Record<string, Elements> = {
  earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0,
    0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891,
    0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909,
    -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448,
    -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
};
/**
 * Absolute magnitude V(1,0), the dimming per degree of phase, and the
 * colour the eye gives each planet. Venus and Mercury are left out: at
 * 23:00 in December both are always below Milan's horizon.
 */
const PLANETS: { key: string; name: string; H: number; phase: number; rgb: [number, number, number] }[] = [
  { key: 'mars', name: 'Mars', H: -1.52, phase: 0.016, rgb: [255, 196, 160] },
  { key: 'jupiter', name: 'Jupiter', H: -9.4, phase: 0.005, rgb: [255, 247, 228] },
  { key: 'saturn', name: 'Saturn', H: -8.88, phase: 0.044, rgb: [255, 238, 205] },
];

function heliocentric(key: string, t: number): [number, number, number] {
  const el = ORBITS[key];
  const a = el[0] + el[6] * t;
  const e = el[1] + el[7] * t;
  const I = (el[2] + el[8] * t) * RAD;
  const L = el[3] + el[9] * t;
  const w = el[4] + el[10] * t;
  const node = el[5] + el[11] * t;
  const M = ((norm360(L - w) + 180) % 360 - 180) * RAD;
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 8; k += 1) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const om = (w - node) * RAD;
  const O = node * RAD;
  const x = (Math.cos(om) * Math.cos(O) - Math.sin(om) * Math.sin(O) * Math.cos(I)) * xp
    + (-Math.sin(om) * Math.cos(O) - Math.cos(om) * Math.sin(O) * Math.cos(I)) * yp;
  const y = (Math.cos(om) * Math.sin(O) + Math.sin(om) * Math.cos(O) * Math.cos(I)) * xp
    + (-Math.sin(om) * Math.sin(O) + Math.cos(om) * Math.cos(O) * Math.cos(I)) * yp;
  const z = Math.sin(om) * Math.sin(I) * xp + Math.cos(om) * Math.sin(I) * yp;
  return [x, y, z];
}

/** A planet's J2000 right ascension, declination (degrees) and magnitude at an instant. */
export function planetPosition(key: string, jd: number): { ra: number; dec: number; mag: number } {
  const t = (jd - 2451545) / 36525;
  const p = heliocentric(key, t);
  const earth = heliocentric('earth', t);
  const g = [p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]];
  const eps = 23.43928 * RAD;
  const xe = g[0];
  const ye = g[1] * Math.cos(eps) - g[2] * Math.sin(eps);
  const ze = g[1] * Math.sin(eps) + g[2] * Math.cos(eps);
  const delta = Math.hypot(xe, ye, ze);
  const r = Math.hypot(p[0], p[1], p[2]);
  const R = Math.hypot(earth[0], earth[1], earth[2]);
  const phaseAngle = Math.acos(Math.max(-1, Math.min(1, (r * r + delta * delta - R * R) / (2 * r * delta)))) / RAD;
  const planet = PLANETS.find((x) => x.key === key);
  const mag = (planet?.H ?? 0) + 5 * Math.log10(r * delta) + (planet?.phase ?? 0) * phaseAngle;
  return { ra: norm360(Math.atan2(ye, xe) / RAD), dec: Math.atan2(ze, Math.hypot(xe, ye)) / RAD, mag };
}

// ── The map ──────────────────────────────────────────────────────────

export interface SkyData {
  /** Flat: right ascension, declination (J2000, degrees), magnitude, B-V; four numbers a star. */
  stars: readonly number[];
  /** The Milky Way's level (0 to 5) on a one-degree grid, rows from `decFrom`, run-length coded. */
  milkyWay: { decFrom: number; rows: readonly (readonly number[])[] };
  /** The constellations' figures: flat [ra1, dec1, ra2, dec2] segments. */
  lines: readonly number[];
}

export interface SkyStar {
  x: number; y: number; r: number; alpha: number; rgb: [number, number, number];
  mag: number; alt: number; planet?: string;
}
export interface SkyMap {
  width: number; height: number;
  stars: SkyStar[];
  lines: [number, number, number, number][];
  when: number;
  /** The point of the sky under a map pixel: altitude, azimuth, and J2000 right ascension and declination. */
  look: (x: number, y: number) => { alt: number; az: number; ra: number; dec: number };
}

/** The core of a star, in pixels for a map 1000 pixels across its shorter side. */
export function starRadius(mag: number): number {
  return 0.55 + 0.3 * Math.pow(Math.max(0, SKY_LIMIT_MAG + 0.4 - mag), 1.12);
}

/** How strongly a star shows, from its magnitude after the air's dimming. */
export function starAlpha(mag: number): number {
  const rel = Math.pow(10, -0.4 * (mag - 1));
  return Math.max(0.2, Math.min(1, 0.22 + 0.78 * Math.pow(rel, 0.36)));
}

/**
 * The sky of a semester's night on a map of the given size, drawn as a
 * night photograph's panorama: azimuth across, altitude on Mercator's
 * scale upwards. Like a stereographic map it keeps every figure's true
 * shape (it is conformal), and unlike it the horizon stays a straight line,
 * as it does to someone standing in Milan and looking at it.
 */
export function buildSky(data: SkyData, opts: { width: number; height: number; when: number; view?: SkyView }): SkyMap {
  const { width, height, when } = opts;
  const view = opts.view ?? (width >= height ? SKY_VIEWS.wide : SKY_VIEWS.tall);
  const jd = julianDate(when);
  const lst = norm360(siderealDegrees(jd) + MILAN.lon);
  const merc = (alt: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-80, Math.min(84, alt)) * RAD) / 2));
  // Pixels per radian, from the picture's width in azimuth.
  const k = width / (view.fov * RAD);
  const foot = merc(view.ground);
  const scale = Math.min(width, height) / 1000;
  const project = (az: number, alt: number): [number, number] | null => {
    const dAz = ((az - view.az + 540) % 360) - 180;
    if (Math.abs(dAz) > 100) return null;
    return [width / 2 + k * dAz * RAD, height - k * (merc(alt) - foot)];
  };
  const place = (raJ2000: number, decJ2000: number): { x: number; y: number; alt: number } | null => {
    const [ra, dec] = precess(raJ2000, decJ2000, jd);
    const [altTrue, az] = altAz(ra, dec, lst);
    const alt = altTrue + refraction(altTrue);
    const p = project(az, alt);
    return p ? { x: p[0], y: p[1], alt } : null;
  };
  const inside = (x: number, y: number, m: number) => x > -m && x < width + m && y > -m && y < height + m;

  const stars: SkyStar[] = [];
  const s = data.stars;
  for (let i = 0; i + 3 < s.length; i += 4) {
    const p = place(s[i], s[i + 1]);
    if (!p || p.alt < 0.5 || !inside(p.x, p.y, 12)) continue;
    const mag = s[i + 2] + SKY_EXTINCTION * (airmass(p.alt) - 1);
    if (mag > SKY_LIMIT_MAG + 0.4) continue;
    stars.push({ x: p.x, y: p.y, r: starRadius(mag) * scale, alpha: starAlpha(mag), rgb: starColour(s[i + 3]), mag, alt: p.alt });
  }
  for (const planet of PLANETS) {
    const pos = planetPosition(planet.key, jd);
    const p = place(pos.ra, pos.dec);
    if (!p || p.alt < 0.5 || !inside(p.x, p.y, 12)) continue;
    const mag = pos.mag + SKY_EXTINCTION * (airmass(p.alt) - 1);
    stars.push({ x: p.x, y: p.y, r: starRadius(mag) * scale, alpha: starAlpha(mag), rgb: planet.rgb, mag, alt: p.alt, planet: planet.name });
  }
  // Brightest last, so they are drawn on top.
  stars.sort((a, b) => b.mag - a.mag);

  const lines: [number, number, number, number][] = [];
  const l = data.lines;
  for (let i = 0; i + 3 < l.length; i += 4) {
    const a = place(l[i], l[i + 1]);
    const b = place(l[i + 2], l[i + 3]);
    if (!a || !b || a.alt < 1 || b.alt < 1) continue;
    if (!inside(a.x, a.y, 40) && !inside(b.x, b.y, 40)) continue;
    lines.push([a.x, a.y, b.x, b.y]);
  }

  const look = (x: number, y: number) => {
    const az = norm360(view.az + (x - width / 2) / k / RAD);
    const alt = (2 * Math.atan(Math.exp(foot + (height - y) / k)) - Math.PI / 2) / RAD;
    // Back to the sky's own coordinates (the night's precession is far
    // below the Milky Way's one-degree grid, so it is left aside here).
    const p = MILAN.lat * RAD;
    const h = alt * RAD;
    const A = az * RAD;
    const dec = Math.asin(Math.sin(p) * Math.sin(h) + Math.cos(p) * Math.cos(h) * Math.cos(A));
    const H = Math.atan2(-Math.sin(A) * Math.cos(h), Math.cos(p) * Math.sin(h) - Math.sin(p) * Math.cos(h) * Math.cos(A));
    return { alt, az, ra: norm360(lst - H / RAD), dec: dec / RAD };
  };

  return { width, height, stars, lines, when, look };
}

// ── The Milky Way, the city's glow and the ground ────────────────────

const mwCache = new WeakMap<SkyData['milkyWay'], Uint8Array>();
function mwGrid(mw: SkyData['milkyWay']): Uint8Array {
  const cached = mwCache.get(mw);
  if (cached) return cached;
  const grid = new Uint8Array(mw.rows.length * 360);
  mw.rows.forEach((row, j) => {
    let i = 0;
    for (let k = 0; k + 1 < row.length; k += 2) {
      grid.fill(row[k], j * 360 + i, j * 360 + i + row[k + 1]);
      i += row[k + 1];
    }
  });
  mwCache.set(mw, grid);
  return grid;
}

/** The Milky Way's level (0 to 5, smoothly between cells) at a J2000 position. */
export function milkyWayLevel(mw: SkyData['milkyWay'], ra: number, dec: number): number {
  const grid = mwGrid(mw);
  const rowsN = mw.rows.length;
  const x = norm360(ra) - 0.5;
  const y = dec - mw.decFrom - 0.5;
  if (y < -1 || y > rowsN) return 0;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const at = (i: number, j: number) => (j < 0 || j >= rowsN ? 0 : grid[j * 360 + ((i % 360) + 360) % 360]);
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}

/** How bright each level of the outline shows, as white over the black sky. */
const MW_ALPHA = [0, 0.05, 0.085, 0.12, 0.155, 0.19];
/** The glow of the city's lights over the horizon: a soft, greyed lilac. */
export const SKY_GLOW_RGB: [number, number, number] = [128, 120, 156];

/**
 * The sky behind the stars, as RGBA pixels of a small image (`cols` by
 * `rows`) to be drawn stretched over the map: the Milky Way where its
 * outline lies, dimmed by the air near the horizon; the faint glow Milan's
 * lights give the low sky; and the ground below the horizon, black.
 */
export function skyLayer(data: SkyData, map: SkyMap, cols: number, rows: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(cols * rows * 4);
  const n = cols * rows;
  const sx = map.width / cols;
  const sy = map.height / rows;
  const alts = new Float32Array(n);
  let mw = new Float32Array(n);
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const p = map.look((i + 0.5) * sx, (j + 0.5) * sy);
      alts[j * cols + i] = p.alt;
      if (p.alt < -1) continue;
      const level = milkyWayLevel(data.milkyWay, p.ra, p.dec);
      const lo = Math.floor(level);
      mw[j * cols + i] = MW_ALPHA[lo] + (MW_ALPHA[Math.min(5, lo + 1)] - MW_ALPHA[lo]) * (level - lo);
    }
  }
  // The outline's edges are softened over about a degree and a half, as
  // the eye sees the band: never a hard line.
  const mid = Math.floor(rows / 2);
  const a0 = map.look(0.5 * sx, (mid + 0.5) * sy).az;
  const a1 = map.look(1.5 * sx, (mid + 0.5) * sy).az;
  const perCell = Math.max(0.01, Math.abs(((a1 - a0 + 540) % 360) - 180));
  const radius = Math.max(1, Math.round(1.5 / perCell));
  const tmp = new Float32Array(n);
  for (let pass = 0; pass < 2; pass += 1) {
    for (let j = 0; j < rows; j += 1) {
      let acc = 0;
      for (let i = -radius; i <= radius; i += 1) acc += mw[j * cols + Math.min(cols - 1, Math.max(0, i))];
      for (let i = 0; i < cols; i += 1) {
        tmp[j * cols + i] = acc / (2 * radius + 1);
        acc += mw[j * cols + Math.min(cols - 1, i + radius + 1)] - mw[j * cols + Math.max(0, i - radius)];
      }
    }
    for (let i = 0; i < cols; i += 1) {
      let acc = 0;
      for (let j = -radius; j <= radius; j += 1) acc += tmp[Math.min(rows - 1, Math.max(0, j)) * cols + i];
      for (let j = 0; j < rows; j += 1) {
        mw[j * cols + i] = acc / (2 * radius + 1);
        acc += tmp[Math.min(rows - 1, j + radius + 1) * cols + i] - tmp[Math.max(0, j - radius) * cols + i];
      }
    }
  }
  for (let c = 0; c < n; c += 1) {
    const alt = alts[c];
    const o = c * 4;
    if (alt < -0.6) { out[o + 3] = 255; continue; }
    const h = Math.max(0, alt);
    const mwA = mw[c] * Math.pow(10, -0.4 * SKY_EXTINCTION * (airmass(h) - 1)) * Math.min(1, h / 8 + 0.15);
    const glowA = 0.2 * Math.exp(-h / 9);
    // The white of the Milky Way over the city's glow.
    const a = mwA + glowA * (1 - mwA);
    const mix = (w: number, g: number) => (a > 0 ? (w * mwA + g * glowA * (1 - mwA)) / a : 0);
    let r = mix(236, SKY_GLOW_RGB[0]);
    let g = mix(238, SKY_GLOW_RGB[1]);
    let b = mix(250, SKY_GLOW_RGB[2]);
    let alpha = a;
    // The horizon, softened over about a degree into the ground.
    if (alt < 0.4) {
      const t = Math.min(1, (0.4 - alt) / 1);
      r *= 1 - t; g *= 1 - t; b *= 1 - t;
      alpha = alpha * (1 - t) + t;
    }
    out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = Math.round(alpha * 255);
  }
  return out;
}
