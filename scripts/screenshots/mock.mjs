// The mock nursery of the screenshots and animations: a Tapo C840 baby camera (ha-tapo) with its night light, crying and
// motion sensors, detection settings, a thermometer on the same device, and Baby Buddy. Neutral data, no names. The
// clock is fixed, so that a capture only changes when the card does: 8 December 2026 at 02:00 (14:00 for the nap).
const at = (h, m = 0) => new Date(2026, 11, h < 12 && h >= 0 ? 8 : 7, h, m).getTime();
const st = (entity_id, state, attributes = {}, last_changed = "2026-12-08T00:30:00Z") => ({ entity_id, state, attributes, last_changed });

// `scene`: calm (asleep, the night light on), crying (for 1 min), noise (a nap in the afternoon, some noise), offline.
const SCENES = {
  calm: { now: at(2) },
  crying: { now: at(2) },
  noise: { now: new Date(2026, 11, 8, 14, 0).getTime() },
  offline: { now: at(2) },
};

export const nowOf = (scene) => SCENES[scene].now;

// The night's crying, as Home Assistant's minimal history (seconds): a cry at 23:10, one 48 min ago; for the crying
// scene, the one going on.
const cryHistory = (scene) => {
  const now = SCENES[scene].now;
  const s = (ms) => Math.round(ms / 1000);
  if (scene === "noise") return [{ s: "off", lu: s(now - 3 * 3600000) }];
  const list = [
    { s: "off", lu: s(now - 8 * 3600000) },
    { s: "on", lu: s(at(23, 10)) },
    { s: "off", lu: s(at(23, 15)) },
    { s: "on", lu: s(now - 48 * 60000) },
    { s: "off", lu: s(now - 46 * 60000) },
  ];
  if (scene === "crying") list.push({ s: "on", lu: s(now - 60000) });
  return list;
};
const soundHistory = (scene) => {
  const now = SCENES[scene].now;
  const s = (ms) => Math.round(ms / 1000);
  return [
    { s: "32", lu: s(now - 8 * 3600000) },
    { s: "61", lu: s(now - 22 * 60000) },
    { s: "35", lu: s(now - 19 * 60000) },
    ...(scene === "noise" ? [{ s: "58", lu: s(now - 6 * 60000) }] : []),
  ];
};

// The page's clock and the card's callWS, as script source: window.Date fixed at the scene's time, window.__ws answering
// the history requests.
export const pageScript = (scene) => `(() => {
  const N = ${SCENES[scene].now};
  const R = Date;
  window.Date = class extends R {
    constructor(...a) { super(...(a.length ? a : [N])); }
    static now() { return N; }
  };
  const H = { "binary_sensor.nursery_baby_cry": ${JSON.stringify(cryHistory(scene))}, "sensor.nursery_sound_level": ${JSON.stringify(soundHistory(scene))} };
  // A media folder per day, a recording and its picture (the nursery, the baby stirring) for each noise of the night
  const media = (msg) => {
    const root = "media-source://media_source/local/nursery";
    if (msg.type === "media_source/resolve_media") {
      const x = 62 + (Number(msg.media_content_id.slice(-6, -4)) * 5) % 26;
      return { url: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#3c4650"/><rect x="34" y="30" width="92" height="50" rx="5" fill="#8d99a5"/><rect x="40" y="36" width="80" height="38" rx="3" fill="#c5ced6"/><ellipse cx="' + (x + 16) + '" cy="56" rx="20" ry="10" fill="#9fb0be"/><circle cx="' + x + '" cy="53" r="8" fill="#e6d3c6"/><g stroke="#77838f" stroke-width="2"><path d="M46 30V80M60 30V80M100 30V80M114 30V80"/></g></svg>') };
    }
    if (msg.media_content_id === root) {
      const day = (i) => new R(N - i * 864e5).toISOString().slice(0, 10);
      return { children: [0, 1, 2, 3].map((i) => ({ title: day(i), media_content_id: root + "/" + day(i), can_expand: true, media_class: "directory" })) };
    }
    return { children: ["00-08-10_00-09-00", "00-21-30_00-23-45", "00-42-00_00-42-40", "01-12-20_01-16-05", "01-44-05_01-44-55"].flatMap((f) => [["mp4", "video"], ["jpg", "image"]].map(([ext, kind]) => ({ title: f + "." + ext, media_content_id: msg.media_content_id + "/" + f + "." + ext, can_play: true, media_class: kind }))) };
  };
  window.__ws = async (msg) => msg.type?.startsWith("media_source/") ? media(msg) : msg.type?.startsWith("frontend/") ? { value: null } : Object.fromEntries((msg.entity_ids || []).filter((id) => H[id]).map((id) => [id, H[id]]));
})();`;

// The camera's still: a crib in night vision (grey), or by day.
const picture = (day, box = "0 0 320 180") => {
  const bg = day ? "#d9d4cc" : "#2b2b2b";
  const fg = day ? "#b7aea2" : "#4a4a4a";
  const hi = day ? "#f1ece4" : "#6a6a6a";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><rect width="320" height="180" fill="${bg}"/><rect x="40" y="40" width="240" height="120" rx="8" fill="${fg}"/><ellipse cx="170" cy="112" rx="70" ry="22" fill="${hi}"/><circle cx="96" cy="104" r="15" fill="${hi}"/>${Array.from({ length: 12 }, (_, i) => `<rect x="${48 + i * 20}" y="40" width="4" height="120" fill="${bg}" opacity=".7"/>`).join("")}</svg>`;
  // The card adds its "?t=…": after the "#", out of the picture
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}${box === "0 0 320 180" ? "" : "#"}`;
};

export const setup = (s) => {
  const scene = s.scene;
  const now = SCENES[scene].now;
  const day = scene === "noise";
  const reg = (id, extra = {}) => ({ entity_id: id, device_id: "c840", platform: "tapo_cameras", ...extra });
  const states = {
    "camera.nursery": st("camera.nursery", scene === "offline" ? "unavailable" : "idle", { friendly_name: "Nursery", entity_picture: picture(day) }, new Date(now - 12 * 60000).toISOString()),
    "binary_sensor.nursery_baby_cry": st("binary_sensor.nursery_baby_cry", scene === "crying" ? "on" : "off", { device_class: "sound" }, new Date(now - 60000).toISOString()),
    "binary_sensor.nursery_motion": st("binary_sensor.nursery_motion", scene === "crying" ? "on" : "off", { device_class: "motion" }),
    "sensor.nursery_sound_level": st("sensor.nursery_sound_level", scene === "noise" ? "58" : "34", { device_class: "sound_pressure", unit_of_measurement: "dB" }),
    "light.nursery_night_light": st("light.nursery_night_light", day ? "off" : "on", { brightness: 51 }),
    "switch.nursery_microphone_mute": st("switch.nursery_microphone_mute", "off"),
    "switch.nursery_privacy_mode": st("switch.nursery_privacy_mode", "off"),
    "switch.nursery_auto_track": st("switch.nursery_auto_track", "on"),
    "siren.nursery_alarm": st("siren.nursery_alarm", "off"),
    "switch.nursery_face_cover_detection": st("switch.nursery_face_cover_detection", "on"),
    "select.nursery_baby_cry_detection": st("select.nursery_baby_cry_detection", "normal"),
    "select.nursery_baby_sleep_detection": st("select.nursery_baby_sleep_detection", "high"),
    "select.nursery_baby_leave_detection": st("select.nursery_baby_leave_detection", "normal"),
    "select.nursery_safe_fence_detection": st("select.nursery_safe_fence_detection", "off"),
    "button.nursery_move_up": st("button.nursery_move_up", "unknown"),
    "button.nursery_move_down": st("button.nursery_move_down", "unknown"),
    "button.nursery_move_left": st("button.nursery_move_left", "unknown"),
    "button.nursery_move_right": st("button.nursery_move_right", "unknown"),
    "select.nursery_preset": st("select.nursery_preset", "unknown", { options: ["Crib", "Play mat"] }),
    "select.nursery_stream_quality": st("select.nursery_stream_quality", "hd", { options: ["hd", "sd"] }),
    "sensor.nursery_temperature": st("sensor.nursery_temperature", day ? "21.6" : "20.4", { device_class: "temperature", unit_of_measurement: "°C" }),
    "sensor.nursery_humidity": st("sensor.nursery_humidity", day ? "38" : "48", { device_class: "humidity", unit_of_measurement: "%" }),
    "sensor.baby_last_feeding": st("sensor.baby_last_feeding", new Date(now - 135 * 60000).toISOString(), { device_class: "timestamp" }),
    "sensor.baby_last_diaper_change": st("sensor.baby_last_diaper_change", new Date(now - 65 * 60000).toISOString(), { device_class: "timestamp" }),
  };
  // Its second lens, closer to the baby
  if (s.config?.live_permission) states[s.config.live_permission] = { entity_id: s.config.live_permission, state: "on", attributes: {} };
  if (s.lens) states["camera.nursery_telephoto"] = { ...states["camera.nursery"], entity_id: "camera.nursery_telephoto", attributes: { friendly_name: "Nursery Telephoto", entity_picture: picture(day, "70 78 130 73") } };
  const entities = Object.fromEntries(Object.keys(states).map((id) => [id, reg(id, id.endsWith("telephoto") ? { translation_key: "telephoto" } : {})]));
  entities["sensor.baby_last_feeding"] = { entity_id: "sensor.baby_last_feeding", platform: "babybuddy" };
  entities["sensor.baby_last_diaper_change"] = { entity_id: "sensor.baby_last_diaper_change", platform: "babybuddy" };
  return {
    hass: { language: "en", locale: { language: "en" }, entities, devices: { c840: { id: "c840" } }, areas: {}, states },
    config: { device: "c840", ...s.config },
    open: s.open,
  };
};
