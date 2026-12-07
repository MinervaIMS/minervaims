// @ts-nocheck
/* ============================================================================
   AlumniGlobe.tsx — MIMS "From Milan to the World" alumni globe
   VERSION 4 · "SOFT ATLAS" (light)
   ----------------------------------------------------------------------------
   An interactive orthographic globe with REAL geography (land · sea · nation
   borders) for the /people/alumni page, replacing the companies-logo strip.

   • Great-circle arcs bow from Milan (home of Bocconi & MIMS) to every city
     with >= 2 MIMS alumni; indigo light-pulses travel along them
     sporadically. Since Step 120 the cities come from the directory itself
     (public_alumni_city_stats, figures only), so the globe keeps up as
     alumni are added, and pressing a city (or Milan) opens its figures:
     how many alumni work there, where most of them work, their fields
     and their classes. Never a name: those stay in the Workspace.
   • Static on load, framed on Europe. Drag to spin · wheel / pinch to zoom ·
     double-click (or the "Europe" button) to fly back to Europe · once spun it
     keeps slowly auto-rotating. Hover a city to reveal its name.
   • "Soft Atlas" look: soft light-purple landmasses, navy borders & coastline,
     navy arcs with bright indigo light-pulses, on a near-white sphere.

   DEPENDENCIES (npm — Lovable will install them):
       d3-geo            (orthographic projection, path, graticule, distance)
       topojson-client   (merge / feature / mesh of the world-atlas topojson)
   World geography is fetched at runtime from:
       https://unpkg.com/world-atlas@2/countries-110m.json

   Drop-in: place where the companies-logo strip used to be on Alumni.tsx:
       <AlumniGlobe />
   Tailwind classes use the existing MIMS tokens (font-serif, text-heading,
   text-accent, border-separator, text-muted-foreground, text-body-lg).
   ========================================================================== */
import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { alumniCareerLabel } from "@/lib/alumni-careers";
import {
  CITY_COORDS, ORIGIN_CITY, STEP120_DESTINATIONS, classesLine, globeDestinations, mergeCityStats,
  type CityStatsRow, type GlobeCity,
} from "@/lib/alumni-cities";
import {
  geoOrthographic,
  geoPath,
  geoGraticule10,
  geoDistance,
} from "d3-geo";
import { merge as topoMerge, mesh as topoMesh } from "topojson-client";

/* ---- Data: Milan origin + every city with >= 2 MIMS alumni --------------- */
const ORIGIN = { name: "Milan", coord: CITY_COORDS[ORIGIN_CITY] as [number, number] };
/* Before the figures arrive (and on the Dashboard's miniature): the cities
   with two alumni or more as of Step 120. Brussels and Lugano joined;
   Chicago and Amsterdam, down to one alumnus each, left. */
const CITIES: { name: string; coord: [number, number] }[] = STEP120_DESTINATIONS
  .filter((k) => CITY_COORDS[k])
  .map((k) => ({ name: k.split(",")[0], coord: CITY_COORDS[k] }));
const EUROPE: [number, number] = [10, 50]; // default + zoom focus [lng, lat]

/* ---- "Soft Atlas" theme (Version 4) -------------------------------------- */
const SERIF = 'Georgia, "Times New Roman", serif';
const THEME = {
  seaGrad: true, seaHi: "#FFFFFF", seaLo: "#F2F1F7",
  grid: "rgba(31,15,77,0.9)", gridAlpha: 0.07,
  land: "rgba(175,162,210,0.45)",
  border: "rgba(31,15,77,0.5)", borderWidth: 0.5, borderAlpha: 0.65,
  coast: "rgba(31,15,77,0.5)", coastWidth: 0.6,
  arc: "#1F0F4D", arcWidth: 1.4, arcAlpha: 0.6,
  flash: "#7E63D6", flashFade: "rgba(126,99,214,0)",
  dot: "#1F0F4D", dotHi: "#1F0F4D", origin: "#1F0F4D",
  rim: "rgba(31,15,77,0.28)", rimWidth: 1,
  labelFont: SERIF, labelBg: "#1F0F4D", labelText: "#FFFFFF", labelBorder: "#1F0F4D",
};

/* ---- Build reusable geography once from a world-atlas topojson object ----- */
function buildWorld(topo: any) {
  return {
    land: topoMerge(topo, topo.objects.countries.geometries),
    borders: topoMesh(topo, topo.objects.countries, (a: any, b: any) => a !== b),
    graticule: geoGraticule10(),
  };
}

/* ---- The graticule alone, which needs no network at all ------------------
   `geoGraticule10()` is a pure d3-geo computation, so a globe can always
   draw its sphere, its grid, its arcs and its cities. Land and borders are
   the only things that depend on the atlas download. */
type Geography = { land: unknown; borders: unknown; graticule: unknown };
function baseWorld(): Geography {
  return { land: null, borders: null, graticule: geoGraticule10() };
}

/* ---- The atlas, fetched ONCE PER SESSION and remembered -------------------
   The globe used to fetch the world atlas from unpkg on every mount, and
   every mount could fail on its own: a slow network, a blocked CDN, a rate
   limit or simply navigating away and back. That is why the globe was
   sometimes there and sometimes not.

   One module-level promise now serves every globe on the site, so the file
   is downloaded at most once; a failure is not cached, so the next mount
   tries again; and two hosts are tried before giving up. Whatever happens
   here, the globe is already on screen: geography is an upgrade, never a
   precondition. */
const ATLAS_HOSTS = [
  "https://unpkg.com/world-atlas@2/countries-110m.json",
  "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json",
];
let worldPromise: Promise<Geography> | null = null;
function loadWorld(): Promise<Geography> {
  if (worldPromise) return worldPromise;
  worldPromise = (async () => {
    let lastError: unknown = null;
    for (const host of ATLAS_HOSTS) {
      try {
        const res = await fetch(host);
        if (!res.ok) throw new Error(String(res.status));
        return buildWorld(await res.json());
      } catch (e) { lastError = e; }
    }
    // Not cached: a later mount is free to try again.
    worldPromise = null;
    throw lastError ?? new Error("atlas unavailable");
  })();
  return worldPromise;
}

/* ---- The globe engine (canvas, d3-geo orthographic) ----------------------- */
function createGlobe(
  canvas: HTMLCanvasElement,
  t: any,
  world: any,
  opts: { autoRotate?: boolean; interactive?: boolean; fps?: number; maxDpr?: number; onPick?: (name: string) => void } = {},
) {
  // Step 120: the cities can change once the directory's figures arrive,
  // and one can be picked (pressed), which rings it.
  let cities: { name: string; coord: [number, number] }[] = CITIES;
  let selected: string | null = null;
  const ctx = canvas.getContext("2d")!;
  const dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr ?? 2);
  const interactive = opts.interactive !== false;
  /* A FRAME BUDGET, because a frame of this globe is not cheap: every one
     of them re-projects the whole world atlas -- sphere, graticule, the
     merged land, the border mesh and the coastline -- through d3-geo and
     re-strokes it on the canvas. At sixty frames a second, on the main
     thread, beside four charts and a page that is still settling, that is
     the single most expensive thing the Dashboard does. The ornament
     turns slowly enough that a lower rate is indistinguishable, and the
     rotation, the momentum and the flashes are all advanced by ELAPSED
     TIME rather than per frame, so the globe turns at exactly the same
     speed however many frames it is given. */
  const minFrameMs = opts.fps && opts.fps > 0 ? 1000 / opts.fps : 0;
  let lastDraw = 0;

  let rotate: [number, number] = [-EUROPE[0], -EUROPE[1] + 8];
  let zoom = 1, baseScale = 100;
  let autoRotate = !!opts.autoRotate, dragging = false, vLon = 0;
  let lastX = 0, lastY = 0;
  const mouse = { x: -1, y: -1 };
  let W = 0, H = 0, cx = 0, cy = 0, raf = 0;
  let hover: any = null, screenCities: any[] = [];
  let flashes: any[] = [], arcCache: any[] = [];
  // Geography can arrive after the globe is already turning, or never.
  let geo: Geography = world || baseWorld();
  let destroyed = false, running = false;

  const projection = geoOrthographic().clipAngle(90).precision(0.4);
  const path = geoPath(projection, ctx);

  function resize() {
    if (destroyed) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    // A canvas with no layout yet is asked again next frame, but never
    // after the globe has been torn down: that retry used to outlive the
    // component and keep a dead canvas alive.
    if (!w || !h) { requestAnimationFrame(resize); return; }
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    W = w; H = h; cx = w / 2; cy = h / 2;
    baseScale = Math.min(w, h) * 0.46;
    applyProjection();
    // A globe that is paused (hidden tab, reduced motion) still has to be
    // VISIBLE. Without this, pausing before the canvas had been measured
    // left an empty square where the globe should be.
    if (!running) { try { render(performance.now()); } catch { /* next frame */ } }
  }
  function applyProjection() {
    projection.rotate(rotate).translate([cx, cy]).scale(baseScale * zoom);
  }

  /* ---------- arcs as screen-space bows + travelling flashes ---------- */
  function visible(coord: [number, number]) {
    const center: [number, number] = [-rotate[0], -rotate[1]];
    return geoDistance(coord, center) < Math.PI / 2 - 0.02;
  }
  function bow(p0: number[], p1: number[], lift: number) {
    const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len, ny = dx / len;
    if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
    const off = lift * len + 14;
    return [mx + nx * off, my + ny * off];
  }
  function qbez(p0: number[], c: number[], p1: number[], s: number) {
    const u = 1 - s;
    return [
      u * u * p0[0] + 2 * u * s * c[0] + s * s * p1[0],
      u * u * p0[1] + 2 * u * s * c[1] + s * s * p1[1],
    ];
  }
  function buildArcCache() {
    arcCache = [];
    const o = projection(ORIGIN.coord);
    const oVis = visible(ORIGIN.coord);
    for (let i = 0; i < cities.length; i++) {
      const c = cities[i];
      const cVis = visible(c.coord);
      if (!oVis || !cVis) { arcCache.push(null); continue; }
      const p1 = projection(c.coord);
      if (!o || !p1) { arcCache.push(null); continue; }
      const lift = 0.18 + 0.05 * (i % 3);
      arcCache.push({ p0: o, p1, ctrl: bow(o, p1, lift) });
    }
  }
  function drawArcs() {
    ctx.lineCap = "round";
    for (let i = 0; i < arcCache.length; i++) {
      const a = arcCache[i];
      if (!a) continue;
      ctx.lineWidth = t.arcWidth || 1.4;
      ctx.strokeStyle = t.arc;
      ctx.globalAlpha = t.arcAlpha != null ? t.arcAlpha : 0.55;
      ctx.beginPath();
      ctx.moveTo(a.p0[0], a.p0[1]);
      ctx.quadraticCurveTo(a.ctrl[0], a.ctrl[1], a.p1[0], a.p1[1]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function drawFlashes(now: number) {
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      const s = (now - f.t0) / f.dur;
      if (s >= 1) { flashes.splice(i, 1); continue; }
      const a = arcCache[f.arc];
      if (!a) continue;
      const head = qbez(a.p0, a.ctrl, a.p1, s);
      const trail = 0.12;
      const tail = qbez(a.p0, a.ctrl, a.p1, Math.max(0, s - trail));
      const grad = ctx.createLinearGradient(tail[0], tail[1], head[0], head[1]);
      grad.addColorStop(0, t.flashFade || "rgba(255,255,255,0)");
      grad.addColorStop(1, t.flash || "#ffffff");
      const env = Math.sin(s * Math.PI);
      ctx.globalAlpha = env;
      ctx.strokeStyle = grad as any;
      ctx.lineWidth = (t.arcWidth || 1.4) + 1.4;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(tail[0], tail[1]); ctx.lineTo(head[0], head[1]); ctx.stroke();
      ctx.globalAlpha = env;
      ctx.fillStyle = t.flash || "#ffffff";
      ctx.shadowColor = t.flash || "#ffffff";
      ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(head[0], head[1], 2.2, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
  }
  function maybeSpawnFlash(now: number, step = 1) {
    if (flashes.length >= 5) return;
    if (Math.random() < 0.025 * step) {
      const live: number[] = [];
      for (let i = 0; i < arcCache.length; i++) if (arcCache[i]) live.push(i);
      if (!live.length) return;
      flashes.push({ arc: live[(Math.random() * live.length) | 0], t0: now, dur: 1100 + Math.random() * 900 });
    }
  }

  /* ---------- cities + hover ---------- */
  function drawCities() {
    screenCities = [];
    const all: any[] = [{ name: ORIGIN.name, coord: ORIGIN.coord, origin: true }];
    for (let i = 0; i < cities.length; i++) all.push({ name: cities[i].name, coord: cities[i].coord, origin: false });
    let hoverIdx = -1, best = 18 * 18;
    for (let j = 0; j < all.length; j++) {
      if (!visible(all[j].coord)) continue;
      const p = projection(all[j].coord);
      if (!p) continue;
      all[j].p = p; screenCities.push(all[j]);
      const dx = p[0] - mouse.x, dy = p[1] - mouse.y, d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; hoverIdx = screenCities.length - 1; }
    }
    hover = hoverIdx >= 0 ? screenCities[hoverIdx] : null;
    for (let k = 0; k < screenCities.length; k++) {
      const s = screenCities[k], isH = hover === s || selected === s.name;
      if (s.origin) {
        ctx.fillStyle = t.origin;
        ctx.beginPath(); ctx.arc(s.p[0], s.p[1], 4.8, 0, 7); ctx.fill();
        ctx.globalAlpha = 0.5; ctx.strokeStyle = t.origin; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(s.p[0], s.p[1], 9, 0, 7); ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = isH ? t.dotHi : t.dot;
        ctx.beginPath(); ctx.arc(s.p[0], s.p[1], isH ? 4.2 : 2.8, 0, 7); ctx.fill();
        if (isH) {
          ctx.globalAlpha = 0.5; ctx.strokeStyle = t.dotHi; ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.arc(s.p[0], s.p[1], 7.5, 0, 7); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    }
    canvas.style.cursor = hover ? "pointer" : dragging ? "grabbing" : "grab";
  }
  function drawLabel() {
    // The city pointed at, or else the one picked.
    const shown = hover || (selected ? screenCities.find((c) => c.name === selected) : null);
    if (!shown) return;
    const hover_ = hover;
    hover = shown;
    try { drawLabelFor(); } finally { hover = hover_; }
  }
  function drawLabelFor() {
    if (!hover) return;
    ctx.font = "600 13px " + (t.labelFont || "Georgia, serif");
    const w = ctx.measureText(hover.name).width, padX = 9, lh = 22;
    let bx = hover.p[0] + 13, by = hover.p[1] - lh - 7;
    if (bx + w + padX * 2 > W) bx = hover.p[0] - 13 - (w + padX * 2);
    if (by < 2) by = hover.p[1] + 13;
    ctx.fillStyle = t.labelBg; ctx.strokeStyle = t.labelBorder; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.rect(bx, by, w + padX * 2, lh); ctx.fill(); ctx.stroke();
    ctx.fillStyle = t.labelText; ctx.textBaseline = "middle";
    ctx.fillText(hover.name, bx + padX, by + lh / 2 + 1);
  }

  /* ---------- geography ---------- */
  function drawGeo() {
    ctx.beginPath(); path({ type: "Sphere" } as any);
    if (t.seaGrad) {
      const g = ctx.createRadialGradient(
        cx - baseScale * 0.3 * zoom, cy - baseScale * 0.35 * zoom, baseScale * 0.1,
        cx, cy, baseScale * zoom
      );
      g.addColorStop(0, t.seaHi); g.addColorStop(1, t.seaLo);
      ctx.fillStyle = g;
    } else { ctx.fillStyle = t.sea; }
    ctx.fill();
    if (t.grid && geo.graticule) {
      ctx.beginPath(); path(geo.graticule);
      ctx.strokeStyle = t.grid; ctx.lineWidth = 0.6;
      ctx.globalAlpha = t.gridAlpha != null ? t.gridAlpha : 0.5; ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (t.land && geo.land) { ctx.beginPath(); path(geo.land); ctx.fillStyle = t.land; ctx.fill(); }
    if (t.border && geo.borders) {
      ctx.beginPath(); path(geo.borders);
      ctx.strokeStyle = t.border; ctx.lineWidth = t.borderWidth || 0.5;
      ctx.globalAlpha = t.borderAlpha != null ? t.borderAlpha : 0.6; ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (t.coast && geo.land) {
      ctx.beginPath(); path(geo.land);
      ctx.strokeStyle = t.coast; ctx.lineWidth = t.coastWidth || 0.7; ctx.stroke();
    }
    if (t.rim) {
      ctx.beginPath(); path({ type: "Sphere" } as any);
      ctx.strokeStyle = t.rim; ctx.lineWidth = t.rimWidth || 1; ctx.stroke();
    }
  }

  function render(now: number) {
    ctx.clearRect(0, 0, W, H);
    applyProjection();
    drawGeo();
    buildArcCache();
    drawArcs();
    drawFlashes(now);
    drawCities();
    drawLabel();
  }
  function frame(now: number) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (minFrameMs && lastDraw && now - lastDraw < minFrameMs) return;
    // 16.7ms is one frame at sixty; every rate below is expressed against
    // it, so nothing speeds up or slows down with the frame budget.
    const step = lastDraw ? Math.min((now - lastDraw) / 16.7, 6) : 1;
    lastDraw = now;
    if (!dragging) {
      if (Math.abs(vLon) > 0.01) { rotate[0] += vLon * step; vLon *= Math.pow(0.93, step); }
      else if (autoRotate) rotate[0] += 0.12 * step;
    }
    maybeSpawnFlash(now, step);
    try { render(now); } catch (e) { /* keep looping */ }
  }
  /* The loop is a real on/off, so a hidden tab or a reader who has asked
     for reduced motion costs nothing per frame instead of costing a full
     canvas redraw. Stopping never clears the canvas: the last frame stays
     painted, so a paused globe is a still globe, not an absent one. */
  function start() {
    if (running || destroyed) return;
    running = true;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (!running) return;
    running = false;
    lastDraw = 0;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    try { render(performance.now()); } catch { /* the last frame stands */ }
  }

  /* ---------- interaction ---------- */
  function pt(e: any) {
    const r = canvas.getBoundingClientRect();
    const s = (e.touches && e.touches[0]) || e;
    return { x: s.clientX - r.left, y: s.clientY - r.top };
  }
  let pressAt: { x: number; y: number } | null = null, moved = false;
  function down(e: any) {
    dragging = true; const p = pt(e); lastX = p.x; lastY = p.y; e.preventDefault?.();
    pressAt = p; moved = false; mouse.x = p.x; mouse.y = p.y;
  }
  /** The city nearest a point on the canvas, within a finger's reach. */
  function cityAt(x: number, y: number) {
    let best: any = null, bestD = 22 * 22;
    for (const c of screenCities) {
      const dx = c.p[0] - x, dy = c.p[1] - y, d2 = dx * dx + dy * dy;
      if (d2 < bestD) { bestD = d2; best = c; }
    }
    return best;
  }
  function move(e: any) {
    const p = pt(e); mouse.x = p.x; mouse.y = p.y;
    if (dragging && pressAt && Math.hypot(p.x - pressAt.x, p.y - pressAt.y) > 6) moved = true;
    if (dragging) {
      const k = 0.32 / zoom;
      const dx = p.x - lastX, dy = p.y - lastY;
      rotate[0] += dx * k;
      rotate[1] = Math.max(-89, Math.min(89, rotate[1] - dy * k));
      vLon = dx * k; lastX = p.x; lastY = p.y; autoRotate = true;
    }
  }
  function up() {
    const press = pressAt;
    const wasDrag = moved;
    dragging = false; pressAt = null; moved = false;
    if (!press || wasDrag || !opts.onPick) return;
    const c = cityAt(press.x, press.y);
    if (c) opts.onPick(c.name);
  }
  function leave() { mouse.x = -1; mouse.y = -1; }
  function setZoom(z: number) { zoom = Math.max(1, Math.min(5, z)); }
  function wheel(e: any) { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)); }

  let pinch0 = 0, zoom0 = 1;
  function touchstart(e: any) {
    if (e.touches.length === 2) {
      pinch0 = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      zoom0 = zoom;
    } else down(e);
  }
  function touchmove(e: any) {
    if (e.touches.length === 2) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (pinch0) setZoom(zoom0 * d / pinch0);
    } else move(e);
  }
  function flyToEurope() {
    autoRotate = false; vLon = 0;
    const startR = rotate.slice() as [number, number], startZ = zoom, t0 = performance.now(), dur = 700;
    const targetR: [number, number] = [-EUROPE[0], -EUROPE[1] + 8], targetZ = 2.4;
    function step(now: number) {
      const u = Math.min(1, (now - t0) / dur);
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      rotate[0] = startR[0] + (targetR[0] - startR[0]) * e;
      rotate[1] = startR[1] + (targetR[1] - startR[1]) * e;
      zoom = startZ + (targetZ - startZ) * e;
      if (u < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  /** Step 120: turn to a city picked from the list (and come a little closer). */
  function flyTo(coord: [number, number]) {
    autoRotate = false; vLon = 0;
    const startR = rotate.slice() as [number, number], startZ = zoom, t0 = performance.now(), dur = 800;
    // The short way round, never a whole turn.
    let dLon = (-coord[0]) - startR[0];
    dLon = ((dLon + 540) % 360) - 180;
    const targetR: [number, number] = [startR[0] + dLon, Math.max(-60, Math.min(60, -coord[1] + 8))];
    const targetZ = Math.max(startZ, 1.6);
    function step(now: number) {
      const u = Math.min(1, (now - t0) / dur);
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      rotate[0] = startR[0] + (targetR[0] - startR[0]) * e;
      rotate[1] = startR[1] + (targetR[1] - startR[1]) * e;
      zoom = startZ + (targetZ - startZ) * e;
      if (u < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function dblclick() { flyToEurope(); }

  if (interactive) {
    canvas.addEventListener("mousedown", down);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    canvas.addEventListener("mouseleave", leave);
    canvas.addEventListener("wheel", wheel, { passive: false });
    canvas.addEventListener("touchstart", touchstart, { passive: false });
    canvas.addEventListener("touchmove", touchmove, { passive: false });
    window.addEventListener("touchend", up);
    canvas.addEventListener("dblclick", dblclick);
  }
  const ro = "ResizeObserver" in window ? new ResizeObserver(resize) : null;
  ro?.observe(canvas);
  window.addEventListener("resize", resize);
  resize();
  start();

  return {
    /** Step 120: the cities from the directory's figures. */
    setCities: (next: { name: string; coord: [number, number] }[]) => { if (!destroyed && next.length) cities = next; },
    /** Step 120: ring a city (or none). */
    setSelected: (name: string | null) => { selected = name; if (!running) { try { render(performance.now()); } catch { /* next frame */ } } },
    zoomIn: () => setZoom(zoom * 1.3),
    zoomOut: () => setZoom(zoom / 1.3),
    flyToEurope,
    flyTo,
    /** Land and borders, once the atlas has arrived. */
    setWorld: (next: Geography) => { if (next && !destroyed) { geo = next; if (!running) { try { render(performance.now()); } catch { /* next frame */ } } } },
    pause: stop,
    resume: start,
    destroy: () => {
      destroyed = true;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      if (interactive) {
        canvas.removeEventListener("mousedown", down);
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
        canvas.removeEventListener("mouseleave", leave);
        canvas.removeEventListener("wheel", wheel);
        canvas.removeEventListener("touchstart", touchstart);
        canvas.removeEventListener("touchmove", touchmove);
        window.removeEventListener("touchend", up);
        canvas.removeEventListener("dblclick", dblclick);
      }
      window.removeEventListener("resize", resize);
    },
  };
}

/* ---- Compact variant ------------------------------------------------------
   The same globe (same geography, arcs and light pulses) as a decorative,
   slowly self-rotating miniature for the workspace Dashboard's alumni card.
   Non-interactive by design: it is an ornament, not a control. */
export function MiniAlumniGlobe({ className = "", paused = false }: { className?: string; paused?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<any>(null);

  /* THE GLOBE IS BUILT IMMEDIATELY, BEFORE ANY NETWORK CALL.
     It used to be built inside the atlas download's `then`, so a slow,
     blocked or failed request meant no globe at all: that is why it was
     sometimes simply absent from the card. It now draws its sphere, its
     grid, its arcs and its cities from the first frame, and land and
     borders are painted in when, and only if, the atlas arrives. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    // The ornament is a slow, decorative turn at about 180px across: a
    // 24fps budget and a device pixel ratio of at most 1.5 make it cost a
    // fraction of what it did, and neither is visible at this size.
    const api = createGlobe(canvas, THEME, null, {
      autoRotate: true, interactive: false, fps: 24, maxDpr: 1.5,
    });
    apiRef.current = api;
    loadWorld().then((w) => { if (!disposed) api.setWorld(w); }).catch(() => { /* the base globe stands */ });
    return () => { disposed = true; apiRef.current = null; api.destroy(); };
  }, []);

  // Pausing STOPS THE LOOP rather than hiding anything: the last frame
  // stays on the canvas, so a paused globe is a still globe.
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    if (paused) api.pause(); else api.resume();
  }, [paused]);

  return <canvas ref={canvasRef} className={`block h-full w-full pointer-events-none ${className}`} aria-hidden />;
}

/* ---- The directory's figures, by city (Step 120) -------------------------
   Read once per visit (a module promise, like the atlas), without signing
   in: how many alumni work in each city, where and in what. Never a name. */
let statsPromise: Promise<GlobeCity[]> | null = null;
function loadCityStats(): Promise<GlobeCity[]> {
  if (statsPromise) return statsPromise;
  statsPromise = (async () => {
    const { data, error } = await (supabase as any).rpc("public_alumni_city_stats");
    if (error) throw error;
    return mergeCityStats(Array.isArray(data) ? (data as CityStatsRow[]) : []);
  })();
  statsPromise.catch(() => { statsPromise = null; });
  return statsPromise;
}

/* ---- One city's figures, opened from the globe (Step 120) ---------------- */
function CityPanel({ city, onClose, onShowCity }: { city: GlobeCity; onClose: () => void; onShowCity?: (key: string) => void }) {
  const maxCompany = Math.max(1, ...city.companies.map((c) => c.alumni));
  const classes = classesLine(city);
  return (
    <section
      aria-labelledby="globe-city-name"
      aria-live="polite"
      data-globe-city={city.key}
      className="globe-city w-full border border-separator bg-background/95 p-5 shadow-[0_18px_40px_-24px_hsl(var(--accent)/0.55)] backdrop-blur-sm sm:w-[20rem]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-body text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Our alumni in</p>
          <h3 id="globe-city-name" className="mt-1 font-serif text-2xl leading-tight text-accent">{city.name}</h3>
          {city.country && <p className="font-body text-xs text-muted-foreground">{city.country}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label="Close the figures" className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center text-muted-foreground hover:text-accent">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-4 font-serif text-3xl leading-none text-foreground">
        {city.alumni} <span className="font-body text-base text-muted-foreground">{city.alumni === 1 ? "alumnus" : "alumni"}</span>
      </p>
      {classes && <p className="mt-1.5 font-body text-xs text-muted-foreground">{classes}</p>}
      {city.companies.length > 0 && (
        <div className="mt-5">
          <p className="font-body text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">Where most of them work</p>
          <ul className="mt-2 space-y-1.5">
            {city.companies.map((c) => (
              <li key={c.name} className="font-body text-sm">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-foreground">{c.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{c.alumni}</span>
                </span>
                <span className="mt-1 block h-[3px] bg-accent/10" aria-hidden="true">
                  <span className="block h-full bg-accent/70" style={{ width: `${Math.round((c.alumni / maxCompany) * 100)}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {city.areas.length > 0 && (
        <div className="mt-5">
          <p className="font-body text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">Their fields</p>
          <ul className="mt-2 space-y-1">
            {city.areas.map((a) => (
              <li key={a.key} className="flex items-baseline justify-between gap-3 font-body text-sm">
                <span className="min-w-0 truncate text-foreground">{alumniCareerLabel(a.key)}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{a.alumni}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {onShowCity && (
        <button type="button" onClick={() => onShowCity(city.key)} className="mt-5 font-body text-sm text-accent underline underline-offset-4 hover:no-underline">
          See them in the list below
        </button>
      )}
    </section>
  );
}

/* ---- React component ------------------------------------------------------ */
export default function AlumniGlobe({ onShowCity }: { onShowCity?: (cityKey: string) => void } = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<any>(null);
  const [cities, setCities] = useState<GlobeCity[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const byName = useMemo(() => {
    const m = new Map<string, GlobeCity>();
    for (const c of cities ?? []) if (!m.has(c.name)) m.set(c.name, c);
    return m;
  }, [cities]);
  // One panel at a time: over the globe from 640px, under it on a phone.
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const pickRef = useRef<(name: string) => void>(() => {});
  pickRef.current = (name: string) => setPicked((cur) => (cur === name ? null : name));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    // Built first, geography added when it lands: a failed atlas download
    // now costs the land masses, not the whole globe.
    const api = createGlobe(canvas, THEME, null, { onPick: (name) => pickRef.current(name) });
    apiRef.current = api;
    // Desktop/tablet: default focus on Europe
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches) {
      api.flyToEurope();
    }
    loadWorld().then((w) => { if (!disposed) api.setWorld(w); }).catch(() => { /* the base globe stands */ });
    // Step 120: the cities and their figures, from the directory.
    loadCityStats().then((list) => {
      if (disposed) return;
      setCities(list);
      const dest = globeDestinations(list);
      if (dest.length) api.setCities(dest.map((c) => ({ name: c.name, coord: c.coord as [number, number] })));
    }).catch(() => { /* the cities as of Step 120 stand */ });
    return () => { disposed = true; apiRef.current = null; api.destroy(); };
  }, []);

  useEffect(() => { apiRef.current?.setSelected(picked); }, [picked]);

  // The cities a reader can open: Milan, then those drawn on the globe.
  const openable = useMemo(() => {
    if (!cities) return [] as GlobeCity[];
    const milan = cities.find((c) => c.key === ORIGIN_CITY);
    return [...(milan ? [milan] : []), ...globeDestinations(cities)];
  }, [cities]);
  const pickedCity = picked ? byName.get(picked) ?? null : null;

  const zoomButtons = (
    <>
      <button
        type="button"
        aria-label="Zoom in"
        onClick={() => apiRef.current?.zoomIn()}
        className="flex h-[34px] w-[34px] items-center justify-center border border-separator text-accent transition-colors hover:bg-accent hover:text-white hover:border-accent"
      >
        +
      </button>
      <button
        type="button"
        aria-label="Zoom out"
        onClick={() => apiRef.current?.zoomOut()}
        className="flex h-[34px] w-[34px] items-center justify-center border border-separator text-accent transition-colors hover:bg-accent hover:text-white hover:border-accent"
      >
        −
      </button>
    </>
  );

  const europeButton = (
    <button
      type="button"
      onClick={() => apiRef.current?.flyToEurope()}
      className="flex h-[34px] sm:h-7 items-center justify-center border border-separator px-2.5 text-[11px] uppercase tracking-wide text-accent transition-colors hover:bg-accent hover:text-white hover:border-accent"
    >
      Europe
    </button>
  );

  return (
    // THE SITE'S RHYTHM, NOT A MARGIN OF ITS OWN. This is the first of
    // four blocks stacked inside one section on /people/alumni, and it
    // owns the join into "Our Founders" because a block inside a section
    // has only its own margin to give. See the note in Alumni.tsx.
    <div className="mb-section-wide-sm md:mb-section-wide">
      <div className="relative w-full" style={{ height: "clamp(360px, 46vw, 560px)" }}>
        <canvas ref={canvasRef} className="block h-full w-full" aria-label="A globe of the cities where our alumni work. Press a city to see its figures." role="img" />
        {/* Desktop/tablet: overlay top-right (zoom only) */}
        <div className="absolute right-3.5 top-3.5 z-10 hidden flex-col gap-1.5 sm:flex">
          {zoomButtons}
        </div>
        {/* Mobile: overlay bottom-right (zoom + Europe) */}
        <div className="absolute bottom-3 right-3 z-10 flex flex-row gap-1.5 sm:hidden">
          {zoomButtons}
          {europeButton}
        </div>
        {/* Step 120: a city's figures, over the globe on a wider screen. */}
        {pickedCity && wide && (
          <div className="absolute left-3.5 top-3.5 z-10">
            <CityPanel city={pickedCity} onClose={() => setPicked(null)} onShowCity={onShowCity} />
          </div>
        )}
      </div>
      {/* On a phone, under the globe. */}
      {pickedCity && !wide && (
        <div className="mt-4">
          <CityPanel city={pickedCity} onClose={() => setPicked(null)} onShowCity={onShowCity} />
        </div>
      )}
      {/* Every city that can be opened, for the keyboard and for anyone who
          would rather choose from a list. */}
      {openable.length > 0 && (
        <div className="mt-5 text-center" data-globe-cities>
          <p className="font-body text-sm text-muted-foreground">Press a city on the globe, or choose one, to see where our alumni work there.</p>
          <ul className="mt-3 flex flex-wrap justify-center gap-x-1 gap-y-1.5">
            {openable.map((c) => (
              <li key={c.key}>
                <button
                  type="button"
                  aria-pressed={picked === c.name}
                  onClick={() => {
                    const next = picked === c.name ? null : c.name;
                    setPicked(next);
                    if (next && c.coord) apiRef.current?.flyTo(c.coord);
                  }}
                  className={`px-2 py-1 font-body text-sm transition-colors ${picked === c.name ? "bg-accent text-accent-foreground" : "text-accent hover:bg-accent/10"}`}
                >
                  {c.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}


/* ---- The night globe (Step 123b) -------------------------------------------
   The same globe, on the semester story's night sky: a dark sea, the land in
   a soft greyed lilac, arcs and pulses of light from Milan to every city
   where two alumni or more work, read from the directory's figures. A slow,
   decorative turn (none under reduced motion), and a still frame of the same
   globe for the pictures downloaded from the story. */
const NIGHT_THEME = {
  seaGrad: true, seaHi: "rgba(52, 46, 78, 0.95)", seaLo: "rgba(12, 10, 22, 0.97)",
  grid: "rgba(255,255,255,1)", gridAlpha: 0.05,
  land: "rgba(198, 191, 226, 0.30)",
  border: "rgba(222, 217, 240, 0.5)", borderWidth: 0.4, borderAlpha: 0.32,
  coast: "rgba(222, 217, 240, 0.42)", coastWidth: 0.5,
  arc: "#CAC3E4", arcWidth: 1.1, arcAlpha: 0.55,
  flash: "#FFFFFF", flashFade: "rgba(255,255,255,0)",
  dot: "#EEEBF7", dotHi: "#FFFFFF", origin: "#FFFFFF",
  rim: "rgba(202,195,228,0.42)", rimWidth: 1,
  labelFont: SERIF, labelBg: "#1F0F4D", labelText: "#FFFFFF", labelBorder: "#1F0F4D",
};

async function nightCities(): Promise<{ name: string; coord: [number, number] }[]> {
  try {
    const dest = globeDestinations(await loadCityStats());
    if (dest.length) return dest.map((c) => ({ name: c.name, coord: c.coord as [number, number] }));
  } catch { /* the cities of Step 120 stand */ }
  return CITIES;
}

export function NightAlumniGlobe({ className = "", still = false }: { className?: string; still?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    const api = createGlobe(canvas, NIGHT_THEME, null, { autoRotate: !still, interactive: false, fps: 30, maxDpr: 2 });
    if (still) api.pause();
    loadWorld().then((w) => { if (!disposed) api.setWorld(w); }).catch(() => { /* the base globe stands */ });
    nightCities().then((list) => { if (!disposed) api.setCities(list); });
    return () => { disposed = true; api.destroy(); };
  }, [still]);
  return <canvas ref={canvasRef} className={`block h-full w-full pointer-events-none ${className}`} aria-hidden data-night-globe />;
}

/** A still frame of the night globe, framed on Europe, painted on a picture. */
export async function paintNightGlobe(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): Promise<void> {
  const [world, cities] = await Promise.all([loadWorld().catch(() => baseWorld()), nightCities()]);
  const canvas = document.createElement("canvas");
  canvas.style.position = "fixed";
  canvas.style.left = "-10000px";
  canvas.style.top = "0";
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  document.body.appendChild(canvas);
  try {
    const api = createGlobe(canvas, NIGHT_THEME, world, { autoRotate: false, interactive: false, maxDpr: 1 });
    api.setCities(cities);
    api.pause();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    api.pause();
    ctx.drawImage(canvas, x, y, size, size);
    api.destroy();
  } finally {
    canvas.remove();
  }
}
