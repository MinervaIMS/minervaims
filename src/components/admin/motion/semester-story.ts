import type { Session } from '@supabase/supabase-js';
import fullLogoWhite from '@/assets/full_logo_white.svg.asset.json';
import seal from '@/assets/logo-white.svg';
import { supabase } from '@/integrations/supabase/client';
import { callFunction } from '@/lib/errors';
import { buildSky, skyNight } from '@/lib/milan-sky';
import { SKY_DATA } from '@/lib/milan-sky-data';
import { semesterOf } from '@/lib/semester';
import { createZip, type ZipEntry } from '@/lib/zip';
import { collectionOf, ticketKind, TICKET_KIND_LABELS, type MyTicket, type MyTicketsData } from '@/lib/tickets';
import {
  storyFileName, storyNumber, storyZipName,
  type SemesterStats, type StoryCard, type StoryScene,
} from '@/lib/semester-review';
import { paintSky } from '@/components/admin/motion/sky-draw';
import { paintNightGlobe } from '@/components/AlumniGlobe';

// =====================================================================
// YOUR SEMESTER, IN REVIEW (Step 123b): what the story is told from, and
// its pictures. The Society's figures come from `semester_review` (the
// caller's own semester only), the events attended from `my-tickets`, as
// My Events reads them. The pictures are drawn on a canvas, one a scene,
// 1080 by 1920 pixels as a phone's story, on the same sky the screen
// shows, and packed in one ZIP; nothing is sent anywhere.
// =====================================================================

export interface StoryData { stats: SemesterStats | null; attended: MyTicket[] }

export async function loadStoryData(session: Session | null, semesterKey: string): Promise<StoryData> {
  const [stats, tickets] = await Promise.all([
    (async () => {
      const { data, error } = await (supabase as any).rpc('semester_review', { p_semester: semesterKey });
      if (error || !data || typeof data !== 'object') return null;
      return data as SemesterStats;
    })().catch(() => null),
    callFunction<MyTicketsData>('admin-event-reg', { body: { action: 'my-tickets' }, session })
      .then(({ data }) => (Array.isArray(data?.tickets) ? data!.tickets : []))
      .catch(() => [] as MyTicket[]),
  ]);
  const attended = collectionOf(tickets).attended.filter((t) => semesterOf(t.start_at || t.date).key === semesterKey);
  return { stats, attended };
}

/** A ticket to draw for any event card (the member's own, or one of the Society's). */
export function cardTicket(card: StoryCard, i: number): MyTicket {
  return {
    id: `story-${i}`, event_id: `story-${i}`, title: card.title, date: card.date, start_at: null, end_at: null,
    date_tbc: false, place: null, online: !!card.online, event_type: card.kind ?? 'other', guest: [], moderator: null,
    division: null, poster_url: null, audience: null, state: 'attended', token: null, join_url: null, number: '', registered_at: null,
  };
}

// ── The pictures ─────────────────────────────────────────────────────

const W = 1080;
const H = 1920;
const SERIF = '"EB Garamond", "Times New Roman", Times, Georgia, serif';
const SANS = 'Calibri, Carlito, Arial, Helvetica, sans-serif';

function accent(): string {
  const raw = typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() : '';
  const m = raw.match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/);
  return m ? `hsl(${m[1]}, ${m[2]}%, ${m[3]}%)` : 'hsl(252, 68%, 18%)';
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines;
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, font: string, colour: string, opts: { width?: number; lineHeight?: number; spacing?: number; max?: number } = {}): number {
  ctx.font = font;
  ctx.fillStyle = colour;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (opts.spacing) (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${opts.spacing}px`;
  const lines = opts.width ? wrap(ctx, value, opts.width) : [value];
  const shown = opts.max ? lines.slice(0, opts.max) : lines;
  if (opts.max && lines.length > opts.max) shown[shown.length - 1] = `${shown[shown.length - 1].replace(/[,.;:]?$/, '')}…`;
  const lh = opts.lineHeight ?? 0;
  shown.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  if (opts.spacing) (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px';
  return y + (shown.length - 1) * lh;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A torn ticket, drawn with its top-left corner at the origin. */
function drawTicket(ctx: CanvasRenderingContext2D, t: MyTicket, w: number, h: number, colour: string, sealImg: HTMLImageElement | null) {
  const r = 22;
  const tooth = 9;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, r);
  ctx.arcTo(0, 0, r, 0, r);
  ctx.lineTo(w - r, 0);
  ctx.arcTo(w, 0, w, r, r);
  ctx.lineTo(w, h - tooth);
  // The torn edge: small scallops where the stub was.
  for (let x = w; x > 0; x -= tooth * 2) ctx.arc(x - tooth, h - tooth, tooth, 0, Math.PI, false);
  ctx.closePath();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  const gloss = ctx.createLinearGradient(0, 0, w, h);
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  gloss.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gloss;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.clip();
  if (sealImg) ctx.drawImage(sealImg, 26, 26, 52, 52);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.66)';
  ctx.font = `600 17px ${SANS}`;
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '3px';
  ctx.fillText(TICKET_KIND_LABELS[ticketKind(t)].toUpperCase(), 28, 118);
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px';
  ctx.fillStyle = '#fff';
  ctx.font = `500 33px ${SERIF}`;
  const lines = wrap(ctx, t.title, w - 56).slice(0, 5);
  lines.forEach((l, i) => ctx.fillText(l, 28, 162 + i * 38));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.font = `400 21px ${SANS}`;
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${t.date.slice(0, 10)}T00:00:00Z`));
  ctx.fillText(day, 28, h - 40);
  ctx.restore();
}

/** The night every picture is drawn on: the softened glows, the sky, the veil. */
async function nightBase(when: number): Promise<HTMLCanvasElement> {
  const base = document.createElement('canvas');
  base.width = W;
  base.height = H;
  const ctx = base.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const glow = (x: number, y: number, r: number, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `hsla(252, 40%, 38%, ${a})`);
    g.addColorStop(0.64, 'hsla(252, 40%, 38%, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  glow(120, 160, 1150, 0.42);
  glow(980, 1800, 1150, 0.38);
  paintSky(ctx, SKY_DATA, buildSky(SKY_DATA, { width: W, height: H, when }));
  const veil = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.75);
  veil.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  veil.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, W, H);
  return base;
}

/** One picture a scene, as PNG files for a ZIP. */
export async function storyPictures(scenes: StoryScene[], opts: { label: string; semesterKey: string; attended: MyTicket[] }): Promise<ZipEntry[]> {
  try { await Promise.all([document.fonts?.load(`500 80px ${SERIF}`), document.fonts?.load(`italic 400 56px ${SERIF}`), document.fonts?.load(`400 30px ${SANS}`)]); } catch { /* the fallbacks draw */ }
  const [logo, sealImg] = await Promise.all([loadImage(fullLogoWhite.url), loadImage(seal)]);
  const base = await nightBase(skyNight(opts.semesterKey));
  const colour = accent();
  const white = '#fff';
  const soft = 'rgba(255, 255, 255, 0.72)';
  const entries: ZipEntry[] = [];
  for (let i = 0; i < scenes.length; i += 1) {
    const scene = scenes[i];
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(base, 0, 0);
    const framed = scene.kind !== 'open' && scene.kind !== 'close';
    if (framed) {
      text(ctx, `${opts.label} in review`.toUpperCase(), W / 2, 150, `600 26px ${SANS}`, 'rgba(255, 255, 255, 0.6)', { spacing: 6 });
      if (sealImg) { ctx.globalAlpha = 0.85; ctx.drawImage(sealImg, W / 2 - 34, H - 190, 68, 68); ctx.globalAlpha = 1; }
    }
    if (scene.kind === 'open' || scene.kind === 'close') {
      const size = scene.kind === 'open' ? 560 : 500;
      if (logo) ctx.drawImage(logo, W / 2 - size / 2, (scene.kind === 'open' ? 820 : 800) - size / 2, size, size);
      if (scene.kind === 'open') {
        text(ctx, scene.label, W / 2, 1250, `500 128px ${SERIF}`, white);
        text(ctx, scene.thanks, W / 2, 1370, `italic 400 58px ${SERIF}`, 'rgba(255, 255, 255, 0.88)', { width: 880, lineHeight: 70 });
      } else {
        const end = text(ctx, scene.title, W / 2, 1200, `500 84px ${SERIF}`, white, { width: 900, lineHeight: 96 });
        text(ctx, scene.line, W / 2, end + 110, `400 40px ${SANS}`, soft, { width: 820, lineHeight: 56 });
      }
    } else if (scene.kind === 'role') {
      text(ctx, scene.kicker.toUpperCase(), W / 2, 640, `600 30px ${SANS}`, soft, { spacing: 7 });
      let y = 720;
      if (scene.before) {
        ctx.font = `400 50px ${SERIF}`;
        const lw = Math.min(900, ctx.measureText(scene.before).width);
        text(ctx, scene.before, W / 2, y + 40, `400 50px ${SERIF}`, 'rgba(255, 255, 255, 0.55)', { width: 900 });
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillRect(W / 2 - lw / 2, y + 24, lw, 3);
        y += 100;
      }
      ctx.font = `500 76px ${SERIF}`;
      const lines = scene.roles.flatMap((r) => wrap(ctx, r, 780));
      const boxH = 110 + lines.length * 88;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
      ctx.shadowBlur = 60;
      ctx.shadowOffsetY = 30;
      roundRect(ctx, W / 2 - 450, y + 20, 900, boxH, 34);
      ctx.fillStyle = white;
      ctx.fill();
      ctx.restore();
      lines.forEach((l, k) => text(ctx, l, W / 2, y + 20 + 100 + k * 88, `500 76px ${SERIF}`, colour));
    } else if (scene.kind === 'events') {
      text(ctx, scene.kicker.toUpperCase(), W / 2, 330, `600 30px ${SANS}`, soft, { spacing: 7 });
      text(ctx, scene.headline, W / 2, 440, `500 82px ${SERIF}`, white, { width: 920, lineHeight: 92 });
      const cards = scene.cards.slice(0, 7);
      const n = cards.length;
      const cw = 320;
      const ch = 480;
      cards.forEach((card, k) => {
        const angle = (n === 1 ? 0 : -24 + (48 * k) / (n - 1)) * (Math.PI / 180);
        ctx.save();
        ctx.translate(W / 2, 1560 + ch * 0.45);
        ctx.rotate(angle);
        ctx.translate(-cw / 2, -ch * 1.45);
        drawTicket(ctx, cardTicket(card, k), cw, ch, colour, sealImg);
        ctx.restore();
      });
    } else if (scene.kind === 'reports') {
      text(ctx, scene.kicker.toUpperCase(), W / 2, 420, `600 30px ${SANS}`, soft, { spacing: 7 });
      text(ctx, scene.headline, W / 2, 530, `500 82px ${SERIF}`, white, { width: 920, lineHeight: 92 });
      let y = 660;
      for (const item of scene.items) {
        ctx.font = `500 42px ${SERIF}`;
        const lines = wrap(ctx, item.title, 780).slice(0, 2);
        const boxH = 70 + lines.length * 50 + 40;
        roundRect(ctx, 110, y, 860, boxH, 22);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fillRect(140, y + 34, 5, boxH - 68);
        ctx.textAlign = 'left';
        ctx.fillStyle = white;
        lines.forEach((l, k) => ctx.fillText(l, 175, y + 72 + k * 50));
        ctx.font = `400 27px ${SANS}`;
        ctx.fillStyle = soft;
        ctx.fillText(item.meta, 175, y + 72 + lines.length * 50 + 6);
        y += boxH + 24;
      }
      if (scene.more > 0) text(ctx, `and ${storyNumber(scene.more)} more`, W / 2, y + 50, `italic 400 40px ${SERIF}`, soft);
    } else if (scene.kind === 'division' || scene.kind === 'society') {
      text(ctx, scene.kicker.toUpperCase(), W / 2, scene.kind === 'society' ? 300 : 560, `600 30px ${SANS}`, soft, { spacing: 7 });
      let y = scene.kind === 'society' ? 470 : 760;
      for (const f of scene.figures) {
        text(ctx, storyNumber(f.value), W / 2, y, `500 150px ${SERIF}`, white);
        text(ctx, f.label, W / 2, y + 64, `400 36px ${SANS}`, soft);
        y += scene.kind === 'society' ? 250 : 290;
      }
      if (scene.kind === 'society') {
        const size = 560;
        const gy = Math.max(y - 120, 860);
        await paintNightGlobe(ctx, W / 2 - size / 2, gy, size).catch(() => undefined);
        text(ctx, storyNumber(scene.alumni), W / 2, gy + size + 120, `500 110px ${SERIF}`, white);
        text(ctx, scene.alumni === 1 ? 'alumnus across the world' : 'alumni across the world', W / 2, gy + size + 175, `400 36px ${SANS}`, soft);
      }
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (blob) entries.push({ name: storyFileName(opts.label, i + 1), data: new Uint8Array(await blob.arrayBuffer()) });
  }
  return entries;
}

/** Builds the pictures and hands the reader one ZIP to save. */
export async function downloadStory(scenes: StoryScene[], opts: { label: string; semesterKey: string; attended: MyTicket[] }): Promise<void> {
  const entries = await storyPictures(scenes, opts);
  const blob = createZip(entries);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = storyZipName(opts.label);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
