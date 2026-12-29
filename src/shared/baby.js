// ── Baby monitor: entities, status, sound ribbon, night ───────────────────────
// The card works on top of any baby monitor integration: the entities of one device (or one area) are sorted into
// roles by their domain, device class and name (entity id and translation key), and `entities:` in the config sets
// or replaces any of them. Baby Buddy's last feed and diaper sensors are found anywhere.

import { bmDeviceFamily, bmLensOf, bmLensView, bmOtherLens } from "./dual-lens.js";

// Role → how to find it among the device's entities: domains, device classes, and a pattern on the name.
const BM_RULES = {
  // The wide lens of a dual lens camera first (its other one: dual-lens.js), a stream before the snapshots of Reolink
  camera: { domains: ["camera"], prefer: /^(?!.*(telephoto|autotrack|snapshots|_lens_[1-9]))/ },
  cry: { domains: ["binary_sensor"], name: /cry|crying|pleur|weinen|llanto/ },
  face_cover: { domains: ["binary_sensor"], name: /face.?cover/ },
  leave: { domains: ["binary_sensor"], name: /baby.?leave|out.?of.?(crib|bed)/ },
  fence: { domains: ["binary_sensor"], name: /fence/ },
  // Barking, meowing, glass break and alarm sensors share the sound device class (ha-tapo): not the nursery's sound.
  sound: { domains: ["binary_sensor", "sensor"], classes: ["sound", "sound_pressure"], name: /sound|noise|volume_level|decibel/, not: /cry|bark|meow|glass|alarm|detection$/ },
  // Person, pet and vehicle sensors share the motion class: the one named motion first.
  motion: { domains: ["binary_sensor"], classes: ["motion", "occupancy", "moving"], name: /motion|movement/, not: /cry|vehicle|pet|package/, prefer: /motion/ },
  temperature: { domains: ["sensor"], classes: ["temperature"] },
  humidity: { domains: ["sensor"], classes: ["humidity"] },
  night_light: { domains: ["light"], prefer: /night/, not: /spotlight|floodlight/ },
  lullaby: { domains: ["media_player", "switch", "script"], name: /lullab|music|melod|white.?noise|sound_machine/, any: ["media_player"] },
  mute: { domains: ["switch"], name: /mute/ },
  // Privacy mode, not privacy zones (ha-tapo has both).
  privacy: { domains: ["switch"], name: /privacy/, not: /zone/ },
  heart_rate: { domains: ["sensor"], name: /heart|pulse|bpm/ },
  oxygen: { domains: ["sensor"], name: /oxygen|spo2|o2_sat|saturation/ },
  sleep: { domains: ["binary_sensor", "sensor"], name: /sleep|asleep/, not: /detection$|statistic/ },
  track: { domains: ["switch"], name: /track.*baby|baby.*track|auto_track/, prefer: /baby/ },
  siren: { domains: ["siren"] },
  // The camera: pan / tilt buttons (Tapo move_*, Reolink and EZVIZ ptz_*, with a stop for continuous moves), preset
  // positions, and the HD / SD stream select (ha-tapo).
  ptz_up: { domains: ["button"], name: /(move|ptz)_up\b/ },
  ptz_down: { domains: ["button"], name: /(move|ptz)_down\b/ },
  ptz_left: { domains: ["button"], name: /(move|ptz)_left\b/ },
  ptz_right: { domains: ["button"], name: /(move|ptz)_right\b/ },
  ptz_stop: { domains: ["button"], name: /(move|ptz)_stop\b/ },
  // The optical zoom: a number (Reolink's zoom, UniFi Protect's zoom level), else two buttons (Reolink's ptz_zoom_*)
  zoom: { domains: ["number", "input_number"], name: /[._ ]zoom(_level)?\b/, not: /digital_zoom/ },
  zoom_in: { domains: ["button"], name: /[._ ]zoom_in\b/, not: /digital_zoom/ },
  zoom_out: { domains: ["button"], name: /[._ ]zoom_out\b/, not: /digital_zoom/ },
  preset: { domains: ["select"], name: /(^|[._ ])preset\b|ptz_preset|move_to_preset/, not: /stream|detection/ },
  quality: { domains: ["select"], name: /stream_quality/ },
  // The camera's detection settings (Tapo C840 with ha-tapo: selects off / low / normal / high, a switch for the face).
  det_cry: { domains: ["select"], name: /cry.*detection/ },
  det_face: { domains: ["switch", "select"], name: /face.?cover.*detection/ },
  det_sleep: { domains: ["select", "switch"], name: /sleep.*detection/ },
  det_leave: { domains: ["select", "switch"], name: /leave.*detection/ },
  det_fence: { domains: ["select", "switch"], name: /fence.*detection/ },
};
// What moves with a lens, on its own device with some dual lens cameras
const BM_LENS_ROLES = ["ptz_up", "ptz_down", "ptz_left", "ptz_right", "ptz_stop", "zoom", "zoom_in", "zoom_out", "preset"];
export const BM_DETECTIONS = ["det_cry", "det_face", "det_sleep", "det_leave", "det_fence"];
export const BM_ROLES = [...Object.keys(BM_RULES), "last_feed", "last_diaper"];
// Night light, lullaby and mute: the roles a tap changes.
const BM_ON = new Set(["on", "playing", "open", "true", "asleep", "sleeping", "crying", "detected"]);
const BM_GONE = new Set(["unavailable", "unknown"]);

const bmDomain = (id) => id.split(".")[0];
const bmName = (hass, id) => `${id} ${hass.entities?.[id]?.translation_key ?? ""}`.toLowerCase();
export const bmIsOn = (state) => BM_ON.has(String(state?.state ?? state ?? "").toLowerCase());
export const bmGone = (state) => !state || BM_GONE.has(state.state);

// The entity ids the card looks at: the device's, else the area's (entities in it, or on a device in it).
const bmCandidates = (hass, config) => {
  const reg = hass.entities ?? {};
  const ids = Object.keys(hass.states ?? {});
  if (config.device) {
    // …and those of its lenses, or of the camera it is a lens of (Home Assistant 2026.12)
    const family = bmDeviceFamily(hass, config.device);
    return ids.filter((id) => family.includes(reg[id]?.device_id) && !reg[id]?.hidden);
  }
  if (config.area) {
    const devArea = (d) => hass.devices?.[d]?.area_id ?? hass.devices?.[hass.devices?.[d]?.parent_device_id]?.area_id;
    return ids.filter((id) => {
      const e = reg[id];
      return e && !e.hidden && (e.area_id ? e.area_id === config.area : devArea(e.device_id) === config.area);
    });
  }
  return [];
};

const bmMatch = (hass, id, rule) => {
  if (!rule.domains.includes(bmDomain(id))) return false;
  const name = bmName(hass, id);
  if (rule.not?.test(name)) return false;
  if (rule.any?.includes(bmDomain(id))) return true;
  const dc = hass.states[id]?.attributes?.device_class;
  if (rule.classes?.includes(dc)) return true;
  if (rule.name) return rule.name.test(name);
  return !rule.classes;
};

export const bmIsFrigate = (hass, id) => {
  const at = hass?.states?.[id]?.attributes ?? {};
  const platform = hass?.entities?.[id]?.platform;
  return platform ? platform === "frigate" : !!(at.camera_name && at.client_id);
};

// The native camera (Tapo…) a Frigate camera reads, as on ha-camera: `controls_from`, else the only camera of its area
// that does not come from Frigate, else the one of its area (or anywhere, without an area) with its name.
const bmKey = (name) => String(name ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
const bmNativeSeen = new Map();
export const bmNative = (hass, id, config = {}) => {
  if (!id || config.controls_from === false || !bmIsFrigate(hass, id)) return null;
  if (config.controls_from) return hass.states[config.controls_from] ? config.controls_from : null;
  const reg = hass.entities ?? {};
  const dev = (e) => hass.devices?.[e?.device_id];
  // A child device (Home Assistant 2026.12) without an area of its own: its parent's
  const area = (e) => e?.area_id || dev(e)?.area_id || hass.devices?.[dev(e)?.parent_device_id]?.area_id || null;
  const name = (e, n) => e?.name || dev(e)?.name_by_user || dev(e)?.name || hass.states[n]?.attributes?.friendly_name || n;
  const natives = Object.keys(reg).filter((n) => bmDomain(n) === "camera" && !reg[n].hidden && hass.states[n] && !bmIsFrigate(hass, n) && !/_sd_stream$/.test(n));
  const where = area(reg[id]);
  const near = where ? natives.filter((n) => area(reg[n]) === where) : [];
  const up = hass.states[id] && !bmGone(hass.states[id]);
  const among = near.length ? near : natives;
  let found = near.length === 1 ? near[0] : null;
  // Frigate's own name goes with Frigate: the pair found while it was there, then the entity's id, which comes from it,
  // then its name in Home Assistant
  for (const own of [hass.states[id]?.attributes?.camera_name, up ? null : bmNativeSeen.get(id), id.replace(/^camera\./, ""), name(reg[id], id)]) {
    if (found) break;
    const named = own ? among.filter((n) => n === own || bmKey(name(reg[n], n)) === bmKey(own)) : [];
    if (named.length === 1) found = named[0];
  }
  if (found && up) bmNativeSeen.set(id, found);
  return found;
};

// Role → entity id. A role set in `entities:` wins; an entity takes one role only (the first rule that claims it).
export const bmRoles = (hass, config) => {
  const set = config.entities ?? {};
  const roles = {};
  const taken = new Set(Object.values(set).filter(Boolean));
  const candidates = bmCandidates(hass, config).filter((id) => !taken.has(id));
  for (const [role, rule] of Object.entries(BM_RULES)) {
    if (set[role] !== undefined) continue;
    const found = candidates.filter((id) => !taken.has(id) && bmMatch(hass, id, rule));
    const pick = (rule.prefer && found.find((id) => rule.prefer.test(bmName(hass, id)))) || found[0];
    if (pick) {
      roles[role] = pick;
      taken.add(pick);
    }
  }
  // Baby Buddy: one child's last feed and last diaper change, wherever they are.
  const bb = Object.keys(hass.states ?? {}).filter((id) => hass.entities?.[id]?.platform === "babybuddy" && bmDomain(id) === "sensor");
  if (set.last_feed === undefined) roles.last_feed = bb.find((id) => /feed/.test(id));
  if (set.last_diaper === undefined) roles.last_diaper = bb.find((id) => /diaper|change/.test(id));
  for (const [role, id] of Object.entries(set)) if (id && BM_ROLES.includes(role)) roles[role] = id;
  for (const role of Object.keys(roles)) if (!roles[role] || !hass.states[roles[role]]) delete roles[role];
  // A Frigate camera: what its device has not (privacy, pan and tilt, night light…) comes from its native camera's, which
  // plays in its place while Frigate is unavailable (`frigate`: the camera it stands for)
  const native = bmNative(hass, roles.camera, config);
  if (!native) return roles;
  const stands = bmGone(hass.states[roles.camera]) && !bmGone(hass.states[native]);
  const device = hass.entities?.[native]?.device_id;
  const more = device ? bmRoles(hass, { device }) : {};
  const used = new Set(Object.values(roles));
  for (const role of Object.keys(BM_RULES)) {
    // Frigate reads the camera itself: its quality select would change nothing here. A role emptied stays so.
    if (role === "camera" || (role === "quality" && !stands) || (set[role] !== undefined && !set[role])) continue;
    // Missing, or gone with Frigate (its crying sensor…): the native camera's takes over
    const gone = !roles[role] || (bmGone(hass.states[roles[role]]) && !bmGone(hass.states[more[role]]));
    if (gone && more[role] && !used.has(more[role])) roles[role] = more[role];
  }
  roles.native = native;
  if (stands) Object.assign(roles, { frigate: roles.camera, camera: native });
  return roles;
};

// The roles of a dual lens camera with one lens large: `camera` that one, `small_lens` the other, `first_lens` the one
// they are kept by. `second_lens` in the config: the other lens (a camera entity), or false for none; found by itself
// otherwise. The arrows, the zoom and the positions are the large lens' own, when each has its own.
// `swaps`: false where no button swaps them (the compact view), always the first lens there.
export const bmLensRoles = (hass, config, roles, swaps = true) => {
  const asked = config.second_lens;
  if (!roles.camera || asked === false || asked === "none") return roles;
  const set = config.entities ?? {};
  const pair = [roles.camera, asked || (bmIsFrigate(hass, roles.camera) || roles.frigate ? null : bmOtherLens(hass, roles.camera))];
  if (!hass.states[pair[1]] || pair[0] === pair[1]) return roles;
  // Found: the first lens (the wide one) is the large one, unless the camera was set by hand
  if (!asked && !set.camera && bmLensOf(hass, pair[1]).n < bmLensOf(hass, pair[0]).n) pair.reverse();
  const [first] = pair;
  if (swaps && bmLensView(first).swap) pair.reverse();
  const [camera, small_lens] = pair;
  const out = { ...roles, camera, small_lens, first_lens: first };
  const reg = hass.entities ?? {};
  const [large, small] = [camera, small_lens].map((id) => reg[id]?.device_id);
  if (!large || large === small) return out;
  const own = Object.keys(hass.states).filter((id) => reg[id]?.device_id === large && !reg[id].hidden);
  for (const role of BM_LENS_ROLES) {
    if (set[role] !== undefined) continue;
    const found = own.find((id) => bmMatch(hass, id, BM_RULES[role]));
    if (found) out[role] = found;
    else if (reg[out[role]]?.device_id === small) delete out[role];
  }
  return out;
};

// A number from a state, or null.
export const bmNum = (state) => {
  const n = Number.parseFloat(state?.state);
  return Number.isFinite(n) ? n : null;
};

// The card's status, from the most to the least urgent: offline, face covered, out of the crib, safe fence crossed,
// crying, privacy, noise, calm.
export const bmStatus = (hass, roles, config = {}) => {
  const s = (role) => (roles[role] ? hass.states[roles[role]] : undefined);
  const main = s("camera") ?? s("cry") ?? s("sound") ?? s("temperature");
  // Made private, some cameras are unavailable on purpose (Reolink)
  if (!main || bmGone(main)) return main && bmIsOn(s("privacy")) ? "privacy" : "offline";
  if (bmIsOn(s("face_cover"))) return "face";
  if (bmIsOn(s("leave"))) return "leave";
  if (bmIsOn(s("fence"))) return "fence";
  if (bmIsOn(s("cry"))) return "crying";
  if (bmIsOn(s("privacy"))) return "privacy";
  if (bmLoud(s("sound"), config)) return "noise";
  // The picture is the native camera's, but what listened went with Frigate: not calm, nobody knows
  if (roles.frigate && ["cry", "sound"].some((role) => roles[role] && bmGone(s(role)))) return "offline";
  return "calm";
};

// A sound sensor heard something: on for a binary sensor, above `noise_threshold` (dB) for a level.
export const bmLoud = (state, config = {}) => {
  if (!state || bmGone(state)) return false;
  if (bmDomain(state.entity_id) === "binary_sensor") return bmIsOn(state);
  const n = bmNum(state);
  return n != null && n >= (Number(config.noise_threshold) || 50);
};

// The ideal range of a reading: `[min, max]` from the config, else the default (°F converted).
export const bmRange = (value, fallback, unit) => {
  if (Array.isArray(value) && value.length === 2 && value.every((v) => Number.isFinite(Number(v)))) return value.map(Number);
  if (unit === "°F") return fallback.map((c) => Math.round((c * 9) / 5 + 32));
  return fallback;
};

// ── History ──
// Home Assistant's minimal history: `{ entity_id: [{ s: state, lu: seconds }, …] }`, the first entry being the state at
// the start. Turned into [from, to, on] spans (ms) for an entity, `on` telling whether it counts.
export const bmSpans = (list, end, isOn) => {
  const spans = [];
  for (let i = 0; i < (list?.length ?? 0); i++) {
    const from = (list[i].lu ?? list[i].lc ?? 0) * 1000;
    const to = i + 1 < list.length ? (list[i + 1].lu ?? list[i + 1].lc) * 1000 : end;
    spans.push([from, Math.max(from, to), isOn(list[i].s)]);
  }
  return spans;
};

const bmOverlaps = (spans, from, to) => spans.some(([a, b, on]) => on && a < to && b > from);

// The sound ribbon: `count` buckets over the last `minutes`, each 3 (crying), 2 (noise) or 1 (calm); null without any
// crying or sound sensor.
export const bmRibbon = (history, roles, now, config = {}, { minutes = 60, count = 12 } = {}) => {
  if (!roles.cry && !roles.sound) return null;
  const cry = bmSpans(history?.[roles.cry], now, bmIsOn);
  const soundIsOn = roles.sound && bmDomain(roles.sound) === "sensor"
    ? (v) => Number.parseFloat(v) >= (Number(config.noise_threshold) || 50)
    : bmIsOn;
  const sound = bmSpans(history?.[roles.sound], now, soundIsOn);
  const size = (minutes * 60000) / count;
  const start = now - minutes * 60000;
  return Array.from({ length: count }, (_, i) => {
    const a = start + i * size;
    const b = a + size;
    return bmOverlaps(cry, a, b) ? 3 : bmOverlaps(sound, a, b) ? 2 : 1;
  });
};

// When the night began: today's `night_start` ("19:00") once past, else yesterday's.
export const bmNightStart = (now, at = "19:00") => {
  const [h, m] = String(at).split(":").map((n) => Number.parseInt(n, 10) || 0);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (d.getTime() > now) d.setDate(d.getDate() - 1);
  return d.getTime();
};

// The night so far, as segments [from, to, kind] (kind: "cry", "noise", "awake", "asleep" or "calm"), with the time
// asleep and the number of cries. A sleep sensor gives asleep / awake; crying and noise show over it.
export const bmNight = (history, roles, start, now, config = {}) => {
  const cry = bmSpans(history?.[roles.cry], now, bmIsOn).filter(([, b, on]) => on && b > start);
  const soundIsOn = roles.sound && bmDomain(roles.sound) === "sensor"
    ? (v) => Number.parseFloat(v) >= (Number(config.noise_threshold) || 50)
    : bmIsOn;
  const sound = bmSpans(history?.[roles.sound], now, soundIsOn).filter(([, b, on]) => on && b > start);
  const sleep = roles.sleep ? bmSpans(history?.[roles.sleep], now, bmIsOn).filter(([, b]) => b > start) : null;
  // Edges of every span, clipped to the night.
  const edges = new Set([start, now]);
  for (const [a, b] of [...cry, ...sound, ...(sleep ?? [])]) {
    if (a > start && a < now) edges.add(a);
    if (b > start && b < now) edges.add(b);
  }
  const points = [...edges].sort((x, y) => x - y);
  const segs = [];
  let asleep = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const mid = (a + b) / 2;
    const inSpans = (spans) => spans.some(([x, y]) => x <= mid && y > mid);
    const sleeping = sleep ? sleep.some(([x, y, on]) => on && x <= mid && y > mid) : null;
    const kind = inSpans(cry) ? "cry" : inSpans(sound) ? "noise" : sleeping === null ? "calm" : sleeping ? "asleep" : "awake";
    // A cry is not sleep, whatever the sleep sensor says.
    if (sleeping && kind !== "cry") asleep += b - a;
    const last = segs.at(-1);
    if (last && last[2] === kind) last[1] = b;
    else segs.push([a, b, kind]);
  }
  return { segs, start, now, asleep: sleep ? asleep : null, cries: cry.length };
};
