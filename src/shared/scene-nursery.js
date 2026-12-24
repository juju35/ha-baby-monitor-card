// ---------------------------------------------------------------------------
// The picture of the header: the baby, on the monitor's screen, in its crib, in a bassinet or close up
// ---------------------------------------------------------------------------
import { decorSvg } from "./scene-furniture.js";
import { BABY_ALERT, blanketColor, blinkSvg, faceSvg, goneSvg, hairSvg, lyingSvg, sheetSvg, teddySvg } from "./scene-baby.js";
import { dotSvg, glowSvg, labelSvg, muted, nextId, pathSvg, rectSvg, seq } from "./scene-kit.js";

const BM_SCENE_COLORS = { crying: BABY_ALERT, face: BABY_ALERT, leave: BABY_ALERT, fence: BABY_ALERT, noise: "#ef8a1a", calm: "#2e9e44" };
const BM_MOODS = { crying: "crying", face: "covered", leave: "gone", fence: "awake" };
const SLEEPY = (k) => k("#5b6fe0", "#9db0ff");

// Cuts a drawing to the rounded rectangle given.
const clipSvg = (x, y, w, h, rx, svg) => {
  const id = nextId();
  return `<clipPath id="${id}">${rectSvg(x, y, w, h, "#fff", rx)}</clipPath><g clip-path="url(#${id})">${svg}</g>`;
};

// z's floating up from (x, y), one after the other when `loop` is set.
const sleepSvg = (x, y, color, loop, size = 1) =>
  [[0, 0, 9], [8, 8, 12], [18, 18, 15]].map(([dx, dy, s], i) => blinkSvg(labelSvg(x + dx * size, y - dy * size, "z", s * size, color), loop ? 3 : 0, i * 0.8, "0;1;0")).join("");

// Sound waves from (x, y), to the left (`dir` -1) or the right (1).
const wavesSvg = (x, y, dir, n, color, pace) =>
  `<g class="waves">${seq(n).map((i) => blinkSvg(pathSvg(`M${x + dir * i * 7} ${y - 6 - i * 4}q${dir * (5 + i * 2)} ${6 + i * 4} 0 ${12 + i * 8}`, "none", color, 2.6), pace / 2, (i * pace) / 6)).join("")}</g>`;

// A round sign over a picture that shows nothing: offline or privacy.
const signSvg = (k, x, y, off) =>
  dotSvg(x, y, 17, off ? "#5f5e5a" : k("#5b9a2b", "#639922")) +
  `<g transform="translate(${x - 314} ${y - 40})">${off ? pathSvg("M304 36q10 -8 20 0M308 41q6 -5 12 0M314 46.500v.1M304 30l20 20", "none", "#ffffff", 2.6) : pathSvg("M303 40q11 -12 22 0q-11 12 -22 0ZM304 30l20 20", "none", "#ffffff", 2.4) + dotSvg(314, 40, 3.2, "#ffffff")}</g>`;

// The line of the safe fence, crossed.
const fenceSvg = (x0, x1, y) => pathSvg(`M${x0} ${y}H${x1}`, "none", BABY_ALERT, 2.6, 'class="fence" stroke-dasharray="6 5"');

// Each picture: how it is drawn for a mood, where its waves, z's and signs go, and the width it takes in a narrow header.
// All stand on the floor (y 80) and end at x 399, clear of the button at the header's right.
const PICTURES = {
  // The parent's unit: the baby on its screen, the level of the sound in its lights.
  monitor: {
    short: 0.78,
    sign: [328, 37],
    waves: [260, 40, -1],
    draw: (k, { mood, status, blind, loop, color }) => {
      const shell = k("#ffffff", "#d5dde8");
      const lit = { crying: 5, noise: 3 }[status] ?? 1;
      const lights = seq(5).map((i) => {
        const on = !blind && i < lit;
        const alert = BM_MOODS[status] && status !== "crying";
        const light = rectSvg(280 + i * 13, 71, 9, 4, on ? (alert ? BABY_ALERT : ["#2e9e44", "#2e9e44", "#ffb300", "#ff7043", "#e53935"][i]) : k("#c6cfda", "#8d9aad"), 2);
        return on && (i > 1 || alert) ? blinkSvg(light, loop && loop / 4) : light;
      }).join("");
      const bed = rectSvg(289, 14, 82, 60, "#dfe9f2", 9) + lyingSvg(330, 35, 14, mood, loop && loop / 4) + (status === "fence" ? fenceSvg(289, 371, 52) : "");
      const picture = clipSvg(274, 10, 112, 55, 4, rectSvg(274, 10, 112, 55, blind ? "#141b25" : color === BABY_ALERT ? "#4a2030" : "#17324a") + (blind ? "" : bed));
      return `<ellipse cx="330" cy="80.5" rx="66" ry="2.6" fill="#000" opacity=".16"/>${rectSvg(380, -14, 6, 26, shell, 3, 'stroke="#aab7c6"')}${rectSvg(264, 3, 132, 77, shell, 12, 'stroke="#aab7c6" stroke-width="1.4"')}` +
        rectSvg(271, 7, 118, 61, "#141b25", 6) + picture + pathSvg("M274 10h50l-26 55h-24Z", "#ffffff", null, 0, 'opacity=".06"') + lights + (blind ? "" : blinkSvg(dotSvg(380, 16, 2.4, "#e53935"), loop && loop / 3)) + dotSvg(367, 73, 3.6, "#5b7cfa") + dotSvg(379, 73, 3.6, k("#c6cfda", "#8d9aad"));
    },
    sleep: [349, 33, "#5b6fe0", 0.7],
  },
  // The crib seen from above, as the camera sees it.
  crib: {
    sign: [322, 40],
    waves: [345, 31, 1],
    sleep: [342, 34],
    draw: (k, { mood, status, loop, short }) => {
      const [x, w] = short ? [297, 102] : [247, 152];
      const wood = k("#d9a871", "#a87a4c");
      const cx = short ? 336 : 315;
      const frame = `<ellipse cx="${x + w / 2}" cy="80" rx="${w / 2}" ry="3" fill="#000" opacity=".14"/>${rectSvg(x, 2, w, 90, wood, 14, `stroke="${k("#b98a56", "#7d5732")}"`)}`;
      const bed = sheetSvg(k, x + 8, 9, w - 16, 90) + lyingSvg(cx, 33, 16.5, mood, loop && loop / 4) + (short ? "" : teddySvg(370, 48));
      return clipSvg(-1200, -30, 1656, 110, 0, frame + bed) + (status === "fence" ? fenceSvg(x + 6, x + w - 6, 6) : "");
    },
  },
  // A wicker bassinet on its stand, its hood up.
  bassinet: {
    short: 0.7,
    sign: [324, 44],
    waves: [306, 24, -1],
    sleep: [293, 31],
    draw: (k, { mood, status, loop }) => {
      const wicker = k("#f3e6d2", "#c9b79c");
      const rim = k("#d8bf98", "#a48a63");
      const cloth = blanketColor(mood, "#ffd27a");
      const weave = seq(11).map((i) => pathSvg(`M${259 + i * 11} 50q5.500 4 11 0M${264 + i * 10.4} 58q5 4 10.400 0`, "none", rim, 1.6)).join("");
      const hood = pathSvg("M337 44C335 8 369 -6 391 14Q399 26 393 44Z", k("#8fb8e8", "#5f87b8")) + pathSvg("M337 44C337 10 369 -4 391 14M349 44C349 20 371 4 391 14M365 44C365 28 379 14 391 14", "none", "#ffffff", 1.6, 'opacity=".6"');
      const legs = pathSvg("M279 66l-10 13M367 66l10 13M281 79l82 -13M365 79l-82 -13", "none", "#a9763f", 4);
      const cover = mood === "gone" ? "M259 42Q259 36 276 37q20 -4 34 1v6h-51Z" : "M259 42Q259 31 281 31q20 0 34 8v7h-56Z";
      const pillow = `<ellipse cx="337" cy="38" rx="20" ry="8" fill="#ffffff"/>`;
      const baby = {
        gone: () => goneSvg(329, 26, 13),
        covered: () => hairSvg(329, 27, 15) + pathSvg("M300 42q6 -22 30 -21q20 2 22 21Z", cloth) + pathSvg("M311 26q10 -8 26 -3", "none", "#ffffff", 2.4),
        // Sitting up, over the rim.
        awake: () => pathSvg("M311 44q0 -20 18 -20t18 20Z", "#6fa8dc") + faceSvg(329, 14, 14, "awake", 0, k("#7fb4e6", "#ffffff")) + [312, 346].map((x) => dotSvg(x, 38, 4.4, "#f9cba8")).join(""),
      }[mood]?.() ?? faceSvg(329, 27, 15, mood, loop && loop / 4, k("#7fb4e6", "#ffffff"));
      return `<ellipse cx="323" cy="80.5" rx="58" ry="2.6" fill="#000" opacity=".16"/>${legs}${hood}${pathSvg(cover, cloth)}${pillow}${baby}${pathSvg("M253 42H395Q391 70 369 70H281Q257 70 253 42Z", wicker)}${weave}${rectSvg(249, 39, 150, 8, rim, 4)}${pathSvg("M283 47q8 9 16 0q8 9 16 0q8 9 16 0q8 9 16 0q8 9 16 0", "#ffffff")}` +
        (status === "fence" ? fenceSvg(252, 396, 43) : "");
    },
  },
  // The baby close up, its head on the pillow.
  portrait: {
    short: 0.74,
    sign: [324, 42],
    waves: [369, 28, 1],
    sleep: [364, 32],
    draw: (k, { mood, status, loop }) => {
      const pillow = `<ellipse cx="324" cy="52" rx="72" ry="34" fill="${k("#ffffff", "#cfd9e6")}" stroke="${k("#b8c7d9", "#93a3b8")}" stroke-width="1.4"/>`;
      const cloth = blanketColor(mood, "#8fb8e8");
      const raised = mood === "covered" ? -26 : mood === "gone" ? 6 : 0;
      const dots = [[272, 74], [288, 67], [308, 76], [330, 71], [348, 77], [364, 68], [380, 76]].map(([x, y]) => dotSvg(x, y, 2, "#ffffff", 'opacity=".8"')).join("");
      const blanket = pathSvg(`M248 82q4 ${-24 + raised} 38 ${-22 + raised}q38 9 76 0q34 -2 38 ${22 - raised}Z`, cloth) + pathSvg(`M258 ${64 + raised * 0.9}q14 -6 30 ${-4 + raised * 0.1}q36 9 72 0q16 -2 30 5`, "none", "#ffffff", 3.4) + dots;
      const head = mood === "gone" ? goneSvg(324, 38, 25) : mood === "covered" ? hairSvg(324, 40, 31) : faceSvg(324, 40, 31, mood, loop && loop / 4);
      const hands = mood === "gone" || mood === "covered" ? "" : [286, 362].map((x) => dotSvg(x, 60, 7, "#f9cba8")).join("");
      return clipSvg(-1200, -30, 1656, 110, 0, pillow + head + blanket + hands) + (status === "fence" ? fenceSvg(250, 398, 70) : "");
    },
  },
};

export const BM_PICTURES = Object.keys(PICTURES);

// The header: the picture chosen (`style`), large, in front of a quiet nursery. `light`: the night light is on; `side`: something stands
// at the right of the header (the privacy button), the lamp goes to the left; `short`: a narrow header.
export const nurseryScene = (k, { status, style, light, side, short, loop }) => {
  const p = PICTURES[style] ?? PICTURES.monitor;
  const off = status === "offline";
  const blind = off || status === "privacy";
  const color = BM_SCENE_COLORS[status];
  const pace = status === "crying" ? loop / 4 : loop;
  const lampDrawing = rectSvg(408, 54, 26, 26, "#ffd98a", 1) + pathSvg("M408 67h26", "none", "#d9a94a", 1) + pathSvg("M421 54v-10", "none", "#8b98a8", 2) +
    pathSvg("M412 44l4 -11h10l4 11Z", light ? "#ffd76a" : "#ffb5c5");
  const lamp = `<g${side ? ' transform="translate(-216 0)"' : ""}>${light && !off ? glowSvg(421, 40, 46, "#ffcf5a", 0.75) + lampDrawing : muted(k, lampDrawing, k(0.35, 0.45))}</g>`;
  const room = decorSvg(k, "kids", -10, k(0.62, 0.68), [320, 42, 104, 44]) + lamp;
  const scaled = short && p.short;
  const fit = (svg) => (scaled ? `<g transform="translate(${399 * (1 - p.short)} ${80 * (1 - p.short)}) scale(${p.short})">${svg}</g>` : svg);
  const at = (x) => (short && !p.short ? x + 21 : x);
  const look = { mood: BM_MOODS[status] ?? "asleep", status, blind, loop, short, color };
  if (blind) {
    // Nothing can be seen: the picture in grey (offline), or barely there (privacy), and its sign.
    const [x, y] = p.sign;
    const drawing = p.draw(k, { ...look, loop: 0 });
    return room + fit((p === PICTURES.monitor && !off ? drawing : muted(k, drawing, off ? 0.8 : k(0.55, 0.6))) + signSvg(k, at(x), y, off));
  }
  const halo = status === "calm" ? glowSvg(324, 40, 120, k("#ffffff", "#7f8fe0"), k(0.8, 0.3), 70) : glowSvg(324, 46, 130, color, 0.38, 75);
  const [wx, wy, dir] = p.waves;
  const waves = status === "crying" || status === "noise" ? wavesSvg(at(wx), wy, dir, status === "crying" ? 3 : 2, color, pace) : "";
  const [zx, zy, zc, size] = p.sleep;
  const sleep = status === "calm" ? sleepSvg(at(zx), zy, zc ?? SLEEPY(k), loop, size) : "";
  const warn = ["face", "leave", "fence"].includes(status) ? `<g class="warn">${dotSvg(388, 12, 10, BABY_ALERT, 'stroke="#fff" stroke-width="2"')}${rectSvg(386.7, 6, 2.6, 7.6, "#ffffff", 1.3)}${dotSvg(388, 16.8, 1.6, "#ffffff")}</g>` : "";
  return room + halo + fit(p.draw(k, look) + waves + sleep + warn);
};
