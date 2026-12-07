import { buildSky, skyLayer, type SkyData, type SkyMap } from '@/lib/milan-sky';

// =====================================================================
// THE SKY, PAINTED (Step 123b): one painter for the semester story on
// the screen and for the pictures downloaded from it, so both show the
// same sky. The night's light first (the Milky Way, the city's glow and
// the ground, from `skyLayer`), then the constellations' figures, very
// faint, then every star from the faintest to the brightest: a small
// core in the star's own colour, and for the bright ones the soft glow
// the eye sees around them. Nothing here moves: the twinkling on the
// screen is a separate layer of opacity only.
// =====================================================================

/** Pixels of the night's light layer per map pixel (it is smooth by nature). */
const LAYER_STEP = 5;

export function paintSky(ctx: CanvasRenderingContext2D, data: SkyData, map: SkyMap): void {
  const { width, height } = map;
  // The night's light, painted small and stretched smooth.
  const cols = Math.max(8, Math.round(width / LAYER_STEP));
  const rows = Math.max(8, Math.round(height / LAYER_STEP));
  const small = document.createElement('canvas');
  small.width = cols;
  small.height = rows;
  const sctx = small.getContext('2d');
  if (sctx) {
    const img = sctx.createImageData(cols, rows);
    img.data.set(skyLayer(data, map, cols, rows));
    sctx.putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, width, height);
    ctx.restore();
  }
  const unit = Math.min(width, height) / 1000;

  // The figures, barely there.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.075)';
  ctx.lineWidth = Math.max(0.6, 1.1 * unit);
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of map.lines) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
  ctx.stroke();
  ctx.restore();

  // The stars, faintest first.
  for (const s of map.stars) {
    const [r, g, b] = s.rgb;
    if (s.mag < 2.4) {
      const reach = s.r * (3.4 + (2.4 - s.mag) * 1.5);
      const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, reach);
      const k = Math.min(1, (2.4 - s.mag) / 3.4);
      glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.16 + 0.3 * k).toFixed(3)})`);
      glow.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${(0.05 + 0.09 * k).toFixed(3)})`);
      glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(s.x, s.y, reach, 0, Math.PI * 2);
      ctx.fill();
    }
    // A core smaller than a pixel is drawn as a pixel, fainter.
    const radius = Math.max(0.55 * unit, s.r);
    const alpha = s.alpha * Math.min(1, s.r / radius);
    ctx.fillStyle = `rgba(${Math.min(255, r + 12)}, ${Math.min(255, g + 12)}, ${Math.min(255, b + 12)}, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The sky of a semester's night, built and painted at the canvas's own size. */
export function skyOnCanvas(canvas: HTMLCanvasElement, data: SkyData, when: number, cssWidth: number, cssHeight: number, dpr = 1): SkyMap {
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  const map = buildSky(data, { width: canvas.width, height: canvas.height, when });
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#000';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    paintSky(ctx, data, map);
  }
  return map;
}
