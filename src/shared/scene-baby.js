// ---------------------------------------------------------------------------
// The baby of the header's pictures: its face, and its bed seen from above
// ---------------------------------------------------------------------------
import { dotSvg, pathSvg, rectSvg, seq } from "./scene-kit.js";

const SKIN = "#f9cba8";
const FLUSHED = "#f6b79b";
const HAIR = "#8a5a34";
const FACE = "#5a3522";
export const BABY_ALERT = "#e53935";

export const blinkSvg = (svg, dur, begin = 0, values = "1;.2;1") => (dur ? `<g>${svg}<animate attributeName="opacity" values="${values}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></g>` : svg);

const tuftSvg = pathSvg("M-2 -13.6q4 -5 6 -1q-3 -1 -4 1.4", "none", HAIR, 1.8);

// The face at (x, y), `r` its radius: asleep, awake or crying; `hat`: the colour of a bonnet, over the hair.
export const faceSvg = (x, y, r, mood, loop, hat) => {
  const ears = [-13.4, 13.4].map((dx) => dotSvg(dx, 1, 3, "#eeb48f")).join("");
  const top = hat
    ? pathSvg("M-14.600 -2A14.800 14.800 0 0 1 14.600 -2Q0 -9 -14.600 -2Z", hat) + pathSvg("M-14.800 -1.200Q0 -8.600 14.800 -1.200", "none", "#ffffff", 2.6)
    : tuftSvg + pathSvg("M-10 -9.600Q0 -16.500 10 -9.600Q0 -12.400 -10 -9.600Z", HAIR, null, 0, 'opacity=".55"');
  const cheeks = [-8.4, 8.4].map((dx) => `<ellipse cx="${dx}" cy="4.6" rx="3" ry="2" fill="#f0836f" opacity=".45"/>`).join("");
  const tears = blinkSvg(pathSvg("M-10.500 3q-2 3.400 0 4.600q2 -1.200 0 -4.600M10.500 3q-2 3.400 0 4.600q2 -1.200 0 -4.600", "#4aa8ee"), loop);
  const look = {
    asleep: () => pathSvg("M-8.400 -.4q2.400 2.400 4.800 0M3.600 -.4q2.400 2.400 4.800 0", "none", FACE, 1.5) + pathSvg("M-2.200 5.600q2.200 1.800 4.400 0", "none", "#b0604a", 1.5),
    awake: () => [-5.8, 5.8].map((dx) => dotSvg(dx, -0.4, 1.7, FACE) + dotSvg(dx + 0.6, -1, 0.5, "#ffffff")).join("") + pathSvg("M-3.400 5q3.400 3.400 6.800 0", "none", "#b0604a", 1.5),
    crying: () => pathSvg("M-8.600 -2.600l4.400 2l-4.400 2M8.600 -2.600l-4.400 2l4.400 2", "none", FACE, 1.6) + pathSvg("M-4.600 5.200Q0 2.400 4.600 5.200Q4.400 11 0 11T-4.600 5.200Z", "#8c2f2b") + pathSvg("M-2.800 9.400Q0 7.200 2.800 9.400Q0 11.600 -2.800 9.400Z", "#f08a84") + tears,
  }[mood]();
  return `<g class="face ${mood}" transform="translate(${x} ${y}) scale(${r / 14})">${ears}${dotSvg(0, 0, 14, mood === "crying" ? FLUSHED : SKIN)}${top}${cheeks}${look}</g>`;
};

// Where the baby should be.
export const goneSvg = (x, y, r) => dotSvg(x, y, r, "none", `class="gone" stroke="${BABY_ALERT}" stroke-width="2.4" stroke-dasharray="5 4"`);

// The hair of a baby whose face is covered.
export const hairSvg = (x, y, r) => `<g transform="translate(${x} ${y}) scale(${r / 14})">${dotSvg(0, 0, 14, SKIN)}${tuftSvg}${pathSvg("M-10 -9.600Q0 -16.500 10 -9.600Q0 -12.400 -10 -9.600Z", HAIR, null, 0, 'opacity=".55"')}</g>`;

export const blanketColor = (mood, quiet) => (mood === "crying" ? "#f4a6b5" : quiet);

// The baby lying on its back at (x, y), the bed seen from above: its arms up, a blanket from the chest down.
export const lyingSvg = (x, y, r, mood, loop) => {
  const pillow = `<ellipse cx="${x}" cy="${y + 1}" rx="${r * 1.75}" ry="${r}" fill="#e3edf8"/>`;
  const color = blanketColor(mood, "#ffd27a");
  const blanket = (top) => pathSvg(`M${x - 18} ${top}q18 -7 36 0l6 50h-48Z`, color) + pathSvg(`M${x - 18} ${top}q18 -7 36 0`, "none", "#ffffff", 3);
  if (mood === "gone") return pillow + goneSvg(x, y, r * 0.9) + pathSvg(`M${x - 22} ${y + 36}q10 -9 22 -5q14 -6 24 4l4 24h-54Z`, color);
  if (mood === "covered") return pillow + hairSvg(x, y, r) + blanket(y - 5);
  const up = mood === "crying" ? -16 : -11;
  const arms = [-1, 1].map((s) => pathSvg(`M${x + s * 9} ${y + 16}q${s * 10} -3 ${s * 11} ${up}`, "none", SKIN, 6) + pathSvg(`M${x + s * 8} ${y + 17}l${s * 6} -1.500`, "none", "#6fa8dc", 7.5)).join("");
  const body = pathSvg(`M${x - 10} ${y + 11}h20q5 14 5 34h-30q0 -20 5 -34Z`, "#6fa8dc");
  return pillow + arms + body + blanket(y + 26) + faceSvg(x, y, r, mood, loop);
};

export const teddySvg = (x, y) => {
  const fur = "#c99566";
  return `<g transform="translate(${x} ${y})">${[-7, 7].map((dx) => dotSvg(dx, -9, 4, "#b98555")).join("")}${dotSvg(0, 17, 10, fur)}${dotSvg(0, -2, 10.5, fur)}<ellipse cy="1.6" rx="5" ry="4" fill="#f0d9be"/>${[-4, 4].map((dx) => dotSvg(dx, -4, 1.3, "#3b2a1c")).join("")}${dotSvg(0, 0, 1.5, "#3b2a1c")}</g>`;
};

// A sheet with its small dots, over the bed's mattress.
export const sheetSvg = (k, x, y, w, h) => {
  const dots = seq(Math.floor((w - 6) / 11))
    .flatMap((i) => seq(Math.floor(h / 20) + 1).map((j) => [x + 8 + i * 11, y + 7 + j * 20 + (i % 2) * 10, i % 2]))
    .filter(([, cy]) => cy < y + h - 2)
    .map(([cx, cy, odd]) => dotSvg(cx, cy, 1.4, odd ? "#f2c4cf" : "#b9cbe2"))
    .join("");
  return rectSvg(x, y, w, h, k("#ffffff", "#cfd9e6"), 9) + dots;
};
