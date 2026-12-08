// Renders the baby monitor cards in the mock nursery and saves the README screenshots.
// Usage: npm install && npm run build && node scripts/screenshots/baby.mjs
// Captures (each with its -dark twin): bm-calm, bm-crying, bm-noise, bm-offline, bm-tonight, bm-ptz, bm-narrow, bm-mini-calm,
// bm-mini-zoom, bm-mini-crying.
import { pair, shoot } from "./harness.mjs";
import { pageScript, setup } from "./mock.mjs";

// Stills: animations: false stops the mobile, the stars and the waves, so a capture only changes when the card does.
const still = (file, s) => pair(file, { ...s, config: { animations: false, ...s.config } });
for (const scene of ["calm", "crying", "noise", "offline"]) {
  await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: still(scene, { scene }), setup, ws: pageScript(scene) });
}
await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: still("tonight", { scene: "calm", open: ".fh" }), setup, ws: pageScript("calm") });
await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: still("ptz", { scene: "calm", open: '[data-v="ptz"]' }), setup, ws: pageScript("calm") });
await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: still("narrow", { scene: "calm", width: 300 }), setup, ws: pageScript("calm") });
await shoot({ prefix: "bm-mini", tag: "baby-monitor-mini-card", shots: [...still("calm", { scene: "calm" }), ...still("zoom", { scene: "calm", open: ".zoom" })], setup, ws: pageScript("calm") });
await shoot({ prefix: "bm-mini", tag: "baby-monitor-mini-card", shots: still("crying", { scene: "crying" }), setup, ws: pageScript("crying") });
