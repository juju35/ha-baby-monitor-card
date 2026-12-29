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
  card.shadowRoot.querySelector = (s) => (s === "ha-card" && tag.includes("mini") && !card._zoomed ? null : (nodes[s] ||= fakeNode()));
  card.setConfig({ type: `custom:${tag}`, ...config });
  card.hass = hass;
  await settle();
  return card;
};
const C840 = { device: "c840" };
// What the card shows: its shadow root, else (full card) its header, video controls and the rest, rewritten apart.
const html = (card) => (card._skel ? [card._skel.top, card._skel.vctl, card._skel.rest].map((n) => n.innerHTML).join("\n") : card.shadowRoot.innerHTML);
const cls = (card) => card._skel?.card.className;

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
    track: "switch.nursery_auto_track",
    siren: "siren.nursery_alarm",
    ptz_up: "button.nursery_move_up",
    ptz_down: "button.nursery_move_down",
    ptz_left: "button.nursery_move_left",
    ptz_right: "button.nursery_move_right",
    preset: "select.nursery_preset",
    quality: "select.nursery_stream_quality",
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
  const h = html(card);
  assert.equal(cls(card), "lvl-ok st-calm");
  assert.match(h, /<span class="bpt">Calm<\/span>/);
  assert.match(h, /<div class="subt">20\.4 °C · 48 %<\/div>/);
  assert.equal(card._skel.vid.hidden, false);
  assert.equal(card._still.src, "/api/camera_proxy/camera.nursery?token=x", "the still while the player loads");
  assert.match(h, /Ideal 18–22/);
  assert.match(h, /Ideal 40–60/);
  assert.match(h, /<span class="tv">On · 20 %<\/span>/, "night light at 20 %");
  assert.match(h, /fill="#ffd76a"/, "the night light is lit in the header's picture");
  assert.match(h, /Last cry 48 min\. ago/);
  assert.equal((h.match(/class="r3"/g) || []).length, 1, "one bucket of crying");
  for (const a of ["light", "mute", "track", "live"]) assert.match(h, new RegExp(`class="act[^"]*" data-k="${a}"`), a);
  // Privacy in the header, as ha-camera-card's: a round button, the red live dot while the camera films, not a tile
  assert.doesNotMatch(h, /class="act[^"]*" data-k="privacy"/);
  assert.match(h, /<button class="ptg" data-k="privacy" aria-pressed="false" title="Privacy" aria-label="Privacy"><span class="pdot"><\/span><\/button><div class="ground">/);
  assert.match(h, /class="act on" data-k="track"/, "tracking on");
  assert.match(h, /<span class="dn">Sleep<\/span><span class="dv">High<\/span>/);
  assert.match(h, /<span class="dn">Face cover<\/span><span class="dv">On<\/span>/);
  assert.match(h, /<span class="fs">Cries: 2<\/span>/);
  assert.doesNotMatch(h, /class="ns"/, "Tonight folded");
  card._act("tonight");
  const open = html(card);
  assert.match(open, /class="ns"/);
  assert.match(open, /Last feed<\/span><b>2 hr\. ago<\/b>/);
  assert.match(open, /Last diaper<\/span><b>1 hr\. ago<\/b>/);
});

test("crying: red pill, how long, waves in the scene", async () => {
  const hass = makeHass();
  hass.states["binary_sensor.nursery_baby_cry"] = st("binary_sensor.nursery_baby_cry", "on", { device_class: "sound" }, new Date(NOW - 3 * 60000).toISOString());
  const card = await make("baby-monitor-card", C840, hass);
  card._plays = true;
  card._sig = null;
  card._render();
  const h = html(card);
  assert.equal(cls(card), "lvl-alert st-crying");
  assert.match(h, /<div class="subt">Crying for 3 min<\/div>/);
  assert.match(h, /class="waves">[\s\S]*?stroke="#e53935"/);
  // The picture's label, as ha-camera-card's: the crying baby, amber and pulsing, after Live
  assert.match(h, /<span class="lt">Live<\/span><span class="snd" role="img" aria-label="Crying"><ha-icon icon="mdi:baby-face-outline">/);
  // A motion: its icon too, before the sound
  hass.states["binary_sensor.nursery_motion"] = st("binary_sensor.nursery_motion", "on", { device_class: "motion" });
  card.hass = { ...hass };
  card._sig = null;
  card._render();
  assert.match(html(card), /<span class="lt">Live<\/span><span class="mot" role="img" aria-label="Movement"><ha-icon icon="mdi:motion-sensor"><\/ha-icon><\/span><span class="snd"/);
});

test("mini card: details and fullscreen from the picture's corner", async () => {
  const card = await make("baby-monitor-mini-card", C840);
  const events = [];
  card.dispatchEvent = (e) => events.push(e.detail?.entityId);
  card._act("details");
  assert.deepEqual(events, ["camera.nursery"]);
  card._act("full");
  await settle();
  assert.equal(card._zoomed, true);
  assert.equal(card._full, true);
});

test("actions: light, mute, tracking and privacy toggle", async () => {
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
    ["switch", "toggle", { entity_id: "switch.nursery_auto_track" }],
    ["switch", "toggle", { entity_id: "switch.nursery_privacy_mode" }],
  ]);
});

test("Tapo C840 (ha-tapo 1.4.1, no baby tracking switch): tracking is its auto track, not a smart track kind", () => {
  const ids = ["camera.room", "switch.room_auto_track_2", "switch.room_smart_track_people_2", "switch.room_smart_track_pet_2", "switch.room_privacy_zones_2"];
  const hass = { states: {}, entities: {} };
  for (const id of ids) {
    hass.states[id] = st(id, "off");
    hass.entities[id] = { entity_id: id, device_id: "c840" };
  }
  assert.equal(bm.bmRoles(hass, { device: "c840" }).track, "switch.room_auto_track_2");
});

// A click on the video's control `v` (data-v), as the delegated listener of the video gets it.
const clickVideo = (card, v, data = {}) => card._onVideoClick({ composedPath: () => [{ dataset: { v, ...data } }], stopPropagation() {}, detail: 1 });

test("video: sound, HD / SD, details; the pan / tilt pad and its presets", async () => {
  const hass = makeHass();
  const card = await make("baby-monitor-card", C840, hass);
  let h = html(card);
  assert.match(h, /data-v="sound"/);
  assert.match(h, /class="opt on" data-v="quality" data-quality="hd" role="radio" aria-checked="true"[^>]*>HD</);
  assert.match(h, /class="opt" data-v="quality" data-quality="sd"[^>]*>SD</);
  // In the header, under the title before the subtitle (as on ha-camera-card for a single camera), not on the picture
  assert.match(card._skel.top.innerHTML, /<div class="srow"><span class="seg" role="radiogroup"[\s\S]*?<\/span><\/span><div class="subt">/);
  assert.doesNotMatch(card._skel.vctl.innerHTML, /class="seg"/);
  // Fullscreen: on the picture, with Live (bottom left)
  card._full = true;
  card._sig = null;
  card._render();
  // Live once the stream shows only (juju35/ha-camera#127)
  assert.match(card._skel.vctl.innerHTML, /<div class="vtl"><span class="lbl"><span class="lt">Connecting…<\/span><\/span>/);
  card._plays = true;
  card._sig = null;
  card._render();
  assert.match(card._skel.vctl.innerHTML, /<div class="vtl"><span class="lbl"><span class="rec"><\/span><span class="lt">Live<\/span><\/span><span class="seg" role="radiogroup"/);
  card._full = false;
  card._sig = null;
  card._render();
  assert.match(h, /data-v="details"/);
  assert.match(h, /data-v="full"/);
  assert.match(h, /data-v="ptz"/);
  assert.doesNotMatch(h, /class="pad"/, "pad folded");
  card._setQuality(card._items, "hd");
  card._setQuality(card._items, "sd");
  clickVideo(card, "ptz");
  h = html(card);
  for (const d of ["up", "down", "left", "right"]) assert.match(h, new RegExp(`data-dir="${d}" data-entity="button\\.nursery_move_${d}"`), d);
  assert.match(h, /<option value="Crib">Crib<\/option>/);
  assert.equal(card._muted, undefined);
  clickVideo(card, "sound");
  assert.equal(card._muted, false, "sound on");
  await settle();
  assert.deepEqual(json(hass.services), [["select", "select_option", { entity_id: "select.nursery_stream_quality", option: "sd" }]]);
});

test("video: an arrow held repeats the step, a stop button makes it continuous", async (t) => {
  const hass = makeHass();
  const card = await make("baby-monitor-card", C840, hass);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const arrow = { dataset: { v: "move", dir: "left", entity: "button.nursery_move_left" }, classList: { contains: () => false } };
  card._onPtzDown({ composedPath: () => [arrow], button: 0, preventDefault() {} });
  t.mock.timers.tick(500);
  // The sandbox's intervals run by hand: two repeats.
  bm.window.tick();
  bm.window.tick();
  card._stopRepeat();
  await Promise.resolve();
  assert.equal(hass.services.filter(([, s, d]) => s === "press" && d.entity_id === "button.nursery_move_left").length, 3);
  hass.services.length = 0;
  const cont = { dataset: { v: "move", dir: "up", entity: "button.cam_ptz_up", stop: "button.cam_ptz_stop" }, classList: { contains: () => false } };
  card._onPtzDown({ composedPath: () => [cont], button: 0, preventDefault() {} });
  t.mock.timers.tick(2000);
  card._stopRepeat();
  await Promise.resolve();
  assert.deepEqual(json(hass.services.map(([, , d]) => d.entity_id)), ["button.cam_ptz_up", "button.cam_ptz_stop"]);
});

test("video: privacy shows a panel with a button to show the camera; offline shows why", async () => {
  const hass = makeHass();
  hass.states["switch.nursery_privacy_mode"] = st("switch.nursery_privacy_mode", "on");
  const card = await make("baby-monitor-card", C840, hass);
  assert.match(html(card), /Privacy mode is on/);
  assert.match(html(card), /<button class="ptg private" data-k="privacy" aria-pressed="true"[^>]*><ha-icon icon="mdi:eye-lock">/, "the header's lock");
  assert.equal(card._still, null);
  clickVideo(card, "unprivacy");
  await settle();
  assert.deepEqual(json(hass.services.at(-1)), ["switch", "turn_off", { entity_id: "switch.nursery_privacy_mode" }]);
  // Its switch unavailable: greyed out, a tap does nothing, never the live dot
  hass.states["switch.nursery_privacy_mode"] = st("switch.nursery_privacy_mode", "unavailable");
  card.hass = { ...hass };
  card._sig = null;
  card._render();
  assert.match(html(card), /<button class="ptg dis" data-k="privacy" disabled aria-disabled="true"[^>]*><ha-icon icon="mdi:cancel">/);
  assert.doesNotMatch(html(card), /class="pdot"/);
});

test("fullscreen: the browser's own when it can, else the card's (iPhone), lifting the card's containment", async () => {
  const card = await make("baby-monitor-card", C840);
  await card._toggleFull(true);
  assert.equal(card._full, true);
  assert.equal(card._pseudo, true, "no Fullscreen API in the sandbox");
  assert.equal(cls(card), "lvl-ok st-calm pfs");
  assert.equal(card._skel.vid.className, "vid full pseudo");
  assert.match(html(card), /class="pad"/, "the pad is always shown in fullscreen");
  await card._toggleFull(false);
  assert.equal(cls(card), "lvl-ok st-calm");
});

test("a lullaby media player plays and pauses", async () => {
  const hass = makeHass();
  hass.states["media_player.nursery_speaker"] = st("media_player.nursery_speaker", "paused");
  const card = await make("baby-monitor-card", { device: "c840", entities: { lullaby: "media_player.nursery_speaker" } }, hass);
  assert.match(html(card), /data-k="lullaby"/);
  card._act("lullaby");
  await settle();
  assert.deepEqual(json(hass.services.at(-1)), ["media_player", "media_play_pause", { entity_id: "media_player.nursery_speaker" }]);
});

test("offline: grey scene, since when, a panel instead of the video", async () => {
  const hass = makeHass();
  hass.states["camera.nursery"] = st("camera.nursery", "unavailable", {}, new Date(NOW - 10 * 60000).toISOString());
  const card = await make("baby-monitor-card", C840, hass);
  const h = html(card);
  assert.equal(cls(card), "lvl-off st-offline");
  assert.match(h, /Offline since 01:50/);
  assert.match(h, /class="vph"/);
  assert.equal(card._still, null);
});

test("mini card: the banner, the camera's picture with the sound and the night on it, round buttons, a zoom", async () => {
  const card = await make("baby-monitor-mini-card", C840);
  const h = html(card);
  assert.match(h, /<ha-card class="lvl-ok st-calm bn">/);
  assert.match(h, /class="ground rib"/);
  assert.equal((h.match(/background:#e24b4a/g) || []).length, 1);
  assert.match(h, /<div class="mvid"><img src="\/api\/camera_proxy\/camera\.nursery\?token=x"/);
  assert.match(h, /<span>Quiet · Last cry 48 min\. ago<\/span>/);
  assert.match(h, /<span>Cries: 2<\/span>/);
  // As ha-camera-card's picture: privacy in the header, details and fullscreen top right, the label bottom left (a tap
  // opens the live player), the full card's buttons bottom right
  assert.match(h, /<button class="ptg" data-k="privacy" aria-pressed="false"/);
  assert.match(h, /<div class="vtr"><button class="gl vb" data-k="details"[^>]*>[\s\S]*?<button class="gl vb" data-k="full"/);
  assert.match(h, /<div class="vtl"><button class="lbl" data-k="live" title="Live"><ha-icon icon="mdi:play"><\/ha-icon><span class="lt">Live<\/span><\/button><\/div>/);
  assert.match(h, /<div class="vfb"><button class="gl vb fb f-light on" data-k="light"/);
  const keys = [...h.matchAll(/class="gl vb fb f-\w+[^"]*" data-k="(\w+)"/g)].map((x) => x[1]);
  assert.deepEqual(keys, ["light", "mute", "track"]);
  assert.doesNotMatch(h, /class="mfoot"/);
  assert.doesNotMatch(h, /class="tiles"/);
  card._zoomed = true;
  card._sig = null;
  card._render();
  assert.match(html(card), /class="tiles"/);
});

test("mini card: illustration false is the plain header folded and zoomed, the picture and privacy kept", async () => {
  for (const extra of [{}, { illustration: true }]) assert.match(html(await make("baby-monitor-mini-card", { ...C840, ...extra })), /class="banner/);
  const card = await make("baby-monitor-mini-card", { ...C840, illustration: false });
  const h = html(card);
  assert.doesNotMatch(h, /class="banner/, "no banner folded");
  assert.match(h, /<ha-card class="lvl-ok st-calm bn">\s*<div class="head">/);
  assert.match(h, /<span class="pill"><span class="pt">Calm<\/span><\/span>/);
  assert.match(h, /<button class="ptg" data-k="privacy" aria-pressed="false"/);
  assert.match(h, /<div class="mvid"><img src="\/api\/camera_proxy\/camera\.nursery\?token=x"/);
  card._zoomed = true;
  card._sig = null;
  card._render();
  assert.doesNotMatch(html(card), /class="banner/, "no banner zoomed");
  assert.match(html(card), /class="tiles"/);
});

test("mini card: the HD / SD switch under the title, folded too", async () => {
  const hass = makeHass();
  const card = await make("baby-monitor-mini-card", C840, hass);
  assert.match(html(card), /<div class="srow"><span class="seg" role="radiogroup"[^>]*><span class="opt on"[^>]*data-quality="hd"/);
  card._setQuality(card._items, "hd");
  card._setQuality(card._items, "sd");
  await settle();
  assert.deepEqual(json(hass.services), [["select", "select_option", { entity_id: "select.nursery_stream_quality", option: "sd" }]]);
});

test("fullscreen: night light, tracking and the alarm bottom right; the alarm sounds only once confirmed, stops at once", async () => {
  const hass = makeHass();
  const card = await make("baby-monitor-card", C840, hass);
  assert.doesNotMatch(card._skel.vctl.innerHTML, /class="vfb/, "not outside fullscreen");
  card._full = true;
  card._sig = null;
  card._render();
  let h = card._skel.vctl.innerHTML;
  for (const v of ["light", "track", "siren"]) assert.match(h, new RegExp(`class="gl vb fb f-${v}[^"]*" data-v="${v}"`), v);
  assert.match(h, /class="vfb op"/, "above the pan / tilt pad");
  clickVideo(card, "track");
  clickVideo(card, "siren");
  h = card._skel.vctl.innerHTML;
  assert.match(h, /class="sask" role="alertdialog"/);
  clickVideo(card, "siren_no");
  assert.doesNotMatch(card._skel.vctl.innerHTML, /class="sask"/);
  clickVideo(card, "siren");
  clickVideo(card, "siren_yes");
  assert.doesNotMatch(card._skel.vctl.innerHTML, /class="sask"/);
  hass.states["siren.nursery_alarm"] = st("siren.nursery_alarm", "on");
  card.hass = { ...hass };
  card._sig = null;
  card._render();
  assert.match(card._skel.vctl.innerHTML, /class="gl vb fb f-siren on"/);
  clickVideo(card, "siren");
  await settle();
  assert.deepEqual(json(hass.services), [
    ["switch", "toggle", { entity_id: "switch.nursery_auto_track" }],
    ["siren", "turn_on", { entity_id: "siren.nursery_alarm" }],
    ["siren", "turn_off", { entity_id: "siren.nursery_alarm" }],
  ]);
});

test("mini card: a tap on the picture goes fullscreen, and out of it back to the compact view", async () => {
  const card = await make("baby-monitor-mini-card", C840);
  card._fullFromFolded();
  await settle();
  assert.equal(card._zoomed, true);
  assert.equal(card._full, true);
  await card._toggleFull(false);
  assert.equal(card._zoomed, false);
  assert.equal(card._full, false);
  // Left while fullscreen from the compact view: compact again when it comes back
  card._fullFromFolded();
  await settle();
  card.disconnectedCallback();
  assert.equal(card._zoomed, false);
  card.connectedCallback();
  await settle();
  // Fullscreen from the expanded view stays expanded on the way out
  card._zoomed = true;
  card._sig = null;
  card._render();
  await card._toggleFull(true);
  await card._toggleFull(false);
  assert.equal(card._zoomed, true);
});

test("mini card without a camera: the lines and the buttons under the banner", async () => {
  const card = await make("baby-monitor-mini-card", { device: "c840", entities: { camera: "" } });
  const h = html(card);
  assert.match(h, /class="mbar"/);
  assert.doesNotMatch(h, /class="mvid"/);
  assert.doesNotMatch(h, /data-k="live"/);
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

test("charter: no filled button, the action on outlined in its accent colour, tiles with a 10 px radius", () => {
  const css = `${bm.RC_BASE_STYLES}\n${cards["baby-monitor-card"].styles}`;
  const rule = (sel) => css.match(new RegExp(`(?:^|[}\\s])${sel.replace(/[.()]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";
  assert.match(rule(".act"), /background: transparent/);
  assert.match(rule(".act"), /inset 0 0 0 1px color-mix\(in srgb, var\(--primary-text-color, #212121\) 18%, transparent\)/);
  assert.doesNotMatch(rule(".act.on"), /background/);
  assert.match(rule(".act.on"), /var\(--a\) 60%, transparent/);
  assert.match(rule(".act:hover"), /var\(--a\) 8%, transparent/);
  for (const sel of [".tile", ".layout-tiles .tile", ".btile"]) assert.match(rule(sel), /border-radius: 10px/, sel);
});

test("visual editor: schema and labels set again once the language's translations are in", () => {
  // Until its file has loaded, a language reads the English texts (scripts/i18n-split.mjs).
  const fr = { ...bm.BM_I18N.fr };
  for (const k of Object.keys(fr)) delete bm.BM_I18N.fr[k];
  try {
    const ed = new (bm.customElements.get("baby-monitor-card-editor"))();
    const config = { type: "custom:baby-monitor-card", language: "fr" };
    ed.setConfig(config);
    ed.hass = makeHass();
    const form = ed._form;
    const [schema, label] = [form.schema, form.computeLabel];
    assert.equal(label({ name: "illustration_theme" }), bm.BM_I18N.en.ed_illustration_theme);
    Object.assign(bm.BM_I18N.fr, fr);
    // The redraw the translations loader asks for once the file is in.
    ed.setConfig(config);
    assert.notEqual(form.schema, schema);
    assert.notEqual(form.computeLabel, label);
    assert.ok(JSON.stringify(form.schema).includes(JSON.stringify(fr.ed_theme_auto)));
    assert.equal(form.computeLabel({ name: "illustration_theme" }), fr.ed_illustration_theme);
  } finally {
    Object.assign(bm.BM_I18N.fr, fr);
  }
});

test("the header's picture follows the status, in each of its styles", async () => {
  const draw = (style, status, more = {}) => bm.nurseryScene(bm.scenePalette(bm.WALLS.main, false), { status, style, light: false, side: false, short: false, loop: 0, ...more });
  assert.deepEqual(json(bm.BM_PICTURES), ["monitor", "crib", "bassinet", "portrait"]);
  for (const style of bm.BM_PICTURES) {
    assert.match(draw(style, "calm"), />z<\/text>/, style);
    assert.match(draw(style, "calm"), /class="face asleep"/, style);
    assert.doesNotMatch(draw(style, "calm"), /class="waves"|<animate/, style);
    assert.match(draw(style, "crying"), /class="face crying"[\s\S]*class="waves"/, style);
    assert.match(draw(style, "noise"), /class="waves"/, style);
    assert.match(draw(style, "leave"), /class="gone"/, `${style}: an empty place`);
    assert.doesNotMatch(draw(style, "leave"), /class="face/, style);
    assert.doesNotMatch(draw(style, "face"), /class="face/, `${style}: the face is covered`);
    assert.match(draw(style, "fence"), /class="face awake"[\s\S]*class="fence"/, `${style}: the fence line`);
    for (const alert of ["face", "leave", "fence"]) assert.match(draw(style, alert), /class="warn"/, `${style} ${alert}`);
    assert.notEqual(draw(style, "privacy"), draw(style, "offline"), style);
    assert.notEqual(draw(style, "calm", { short: true }), draw(style, "calm"), style);
    assert.match(draw(style, "crying", { loop: 6 }), /<animate /, style);
  }
  const plain = (svg) => svg.replace(/sc-\w+/g, "id");
  assert.equal(plain(draw("unknown", "calm")), plain(draw("monitor", "calm")));
});

test("illustration_style: the monitor's screen by default, the picture chosen, on both cards", async () => {
  const scene = (card) => html(card).match(/<div class="scene"[\s\S]*?<\/svg><\/div>/)[0];
  for (const tag of ["baby-monitor-card", "baby-monitor-mini-card"]) {
    const [none, ...others] = await Promise.all([{}, { illustration_style: "monitor" }, { illustration_style: "nope" }, { illustration_style: "crib" }].map(async (o) => scene(await make(tag, { ...C840, ...o }))));
    assert.equal(others[0], none, tag);
    assert.equal(others[1], none, tag);
    assert.notEqual(others[2], none, tag);
  }
});

test("recordings_admin_only: the recordings for an administrator, not for another user", async () => {
  const hidden = async (is_admin, option) => {
    const card = await make("baby-monitor-card", { ...C840, recordings: false }, { ...makeHass(), user: { is_admin } });
    card._skel.recs.querySelector = () => fakeNode();
    card._config = { ...card._config, recordings: "/media/nursery", ...option };
    card._syncRecs(card._items);
    return card._skel.recs.hidden;
  };
  const only = { recordings_admin_only: true };
  assert.deepEqual([await hidden(true, {}), await hidden(false, {}), await hidden(true, only), await hidden(false, only)], [false, false, false, true]);
});

test("a Reolink camera named in another language: lenses by translation key, privacy is not offline", () => {
  const reg = { "camera.chambre_net": "main_lens_0", "camera.chambre_fluide": "sub_lens_0", "camera.chambre_fluide_2": "sub_lens_1", "camera.chambre_net_2": "main_lens_1", "camera.chambre_instantanes": "snapshots_main_lens_1", "switch.chambre_mode_prive": "privacy_mode", "switch.chambre_suivi": "auto_tracking", "binary_sensor.chambre_pleurs": "cry" };
  const entities = Object.fromEntries(Object.entries(reg).map(([id, translation_key]) => [id, { entity_id: id, device_id: "d", platform: "reolink", translation_key }]));
  const hass = { devices: { d: { name: "Chambre" } }, entities, states: Object.fromEntries(Object.keys(reg).map((id) => [id, st(id, id.startsWith("camera") ? "idle" : "off")])) };
  const roles = bm.bmRoles(hass, { device: "d" });
  assert.equal(roles.camera, "camera.chambre_net");
  assert.equal(roles.track, "switch.chambre_suivi");
  assert.equal(roles.cry, "binary_sensor.chambre_pleurs");
  assert.equal(bm.bmLensRoles(hass, {}, roles).small_lens, "camera.chambre_net_2");
  // Private: Reolink makes the camera unavailable on purpose
  hass.states["camera.chambre_net"] = st("camera.chambre_net", "unavailable");
  assert.equal(bm.bmStatus(hass, roles), "offline");
  hass.states["switch.chambre_mode_prive"] = st("switch.chambre_mode_prive", "on");
  assert.equal(bm.bmStatus(hass, roles), "privacy");
});

test("the Sound tile and the mini card's sound line do not say Quiet while nothing listens", async () => {
  const config = { entities: { camera: "camera.a", cry: "binary_sensor.a_cry", sound: "binary_sensor.a_noise" } };
  const show = async (tag, cry, sound) => {
    const hass = makeHass();
    hass.states = { ...hass.states, "camera.a": st("camera.a", "idle"), "binary_sensor.a_cry": st("binary_sensor.a_cry", cry), "binary_sensor.a_noise": st("binary_sensor.a_noise", sound) };
    return html(await make(tag, config, hass));
  };
  for (const tag of ["baby-monitor-card", "baby-monitor-mini-card"]) {
    const deaf = await show(tag, "unavailable", "unavailable");
    assert.match(deaf, /Unavailable/, tag);
    assert.doesNotMatch(deaf, /Quiet/, tag);
    assert.match(await show(tag, "unavailable", "off"), /Quiet/, `${tag}: one of them still listens`);
    assert.match(await show(tag, "unknown", "unavailable"), /Quiet/, `${tag}: a detection that never went off yet`);
  }
});
