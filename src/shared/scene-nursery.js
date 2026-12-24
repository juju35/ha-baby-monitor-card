// ---------------------------------------------------------------------------
// The picture of the header: the crib and the baby
// ---------------------------------------------------------------------------
import { decorSvg } from "./scene-furniture.js";
import { dotSvg, glowSvg, labelSvg, muted, pathSvg, rectSvg, seq } from "./scene-kit.js";

const BM_SCENE_COLORS = { crying: "#e53935", face: "#e53935", leave: "#e53935", fence: "#e53935", noise: "#ef8a1a", calm: "#2e9e44" };
const SKIN = "#f3c19d";
const HAIR = "#7a4a28";
const FACE = "#7a2b2b";

// The baby's head at (x, y), asleep, awake or crying.
const headSvg = (x, y, mood, loop) => {
  const asleep = pathSvg(`M${x - 9} ${y}q3 3 6 0M${x + 3} ${y}q3 3 6 0M${x - 3} ${y + 7}q3 2 6 0`, "none", FACE, 1.8);
  const awake = dotSvg(x - 5.5, y, 1.8, FACE) + dotSvg(x + 5.5, y, 1.8, FACE) + pathSvg(`M${x - 4} ${y + 6}q4 4 8 0`, "none", FACE, 1.8);
  const tears = `<g>${pathSvg(`M${x - 11} ${y + 4}q-3 5 0 6M${x + 11} ${y + 4}q3 5 0 6`, "none", "#1e9bf0", 3)}${loop ? `<animate attributeName="opacity" values="1;.2;1" dur="${loop}s" repeatCount="indefinite"/>` : ""}</g>`;
  const crying = `${pathSvg(`M${x - 9} ${y - 2}l6 2M${x + 9} ${y - 2}l-6 2`, "none", FACE, 2.2)}<ellipse cx="${x}" cy="${y + 7}" rx="5" ry="4" fill="${FACE}"/>${tears}`;
  return dotSvg(x, y, 15, SKIN) + pathSvg(`M${x - 12} ${y - 8}q12 -14 24 -1`, "none", HAIR, 3.4) + { asleep, awake, crying }[mood];
};

// The crib and what is in it: `mood` of the baby lying in it, "up" (standing at the rail), "gone" (out of it) or "covered".
// `short`: half as long, for a narrow header (its head end at the right place all the same).
const cribSvg = (k, mood, loop, short) => {
  const rail = k("#3f7fd0", "#7fa9e6");
  const x0 = short ? 294 : 228;
  const moved = (svg) => (short ? `<g transform="translate(66 0)">${svg}</g>` : svg);
  const posts = rectSvg(x0, 20, 7, 60, rail, 3) + rectSvg(392, 20, 7, 60, rail, 3);
  const bars = seq(short ? 6 : 10).map((i) => (i === 1 || i === 2 ? "" : rectSvg(x0 + 12 + i * 15.4, 36, 3, 44, rail, 1.5))).join("") + rectSvg(x0, 72, 399 - x0, 6, rail, 3);
  const bedding = rectSvg(x0 + 6, 58, 388 - x0, 12, k("#ffffff", "#c3ccd8"), 4) + rectSvg(x0 + 22, 50, 42, 12, "#ffffff", 5, 'stroke="#d5dbe5" stroke-width=".8"');
  const dots = (short ? [[364, 47], [360, 55], [374, 54]] : [[308, 46], [326, 43], [344, 44], [362, 46], [318, 55], [338, 54], [356, 55], [374, 54]]).map(([x, y]) => dotSvg(x, y, 1.7, "#ffffff", 'opacity=".75"')).join("");
  const cover = { covered: ["M246 60q-2 -30 24 -30q14 0 22 10q14 -2 64 -2q28 0 30 22Z", "M312 60q-2 -30 24 -30q14 0 22 10q26 0 30 20Z"], lying: ["M290 60q2 -22 30 -22h36q28 0 30 22Z", "M352 60q2 -20 16 -20q18 0 20 20Z"] }[mood === "covered" ? "covered" : "lying"][short ? 1 : 0];
  const empty = mood === "gone" || mood === "up";
  const blanket = empty
    ? pathSvg(short ? "M350 60q4 -12 14 -10q8 -6 14 0q8 0 10 10Z" : "M318 60q4 -14 22 -12q10 -8 20 0q18 -2 22 12Z", "#f2a7b8")
    : pathSvg(cover, "#f2a7b8") + (short ? "" : pathSvg("M294 52q40 -10 88 0", "none", "#ffffff", 1.6, 'opacity=".6"')) + dots;
  const bear = dotSvg(384, 50, 7, "#c98d5a") + dotSvg(379, 44, 2.8, "#c98d5a") + dotSvg(389, 44, 2.8, "#c98d5a") +
    dotSvg(384, 52, 2.8, "#f0d9b8") + dotSvg(381.6, 49, 0.9, "#2b2118") + dotSvg(386.4, 49, 0.9, "#2b2118");
  if (mood === "up") {
    const body = moved(pathSvg("M262 72V50q0 -12 14 -12t14 12V72Z", "#6fc0a8") + headSvg(276, 24, "awake") + dotSvg(261, 45, 4.4, SKIN) + dotSvg(291, 45, 4.4, SKIN));
    return posts + bedding + blanket + bear + bars + body + pathSvg(`M${x0 + 12} 38H392`, "none", "#e53935", 2.6, 'stroke-dasharray="6 5"');
  }
  const head = moved(mood === "gone" ? dotSvg(268, 46, 14, "none", 'stroke="#e53935" stroke-width="2.6" stroke-dasharray="5 4"') : mood === "covered" ? pathSvg("M256 32q12 -9 24 -1", "none", HAIR, 3.4) : headSvg(268, 48, mood, loop));
  return posts + bedding + (mood === "covered" ? head + blanket : blanket + head) + bear + bars;
};

// The header: the crib and the baby, large, in a quiet nursery. `light`: the night light is on; `side`: something stands at the
// right of the header (the privacy button), the lamp goes to the left of the crib.
export const nurseryScene = (k, { status, light, side, short, loop }) => {
  const dx = short ? 66 : 0;
  const off = status === "offline";
  const hidden = status === "privacy";
  const color = BM_SCENE_COLORS[status];
  const loud = status === "crying" || status === "noise";
  const mood = { crying: "crying", face: "covered", leave: "gone", fence: "up" }[status] || "asleep";
  const pace = status === "crying" ? loop / 4 : loop;
  const swing = loop && !off ? `<animateTransform attributeName="transform" type="rotate" values="-6 292 -4;6 292 -4;-6 292 -4" dur="${pace}s" repeatCount="indefinite"/>` : "";
  const mobile = `<g class="mobile">${pathSvg("M292 -30V10M274 14H310M274 14v6M310 14v6M292 10v10", "none", k.t2, 2)}${dotSvg(274, 23, 4.5, k.t2)}${dotSvg(310, 23, 4.5, k.t2)}${dotSvg(292, 23, 4.5, k.t2)}${swing}</g>`;
  const lampDrawing = rectSvg(408, 54, 26, 26, "#ffd98a", 1) + pathSvg("M408 67h26", "none", "#d9a94a", 1) + pathSvg("M421 54v-10", "none", "#8b98a8", 2) +
    pathSvg("M412 44l4 -11h10l4 11Z", light ? "#ffd76a" : "#ffb5c5");
  const lamp = `<g${side ? ' transform="translate(-216 0)"' : ""}>${light && !off ? glowSvg(421, 40, 46, "#ffcf5a", 0.75) : ""}${light && !off ? lampDrawing : muted(k, lampDrawing, k(0.35, 0.45))}</g>`;
  const room = decorSvg(k, "kids", -10, k(0.62, 0.68), [320, 42, 104, 44]);
  if (off || hidden) {
    // Nothing can be seen: the crib in grey (offline), or barely there (privacy).
    const badge = `<g transform="translate(${dx / 2} 0)">${dotSvg(314, 40, 17, off ? "#5f5e5a" : k("#5b9a2b", "#639922")) + (off ? pathSvg("M304 36q10 -8 20 0M308 41q6 -5 12 0M314 46.500v.1M304 30l20 20", "none", "#fff", 2.6) : pathSvg("M303 40q11 -12 22 0q-11 12 -22 0ZM304 30l20 20", "none", "#fff", 2.4) + dotSvg(314, 40, 3.2, "#fff"))}</g>`;
    return room + mobile + lamp + muted(k, cribSvg(k, "asleep", 0, short), off ? 0.86 : k(0.55, 0.6)) + badge;
  }
  const light_ = status === "calm" ? glowSvg(320, 40, 120, k("#ffffff", "#7f8fe0"), k(0.8, 0.3), 70) : glowSvg(300 + dx, 46, 130, color, 0.38, 75);
  const waves = loud
    ? `<g class="waves">${[0, 1, 2].slice(0, status === "crying" ? 3 : 2).map((i) => `<path d="M${250 + dx - i * 12} ${34 - i * 4}q${-9 - i * 2} ${13 + i * 4} 0 ${26 + i * 8}" fill="none" stroke="${color}" stroke-width="3.4" stroke-linecap="round">${loop ? `<animate attributeName="opacity" values="1;.2;1" dur="${pace / 2}s" begin="${(i * pace) / 6}s" repeatCount="indefinite"/>` : ""}</path>`).join("")}</g>`
    : "";
  const z = (x, y, size, begin) => `<g>${labelSvg(x, y, "z", size, k("#3f7fd0", "#7fa9e6"))}${loop ? `<animate attributeName="opacity" values="0;1;0" dur="3s" begin="${begin}s" repeatCount="indefinite"/>` : ""}</g>`;
  const sleep = status === "calm" ? z(318 + dx / 1.5, 27, 15, 0) + z(332 + dx / 1.5, 16, 19, 1) : "";
  const warn = ["face", "leave", "fence"].includes(status) ? dotSvg(388, 13, 11, "#e53935", 'stroke="#fff" stroke-width="2"') +
    rectSvg(386.6, 6.5, 2.8, 8, "#fff", 1.4) + dotSvg(388, 18, 1.7, "#fff") : "";
  return room + mobile + lamp + light_ + cribSvg(k, mood, loop, short) + sleep + waves + warn;
};
