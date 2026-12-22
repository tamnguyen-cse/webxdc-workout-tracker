/* ============ LIQUID GLASS — the floating glass bends what slides under its rim ============ */
/* After Liquid Glass UI (github.com/bilalgursen/liquid-glass, MIT): its first GlassCard
   (commit 6bb1a4d) baked the rim's refraction into a displacement map and handed it to an SVG
   filter used as a backdrop-filter, so the real page behind the glass bends towards its middle
   near the rim, then frosts. The kit now draws in WebGL2 from React; this is that first
   version without React, for the glass that floats over the page: the bottom tab dock, the
   header's round buttons and the header's workout timer.
   Only Chromium renders an SVG filter in backdrop-filter (Delta Chat on desktop and Android).
   Elsewhere (iOS WebKit, Firefox) the glass keeps its CSS frost from css/page.css and
   css/app-bar.css. The same CSS frost shows while a glass changes size (the dock compacting on
   scroll), until the new size has settled and its map is drawn. One filter serves every glass
   of the same size and corners. */
const GLASS_TARGETS = ".tabs, .iconbtn.hdr-pill, #hdr-timer .gtimer";
const GLASS_FROST = 2; /* px of blur, as the CSS fallback's blur(2px) */
const GLASS_SATURATE = 1.8; /* as the CSS fallback's saturate(1.8) */
const GLASS_BEND = 0.45; /* the furthest pull at the rim, × half the glass's short side */
const GLASS_FALLOFF = 8; /* the pull fades as (1 − depth / half)^8, so it keeps to the rim */
const GLASS_SETTLE_MS = 150;
const GLASS_KEEP = 16; /* filters kept; the oldest goes first */
const glassFilters = new Map(); /* "w×h×r" → filter id, oldest first */
const glassSettle = new WeakMap(); /* element → pending timeout */
let glassDefs = null;
let glassSeq = 0;

function bindLiquidGlass() {
  if (!/Chrome\//.test(navigator.userAgent)) return;
  document.documentElement.classList.add("lg-refract");
  const ro = new ResizeObserver((entries) => entries.forEach((e) => fitGlass(e.target, ro)));
  const watch = () => document.querySelectorAll(GLASS_TARGETS).forEach((el) => ro.observe(el));
  watch();
  /* paintTimer() replaces the header timer's markup when a timer starts or stops */
  const timer = $("#hdr-timer");
  if (timer) new MutationObserver(watch).observe(timer, { childList: true });
}

function fitGlass(el, ro) {
  clearTimeout(glassSettle.get(el));
  if (!el.isConnected) {
    ro.unobserve(el);
    return;
  }
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
  /* hidden, or square (the left rail from 900px): no glass there */
  if (!w || !h || !r) {
    clearGlass(el);
    return;
  }
  const key = w + "x" + h + "x" + Math.round(r);
  if (glassFilters.has(key)) {
    setGlass(el, key);
    return;
  }
  clearGlass(el);
  glassSettle.set(
    el,
    setTimeout(() => {
      makeGlassFilter(key, w, h, r);
      setGlass(el, key);
    }, GLASS_SETTLE_MS),
  );
}

function setGlass(el, key) {
  const value = "url(#" + glassFilters.get(key) + ")";
  el.style.setProperty("-webkit-backdrop-filter", value);
  el.style.setProperty("backdrop-filter", value);
  el.dataset.glass = key;
}

function clearGlass(el) {
  if (!el.dataset.glass) return;
  el.style.removeProperty("-webkit-backdrop-filter");
  el.style.removeProperty("backdrop-filter");
  delete el.dataset.glass;
}

/* The filter: bend the backdrop by the map, frost it, keep it opaque to the rim (the blur
   would otherwise fade it into the transparent outside), then saturate it. */
function makeGlassFilter(key, w, h, r) {
  if (glassFilters.has(key)) return;
  if (!glassDefs) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.style.position = "absolute";
    glassDefs = document.createElementNS(svg.namespaceURI, "defs");
    svg.append(glassDefs);
    document.body.append(svg);
  }
  const map = glassMap(w, h, r);
  const id = "lg-" + ++glassSeq;
  glassDefs.insertAdjacentHTML(
    "beforeend",
    '<filter id="' + id + '" x="0" y="0" width="' + w + '" height="' + h + '"' +
      ' filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">' +
      '<feImage href="' + map.href + '" x="0" y="0" width="' + w + '" height="' + h + '"' +
      ' preserveAspectRatio="none" result="map"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="map" scale="' + map.scale + '"' +
      ' xChannelSelector="R" yChannelSelector="G" result="bent"/>' +
      '<feGaussianBlur in="bent" stdDeviation="' + GLASS_FROST + '" result="frost"/>' +
      '<feComponentTransfer in="frost" result="solid"><feFuncA type="table" tableValues="1 1"/>' +
      "</feComponentTransfer>" +
      '<feColorMatrix in="solid" type="saturate" values="' + GLASS_SATURATE + '"/></filter>',
  );
  glassFilters.set(key, id);
  if (glassFilters.size > GLASS_KEEP) dropGlassFilter(glassFilters.keys().next().value);
}

function dropGlassFilter(key) {
  document.getElementById(glassFilters.get(key))?.remove();
  glassFilters.delete(key);
  document.querySelectorAll('[data-glass="' + key + '"]').forEach(clearGlass);
}

/* The kit's map for a rounded box: each point near the rim looks towards the middle, by
   GLASS_BEND × (1 − depth / half)^GLASS_FALLOFF, smoothed out just past the edge. R and G hold
   the x and y pull around 0.5; feDisplacementMap's scale turns them back into px. */
function glassMap(w, h, r) {
  const half = Math.min(w, h) / 2;
  const pull = GLASS_BEND * half;
  const off = new Float32Array(w * h * 2);
  let max = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      const d = roundedBoxDistance(px, py, w / 2 - r, h / 2 - r) - r;
      const ratio = Math.min(Math.max(1 - Math.abs(d) / half, 0), 1);
      const k = pull * Math.pow(ratio, GLASS_FALLOFF) * smoothstep(1.5, -0.5, d);
      const len = Math.max(Math.hypot(px, py), 0.0001);
      const i = (y * w + x) * 2;
      off[i] = (-px / len) * k;
      off[i + 1] = (-py / len) * k;
      max = Math.max(max, Math.abs(off[i]), Math.abs(off[i + 1]));
    }
  }
  const scale = Math.max(max * 2, 1);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    img.data[i * 4] = Math.round((off[i * 2] / scale + 0.5) * 255);
    img.data[i * 4 + 1] = Math.round((off[i * 2 + 1] / scale + 0.5) * 255);
    img.data[i * 4 + 2] = 128;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return { href: canvas.toDataURL(), scale: scale };
}

function roundedBoxDistance(px, py, bx, by) {
  const dx = Math.abs(px) - bx;
  const dy = Math.abs(py) - by;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
}

function smoothstep(a, b, x) {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}
