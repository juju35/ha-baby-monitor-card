// Renders the baby monitor cards in the mock nursery and saves the README screenshots.
// Usage: npm install && npm run build && node scripts/screenshots/baby.mjs
// Captures (each with its -dark twin): bm-calm, bm-crying, bm-noise, bm-offline, bm-tonight, bm-recordings, bm-ptz, bm-lens, bm-lens-folded, bm-zoom, bm-permission, bm-narrow, bm-mini-calm,
// bm-mini-zoom, bm-mini-crying, bm-mini-player, bm-mini-crib, bm-mini-bassinet, bm-mini-portrait,
// bm-mini-crib-crying, bm-mini-bassinet-crying, bm-mini-portrait-crying.
import { pair, shoot } from "./harness.mjs";
import { pageScript, setup } from "./mock.mjs";

// Stills: animations: false stops the z's, the lights and the waves, so a capture only changes when the card does.
const still = (file, s) => pair(file, { ...s, config: { animations: false, ...s.config } });
for (const scene of ["calm", "crying", "noise", "offline"]) {
  await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: still(scene, { scene }), setup, ws: pageScript(scene) });
}
await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: still("tonight", { scene: "calm", open: ".fh" }), setup, ws: pageScript("calm") });
// The recordings unfolded (juju35/ha-camera#151)
await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: still("recordings", { scene: "calm", open: ".recs .fh", config: { recordings: "/media/nursery" } }), setup, ws: pageScript("calm") });
await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: still("ptz", { scene: "calm", open: '[data-v="ptz"]' }), setup, ws: pageScript("calm") });
// A dual lens camera: the telephoto lens over the wide one, then folded
await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: [...still("lens", { scene: "calm", lens: true }), ...still("lens-folded", { scene: "calm", lens: true, open: ".lfold" })], setup, ws: pageScript("calm") });
// The live view waiting for a press (live_permission)
await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: still("permission", { scene: "calm", config: { live_permission: "input_boolean.live_allowed" } }), setup, ws: pageScript("calm") });
// Zoomed in on a point of the picture (a double tap there)
await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: still("zoom", { scene: "calm", doubleTap: [0.45, 0.6] }), setup, ws: pageScript("calm") });
await shoot({ prefix: "bm", tag: "baby-monitor-card", shots: still("narrow", { scene: "calm", width: 300 }), setup, ws: pageScript("calm") });
await shoot({ prefix: "bm-mini", tag: "baby-monitor-mini-card", shots: [...still("calm", { scene: "calm" }), ...still("zoom", { scene: "calm", open: ".zoom" })], setup, ws: pageScript("calm") });
await shoot({ prefix: "bm-mini", tag: "baby-monitor-mini-card", shots: still("crying", { scene: "crying" }), setup, ws: pageScript("crying") });
// The other pictures of the header
const styled = (scene, shots) => shoot({ prefix: "bm-mini", tag: "baby-monitor-mini-card", shots, setup, ws: pageScript(scene) });
const styles = (scene) => Object.fromEntries(["crib", "bassinet", "portrait"].map((style) => [style, { scene, config: { illustration_style: style } }]));
const [asleep, inTears] = [styles("calm"), styles("crying")];
await styled("calm", [...still("crib", asleep.crib), ...still("bassinet", asleep.bassinet), ...still("portrait", asleep.portrait)]);
await styled("crying", [...still("crib-crying", inTears.crib), ...still("bassinet-crying", inTears.bassinet), ...still("portrait-crying", inTears.portrait)]);
// The mini card's live player, open: a stand-in for Home Assistant's player shows the camera's picture, says its first
// frame is in, and holds the clock at 0:00 (so the capture never changes with the time it takes).
const PLAYER = `customElements.get("ha-camera-stream") || customElements.define("ha-camera-stream", class extends HTMLElement {
  get stateObj() { return this._s; }
  set stateObj(s) {
    this._s = s;
    this.style.background = 'url("' + s.attributes.entity_picture + '") center / cover';
    setTimeout(() => {
      this.dispatchEvent(new Event("load", { bubbles: true, composed: true }));
      clearInterval(this.getRootNode().host?._pop?.tick);
    });
  }
});`;
await shoot({ prefix: "bm-mini", tag: "baby-monitor-mini-card", shots: still("player", { scene: "calm", open: '[data-k="live"]' }), setup, ws: `${pageScript("calm")}\n${PLAYER}` });
