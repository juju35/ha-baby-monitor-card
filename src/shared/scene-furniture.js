// ---------------------------------------------------------------------------
// The furniture of the room, kept quiet behind the subject
// ---------------------------------------------------------------------------
import { fadedIn, muted, nextId } from "./scene-kit.js";

// The furniture of each place, 230 × 80 (x 200 to 430): `{day|night}` where the two differ. Drawn in full colour here,
// muted towards the wall by decorSvg().
export const DECOR_PARTS = {
  kids: `<path d="M218 6Q262 18 330 6" stroke="{#c9a27a|#7a6a58}" stroke-width="1" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M226 10h9l-4.5 8Z" fill="#ff7a90"/>
    <path d="M241 12h9l-4.5 8Z" fill="#ffc531"/>
    <path d="M256 13h9l-4.5 8Z" fill="#3fb8e8"/>
    <path d="M271 13h9l-4.5 8Z" fill="#6bb04f"/>
    <path d="M286 12h9l-4.5 8Z" fill="#ff7a90"/>
    <path d="M301 11h9l-4.5 8Z" fill="#ffc531"/>
    <path d="M316 9h9l-4.5 8Z" fill="#3fb8e8"/>
    <rect x="224" y="30" width="4" height="50" fill="{#e8705a|#8f4538}" rx="1"/>
    <rect x="286" y="30" width="4" height="50" fill="{#e8705a|#8f4538}" rx="1"/>
    <rect x="226" y="42" width="62" height="6" fill="{#e8705a|#8f4538}" rx="1"/>
    <rect x="228" y="37" width="58" height="6" fill="#ffd98a" rx="2"/>
    <rect x="230" y="34" width="14" height="6" fill="#fff" rx="2.5"/>
    <rect x="226" y="68" width="62" height="6" fill="{#e8705a|#8f4538}" rx="1"/>
    <rect x="228" y="63" width="58" height="6" fill="#9fdcf5" rx="2"/>
    <rect x="230" y="60" width="14" height="6" fill="#fff" rx="2.5"/>
    <path d="M280 32V80M272 32V80M272 42h8M272 52h8M272 62h8M272 72h8" stroke="{#b9503d|#6b3027}" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="298" y="68" width="12" height="12" fill="#3fb8e8" rx="1.5"/>
    <text x="304" y="77.5" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">A</text><rect x="310" y="68" width="12" height="12" fill="#ffc531" rx="1.5"/>
    <text x="316" y="77.5" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">B</text><circle cx="304" cy="62" r="6" fill="#ff7a5c"/>`,
};

// The furniture of a place, muted, fading in after the text (`fade`), with a clearing behind the subject (`clear`:
// x, y and the two radii).
export const decorSvg = (k, name, dx = 0, m = undefined, clear = [344, 36, 82, 38], fade = true) => {
  const parts = DECOR_PARTS[name].replace(/\{([^{}|]*)\|([^{}|]*)\}/g, k("$1", "$2"));
  let g = `<g transform="translate(${dx} 0)">${muted(k, parts, m ?? undefined)}</g>`;
  if (fade) g = fadedIn(g);
  if (!clear) return g;
  const id = nextId();
  const [x, y, rx, ry] = clear;
  return `${g}<radialGradient id="${id}"><stop offset="0" stop-color="${k.wall}" stop-opacity=".95"/><stop offset=".62" stop-color="${k.wall}" stop-opacity=".8"/><stop offset="1" stop-color="${k.wall}" stop-opacity="0"/></radialGradient><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`;
};
