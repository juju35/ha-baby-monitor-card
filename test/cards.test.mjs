import assert from "node:assert/strict";
import { test } from "node:test";
import { makeHass, NOW, st } from "./hass.mjs";
import { fakeNode, load } from "./load.mjs";

const bm = load({ now: NOW });
const { cards } = bm;
const json = (v) => JSON.parse(JSON.stringify(v));
const settle = async () => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0));
};

// A card whose shadow root answers every selector with nodes recording their listeners; its history fetched before
// the test reads it.
const make = async (tag, config, hass = makeHass()) => {
  const card = new cards[tag]();
  card.attachShadow();
  const nodes = {};
  card.shadowRoot.querySelector = (s) => (nodes[s] ||= fakeNode());
  card.setConfig({ type: `custom:${tag}`, ...config });
  card.hass = hass;
  await settle();
  return card;
};
const C840 = { device: "c840" };

test("both cards are registered, with their editors and a picker entry", () => {
  for (const tag of ["baby-monitor-card", "baby-monitor-mini-card"]) {
    assert.ok(bm.customElements.get(tag), tag);
    assert.ok(bm.customElements.get(`${tag}-editor`), `${tag}-editor`);
  }
  assert.deepEqual(json(bm.window.customCards.map((c) => c.type)), ["baby-monitor-card", "baby-monitor-mini-card"]);
  assert.deepEqual(json(cards["baby-monitor-card"].getStubConfig(makeHass())), C840);
});

test("a config without device, area nor entities is refused", () => {
  const card = new cards["baby-monitor-card"]();
  assert.throws(() => card.setConfig({ type: "custom:baby-monitor-card" }), /`device`, `area` or `entities`/);
});

test("roles: the Tapo C840's entities found on its device, Baby Buddy anywhere", () => {
  const roles = bm.bmRoles(makeHass(), C840);
  assert.deepEqual(json(roles), {
    camera: "camera.nursery",
    cry: "binary_sensor.nursery_baby_cry",
    motion: "binary_sensor.nursery_motion",
    temperature: "sensor.nursery_temperature",
    humidity: "sensor.nursery_humidity",
    night_light: "light.nursery_night_light",
    mute: "switch.nursery_microphone_mute",
    privacy: "switch.nursery_privacy_mode",
    track: "switch.nursery_smart_track_baby",
    det_cry: "select.nursery_baby_cry_detection",
    det_face: "switch.nursery_face_cover_detection",
    det_sleep: "select.nursery_baby_sleep_detection",
    det_leave: "select.nursery_baby_leave_detection",
    det_fence: "select.nursery_safe_fence_detection",
    last_feed: "sensor.baby_last_feeding",
    last_diaper: "sensor.baby_last_diaper_change",
  });
});

test("roles: barking is not the nursery's sound, a person sensor not its motion, privacy zones not privacy mode", () => {
  const roles = bm.bmRoles(makeHass(), C840);
  assert.equal(roles.sound, undefined);
  assert.equal(roles.motion, "binary_sensor.nursery_motion");
  assert.equal(roles.privacy, "switch.nursery_privacy_mode");
});

test("live: the player survives the redraws of the card", async () => {
  const hass = makeHass();
  const card = await make("baby-monitor-card", C840, hass);
  const slot = { children: [], appendChild(el) { this.children.push(el); } };
  card.shadowRoot.querySelector = (s) => (s === ".pop .slot" ? slot : fakeNode());
  card._act("live");
  const first = slot.children[0];
  assert.ok(first);
  card.hass = { ...hass, states: { ...hass.states, "light.nursery_night_light": st("light.nursery_night_light", "off") } };
  assert.equal(slot.children.length, 2);
  assert.equal(slot.children[1], first, "the same element, moved");
  card.shadowRoot.querySelector = () => null; // the popup is gone
  card._act("close");
  assert.equal(card._stream, null);
});

test("roles: `entities` sets or replaces a role; an area finds the device's entities too", () => {
  const hass = makeHass();
  const roles = bm.bmRoles(hass, { device: "c840", entities: { temperature: "light.living_room", night_light: "" } });
  assert.equal(roles.temperature, "light.living_room");
  assert.equal(roles.night_light, undefined, "an empty role is left out");
  assert.equal(bm.bmRoles(hass, { area: "nursery" }).cry, "binary_sensor.nursery_baby_cry");
});

test("status: offline, face covered, out of the crib, crying, privacy, noise, calm", () => {
  const roles = { camera: "camera.c", cry: "binary_sensor.cry", face_cover: "binary_sensor.face", leave: "binary_sensor.leave", privacy: "switch.p", sound: "sensor.db" };
  const at = (states) => {
    const base = { "camera.c": "idle", "binary_sensor.cry": "off", "binary_sensor.face": "off", "binary_sensor.leave": "off", "switch.p": "off", "sensor.db": "30" };
    const all = { ...base, ...states };
    return bm.bmStatus({ states: Object.fromEntries(Object.entries(all).map(([id, s]) => [id, st(id, s)])) }, roles, { noise_threshold: 50 });
  };
  assert.equal(at({ "camera.c": "unavailable" }), "offline");
  assert.equal(at({ "binary_sensor.face": "on", "binary_sensor.cry": "on" }), "face");
  assert.equal(at({ "binary_sensor.leave": "on" }), "leave");
  assert.equal(at({ "binary_sensor.cry": "on" }), "crying");
  assert.equal(at({ "switch.p": "on" }), "privacy");
  assert.equal(at({ "sensor.db": "62" }), "noise");
  assert.equal(at({}), "calm");
});

test("sound ribbon: 12 buckets of 5 min, crying over noise over calm", () => {
  const s = (ms) => ms / 1000;
  const hist = {
    cry: [{ s: "off", lu: s(NOW - 2 * 3600000) }, { s: "on", lu: s(NOW - 48 * 60000) }, { s: "off", lu: s(NOW - 46 * 60000) }],
    db: [{ s: "30", lu: s(NOW - 2 * 3600000) }, { s: "70", lu: s(NOW - 9 * 60000) }, { s: "30", lu: s(NOW - 8 * 60000) }],
  };
  assert.deepEqual(json(bm.bmRibbon(hist, { cry: "cry", sound: "sensor.db" }, NOW, {})), [1, 1, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  const withSound = { ...hist, "sensor.db": hist.db };
  assert.deepEqual(json(bm.bmRibbon(withSound, { cry: "cry", sound: "sensor.db" }, NOW, {})), [1, 1, 3, 1, 1, 1, 1, 1, 1, 1, 2, 1]);
  assert.equal(bm.bmRibbon({}, {}, NOW), null, "no sensor, no ribbon");
});

test("night: from night_start, asleep and awake from a sleep sensor, crying over them, cries counted", () => {
  const s = (ms) => ms / 1000;
  const start = bm.bmNightStart(NOW, "19:00");
  assert.equal(start, new Date(2026, 11, 7, 19, 0).getTime(), "yesterday's 19:00 at 02:00");
  const hist = {
    sleep: [{ s: "off", lu: s(start - 3600000) }, { s: "on", lu: s(start + 2 * 3600000) }],
    cry: [{ s: "off", lu: s(start - 3600000) }, { s: "on", lu: s(start + 4 * 3600000) }, { s: "off", lu: s(start + 4 * 3600000 + 600000) }],
  };
  const n = bm.bmNight(hist, { sleep: "sleep", cry: "cry" }, start, NOW);
  assert.deepEqual(json(n.segs.map((x) => x[2])), ["awake", "asleep", "cry", "asleep"]);
  assert.equal(n.cries, 1);
  assert.equal(n.asleep, 5 * 3600000 - 600000);
});

test("ideal ranges: from the config, else 18–22 °C (64–72 °F) and 40–60 %", () => {
  assert.deepEqual(json(bm.bmRange(undefined, [18, 22], "°C")), [18, 22]);
  assert.deepEqual(json(bm.bmRange(undefined, [18, 22], "°F")), [64, 72]);
  assert.deepEqual(json(bm.bmRange([19, 21], [18, 22], "°C")), [19, 21]);
  assert.deepEqual(json(bm.bmRange(["x"], [40, 60], "%")), [40, 60]);
});

test("full card: nursery banner, video, climate tiles, sound ribbon, actions, detections, Tonight folded", async () => {
  const hass = makeHass();
  const card = await make("baby-monitor-card", C840, hass);
  assert.equal(hass.ws.length, 1);
  assert.equal(hass.ws[0].type, "history/history_during_period");
  assert.deepEqual(json(hass.ws[0].entity_ids), ["binary_sensor.nursery_baby_cry"]);
  const html = card.shadowRoot.innerHTML;
  assert.match(html, /<ha-card class="lvl-ok st-calm">/);
  assert.match(html, /<span class="bpt">Calm<\/span>/);
  assert.match(html, /<div class="subt">20\.4 °C · 48 %<\/div>/);
  assert.match(html, /<img src="\/api\/camera_proxy\/camera\.nursery\?token=x"/);
  assert.match(html, /Ideal 18–22/);
  assert.match(html, /Ideal 40–60/);
  assert.match(html, /<span class="tv">On · 20 %<\/span>/, "night light at 20 %");
  assert.match(html, /fill="#fac775" opacity="\.18"/, "the night light glows in the scene");
  assert.match(html, /Last cry 48 min\. ago/);
  assert.equal((html.match(/class="r3"/g) || []).length, 1, "one bucket of crying");
  for (const a of ["light", "mute", "track", "privacy", "live"]) assert.match(html, new RegExp(`data-k="${a}"`), a);
  assert.match(html, /class="act on" data-k="track"/, "tracking on");
  assert.match(html, /<span class="dn">Sleep<\/span><span class="dv">High<\/span>/);
  assert.match(html, /<span class="dn">Face cover<\/span><span class="dv">On<\/span>/);
  assert.match(html, /<span class="fs">Cries: 2<\/span>/);
  assert.doesNotMatch(html, /class="ns"/, "Tonight folded");
  card._act("tonight");
  const open = card.shadowRoot.innerHTML;
  assert.match(open, /class="ns"/);
  assert.match(open, /Last feed<\/span><b>2 hr\. ago<\/b>/);
  assert.match(open, /Last diaper<\/span><b>1 hr\. ago<\/b>/);
});

test("crying: red pill, how long, waves in the scene", async () => {
  const hass = makeHass();
  hass.states["binary_sensor.nursery_baby_cry"] = st("binary_sensor.nursery_baby_cry", "on", { device_class: "sound" }, new Date(NOW - 3 * 60000).toISOString());
  const card = await make("baby-monitor-card", C840, hass);
  const html = card.shadowRoot.innerHTML;
  assert.match(html, /<ha-card class="lvl-alert st-crying">/);
  assert.match(html, /<div class="subt">Crying for 3 min<\/div>/);
  assert.match(html, /class="waves" stroke="#f09595"/);
});

test("actions: light, mute, tracking and privacy toggle; live opens the popup, close shuts it", async () => {
  const hass = makeHass();
  const card = await make("baby-monitor-card", C840, hass);
  card._act("light");
  card._act("mute");
  card._act("track");
  card._act("privacy");
  await settle();
  assert.deepEqual(json(hass.services), [
    ["light", "toggle", { entity_id: "light.nursery_night_light" }],
    ["switch", "toggle", { entity_id: "switch.nursery_microphone_mute" }],
    ["switch", "toggle", { entity_id: "switch.nursery_smart_track_baby" }],
    ["switch", "toggle", { entity_id: "switch.nursery_privacy_mode" }],
  ]);
  card._act("live");
  assert.match(card.shadowRoot.innerHTML, /class="pop" role="dialog"/);
  card._act("close");
  assert.doesNotMatch(card.shadowRoot.innerHTML, /class="pop"/);
});

test("a lullaby media player plays and pauses", async () => {
  const hass = makeHass();
  hass.states["media_player.nursery_speaker"] = st("media_player.nursery_speaker", "paused");
  const card = await make("baby-monitor-card", { device: "c840", entities: { lullaby: "media_player.nursery_speaker" } }, hass);
  assert.match(card.shadowRoot.innerHTML, /data-k="lullaby"/);
  card._act("lullaby");
  await settle();
  assert.deepEqual(json(hass.services.at(-1)), ["media_player", "media_play_pause", { entity_id: "media_player.nursery_speaker" }]);
});

test("offline: grey scene, since when, no video", async () => {
  const hass = makeHass();
  hass.states["camera.nursery"] = st("camera.nursery", "unavailable", {}, new Date(NOW - 10 * 60000).toISOString());
  const card = await make("baby-monitor-card", C840, hass);
  const html = card.shadowRoot.innerHTML;
  assert.match(html, /<ha-card class="lvl-off st-offline">/);
  assert.match(html, /Offline since 01:50/);
  assert.doesNotMatch(html, /class="vid"/);
});

test("mini card: the banner alone, the sound ribbon as its floor, a zoom to the full card", async () => {
  const card = await make("baby-monitor-mini-card", C840);
  const html = card.shadowRoot.innerHTML;
  assert.match(html, /<ha-card class="lvl-ok st-calm bn">/);
  assert.match(html, /class="ground rib"/);
  assert.equal((html.match(/background:#e24b4a/g) || []).length, 1);
  assert.doesNotMatch(html, /class="tiles"/);
  card._zoomed = true;
  card._sig = null;
  card._render();
  assert.match(card.shadowRoot.innerHTML, /class="tiles"/);
});

test("the tiles and detection chips open their entity's details", async () => {
  const card = await make("baby-monitor-card", C840);
  const events = [];
  card.dispatchEvent = (e) => events.push(e.detail?.entityId);
  const els = [{ dataset: { id: "select.nursery_baby_sleep_detection" }, addEventListener(_t, fn) { this.fn = fn; } }];
  card.shadowRoot.querySelectorAll = (s) => (s.includes(".det[data-id]") ? els : []);
  card._bindAfter(card.shadowRoot);
  els[0].fn();
  assert.deepEqual(events, ["select.nursery_baby_sleep_detection"]);
});

test("translations: every language has every English key", () => {
  const en = Object.keys(bm.BM_I18N.en);
  for (const [lang, table] of Object.entries(bm.BM_I18N)) assert.deepEqual(en.filter((k) => !(k in table)), [], lang);
  assert.equal(Object.keys(bm.BM_I18N).length, 22);
});

test("the editor writes only what differs from the defaults", () => {
  const ed = new (bm.customElements.get("baby-monitor-card-editor"))();
  ed.setConfig({ type: "custom:baby-monitor-card", device: "c840" });
  ed.hass = makeHass();
  const form = ed.children[0];
  const names = form.schema.flatMap((s) => (s.schema ? s.schema.map((x) => x.name) : [s.name]));
  for (const n of ["device", "show_video", "show_tonight", "night_start", "noise_threshold", "entities", "ideal_temperature", "language"]) assert.ok(names.includes(n), n);
  let out;
  ed.dispatchEvent = (e) => (out = e.detail.config);
  form.listeners["value-changed"]({ detail: { value: { type: "custom:baby-monitor-card", device: "c840", night_start: "19:00", noise_threshold: 50, show_video: false } } });
  assert.deepEqual(json(out), { type: "custom:baby-monitor-card", device: "c840", show_video: false });
});
