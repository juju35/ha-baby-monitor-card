// ---------------------------------------------------------------------------
// The furniture of the room, kept quiet behind the subject
// ---------------------------------------------------------------------------
import { fadedIn, muted } from "./scene-kit.js";

// Its drawing: `{day|night}` where the two differ. In full colour here, muted towards the wall by decorSvg(). The same
// rooms are drawn by the other ha-* cards.
export const DECOR_PARTS = {
  nursery: `<g transform="translate(-844 0)">
    <g fill="{#e5bfc8|#6c4c57}" opacity="0.9">
    <circle cx="1240" cy="20" r="3"/></g>
    <path d="M1126 0 V10" stroke="{#8b95a5|#7a849a}" stroke-width="1"/>
    <g>
    <path d="M1106 12 H1146 M1106 12 V24 M1126 12 V28 M1146 12 V22" stroke="{#8b95a5|#7a849a}" stroke-width="1" fill="none"/>
    <circle cx="1106" cy="27" r="3.5" fill="{#9a5a00|#f0a43a}"/>
    <path d="M1126 28 l3 5 h-6z" fill="{#08707f|#3cc3d9}"/>
    <path d="M1146 22 q4 2 0 7 q-4 -3 0 -7z" fill="{#e5bfc8|#6c4c57}"/></g>
    <rect x="1068" y="44" width="5" height="34" rx="2" fill="{#d8dadc|#cccfd3}"/>
    <rect x="1180" y="44" width="5" height="34" rx="2" fill="{#d8dadc|#cccfd3}"/>
    <rect x="1072" y="62" width="108" height="8" rx="2" fill="{#e5bfc8|#6c4c57}"/>
    <path d="M1072 50 H1180" stroke="{#e6e8eb|#d9dce1}" stroke-width="3"/>
    <path d="M1072 74 H1180" stroke="{#e6e8eb|#d9dce1}" stroke-width="3"/>
    <path d="M1076 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1084 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1092 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1100 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1108 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1116 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1124 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1132 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1140 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1148 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1156 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1164 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <path d="M1172 52 V74" stroke="{#e6e8eb|#d9dce1}" stroke-width="2.4"/>
    <ellipse cx="1150" cy="61" rx="18" ry="5" fill="{#d8dadc|#cccfd3}" opacity="0.85"/>
    <circle cx="1096" cy="58" r="5" fill="{#d8dadc|#cccfd3}"/>
    <rect x="1208" y="54" width="44" height="22" rx="2" fill="{#d8dadc|#cccfd3}" stroke="{#8b95a5|#7a849a}" stroke-width="0.8"/>
    <path d="M1208 65 H1252" stroke="{#8b95a5|#7a849a}" stroke-width="0.6"/>
    <path d="M1222 54 Q1222 38 1230 38 Q1238 38 1238 54Z" fill="{#c9d0db|#59627a}"/>
    <g fill="{#a48764|#5e4c3b}">
    <circle cx="1278" cy="70" r="7"/>
    <circle cx="1278" cy="58" r="5.5"/>
    <circle cx="1273.5" cy="53.5" r="2.2"/>
    <circle cx="1282.5" cy="53.5" r="2.2"/></g>
    <circle cx="1278" cy="70" r="3.5" fill="{#e5bfc8|#6c4c57}"/></g>`,
};

// The furniture of a room, muted, fading in after the text.
export const decorSvg = (k, name) => {
  const parts = DECOR_PARTS[name].replace(/\{([^{}|]*)\|([^{}|]*)\}/g, k("$1", "$2"));
  return fadedIn(muted(k, parts, k(0.34, 0.38)));
};
