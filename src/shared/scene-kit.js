// ---------------------------------------------------------------------------
// What the header is drawn with: shapes, lights, the wall and the floor.
// A scene is 256 × 90 (x 200 to 456), standing on the floor at y 80.
// ---------------------------------------------------------------------------
// Ids of the gradients and masks: counted again for each scene, so that the same scene always gives the same markup
// (a card lives in its own shadow root, where its ids cannot clash with another's). `prefix` tells its drawings apart.
let idPrefix = "";
let idCount = 0;
export const countIds = (prefix) => {
  idPrefix = prefix;
  idCount = 0;
};
export const nextId = () => `sc-${idPrefix}${++idCount}`;
export const seq = (a, b, step = 1) => {
  const [from, to] = b === undefined ? [0, a] : [a, b];
  return Array.from({ length: Math.max(0, Math.ceil((to - from) / step)) }, (_, i) => from + i * step);
};

// The day or night colours of a scene: called with the two values, it gives the one to use. `t`, `t2` and `hi` are quiet
// tones of the wall, for what must stay behind the subject.
export const scenePalette = ([day, dark, ground, darkGround], night) => {
  const k = (d, n) => (night ? n : d);
  k.n = night;
  k.wall = night ? dark : day;
  k.floor = night ? darkGround : ground;
  k.t = night ? mixHex(k.wall, "#ffffff", 0.075) : mixHex(k.wall, "#40526a", 0.115);
  k.t2 = night ? mixHex(k.wall, "#ffffff", 0.13) : mixHex(k.wall, "#40526a", 0.2);
  k.hi = night ? mixHex(k.wall, "#ffffff", 0.04) : mixHex(k.wall, "#ffffff", 0.55);
  return k;
};
export const mixHex = (a, b, t) => {
  const at = (c, i) => Number.parseInt(c.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * t).toString(16).padStart(2, "0")).join("")}`;
};
const greyed = (c, t) => {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
  const y = Math.round(0.3 * r + 0.59 * g + 0.11 * b).toString(16).padStart(2, "0");
  return mixHex(c, `#${y}${y}${y}`, t);
};

// Pulls every colour of a drawing towards the wall, `m` from 0 (as it is) to 1 (the wall).
export const muted = (k, svg, m = k(0.56, 0.6)) =>
  svg.replace(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi, (c) => {
    const full = c.length === 4 ? `#${[...c.slice(1)].map((x) => x + x).join("")}` : c;
    return full === "#000000" ? full : mixHex(greyed(full, 0.42), k.wall, m);
  });

// Shapes, as markup.
export const rectSvg = (x, y, w, h, f, rx = 0, e = "") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"${rx ? ` rx="${rx}"` : ""} ${e}/>`;

// A shape filled with one colour fading from `o1` to `o2`: light spilling on the floor, a beam.
export const fadeSvg = (d, c, o1, o2, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => {
  const i = nextId();
  return `<linearGradient id="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${c}" stop-opacity="${o1}"/><stop offset="1" stop-color="${c}" stop-opacity="${o2}"/></linearGradient><path d="${d}" fill="url(#${i})"/>`;
};
export const dotSvg = (x, y, r, f, e = "") =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
export const pathSvg = (d, f = "none", s = null, w = 2, e = "") =>
  `<path d="${d}" fill="${f}"${s ? ` stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"` : ""} ${e}/>`;

// Fades a drawing in from x `a` to x `b_`.
export const fadedIn = (g, a = 202, b_ = 262) => {
  const i = nextId();
  return `<linearGradient id="${i}l" gradientUnits="userSpaceOnUse" x1="${a}" y1="0" x2="${b_}" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="${i}" maskUnits="userSpaceOnUse" x="150" y="-20" width="320" height="120"><rect x="150" y="-20" width="320" height="120" fill="url(#${i}l)"/></mask><g mask="url(#${i})">${g}</g>`;
};
export const labelSvg = (x, y, t, sz, f, a = "middle", w = 700) =>
  `<text x="${x}" y="${y}" font-family="Roboto, sans-serif" font-size="${sz}" font-weight="${w}" fill="${f}" text-anchor="${a}">${t}</text>`;

// A halo around (x, y), in the colour of a light.
export const glowSvg = (x, y, r, c, o = 0.6, ry = null) => {
  const i = nextId();
  return `<radialGradient id="${i}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset=".45" stop-color="${c}" stop-opacity="${o * 0.45}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry || r}" fill="url(#${i})"/>`;
};
export const band = (y, h, c) =>
  rectSvg(-1200, y, 1656, h, c);
export const tiled = (w, h, inner, x, y, ww, hh, e = "") => {
  const i = nextId();
  return `<pattern id="${i}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${inner}</pattern><rect x="${x}" y="${y}" width="${ww}" height="${hh}" fill="url(#${i})" ${e}/>`;
};

// Wall and floor, by day and by night.
export const WALLS = {
  main: ["#e6ecfa", "#1e2538", "#c99a68", "#5b4130"],
  offline: ["#2c2c2a", "#2c2c2a", "#444441", "#444441"],
};

// The wall of any width: the scene stands on its right edge (x 456), its texture repeats to the left.
export const wallSvg = (k) => {
  const skirting = k("#ffffff", "#59616f");
  return band(0, 80.5, k.wall) + fadeSvg("M-1200 0H456V80H-1200Z", k("#6b5a48", "#000000"), 0, k(0.1, 0.22)) +
    band(73.5, 7, skirting) + band(73.5, 1, mixHex(skirting, "#5b6778", 0.22)) + band(78.6, 1.4, mixHex(skirting, "#5b6778", 0.18));
};

// The 10 px of floor under it.
export const floorSvg = (k) => {
  const c = k.floor;
  const joint = mixHex(c, "#000000", 0.2);
  const planks = pathSvg("M8 81v4.4M31 85.4v4.6", "none", joint, 0.9) + pathSvg("M18 83.2h11M38 87.6h8M0 87.6h1", "none", mixHex(c, "#000000", 0.09), 0.7);
  return band(80, 10, c) + band(80, 1.3, mixHex(c, "#ffffff", k(0.25, 0.12))) + band(81.3, 0.8, joint) + tiled(46, 90, planks, -1200, 80, 1656, 10) +
    band(85.2, 0.7, mixHex(c, "#000000", 0.13));
};
