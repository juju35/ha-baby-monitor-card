// A mock Home Assistant with a Tapo C840 baby camera (ha-tapo), a nursery thermometer on the same device, and Baby
// Buddy. The clock is fixed by the tests (NOW): 8 December 2026, 02:00 local time.
export const st = (entity_id, state, attributes = {}, last_changed = "2026-12-08T00:30:00Z") => ({ entity_id, state, attributes, last_changed });

export const NOW = new Date(2026, 11, 8, 2, 0).getTime();
const sec = (ms) => ms / 1000;

const DEVICE = "c840";
const ON_DEVICE = {
  "camera.nursery": { translation_key: undefined },
  "binary_sensor.nursery_baby_cry": { translation_key: "baby_cry" },
  "binary_sensor.nursery_motion": { translation_key: "motion" },
  "light.nursery_night_light": { translation_key: "night_light" },
  "switch.nursery_microphone_mute": { translation_key: "microphone_mute" },
  "switch.nursery_privacy_mode": { translation_key: "privacy_mode" },
  "switch.nursery_smart_track_baby": { translation_key: "smart_track" },
  "switch.nursery_face_cover_detection": { translation_key: "face_cover_detection" },
  "switch.nursery_alarm_on_facecover": { translation_key: "alarm_trigger" },
  "select.nursery_baby_cry_detection": { translation_key: "baby_cry_detection" },
  "select.nursery_baby_sleep_detection": { translation_key: "baby_sleep_detection" },
  "select.nursery_baby_leave_detection": { translation_key: "baby_leave_detection" },
  "select.nursery_safe_fence_detection": { translation_key: "safe_fence_detection" },
  "binary_sensor.nursery_person": { translation_key: "person" },
  "binary_sensor.nursery_bark": { translation_key: "bark" },
  "switch.nursery_privacy_zones": { translation_key: "privacy_zones" },
  "sensor.nursery_temperature": {},
  "sensor.nursery_humidity": {},
};

export const makeHass = (overrides = {}) => {
  const entities = {};
  for (const [id, e] of Object.entries(ON_DEVICE)) entities[id] = { entity_id: id, device_id: DEVICE, platform: "tapo_cameras", ...e };
  entities["sensor.nursery_temperature"].platform = "zha";
  entities["sensor.nursery_humidity"].platform = "zha";
  entities["sensor.baby_last_feeding"] = { entity_id: "sensor.baby_last_feeding", platform: "babybuddy" };
  entities["sensor.baby_last_diaper_change"] = { entity_id: "sensor.baby_last_diaper_change", platform: "babybuddy" };
  entities["light.living_room"] = { entity_id: "light.living_room", device_id: "lamp", platform: "hue" };
  const states = {
    "binary_sensor.nursery_person": st("binary_sensor.nursery_person", "off", { device_class: "motion" }),
    "binary_sensor.nursery_bark": st("binary_sensor.nursery_bark", "off", { device_class: "sound" }),
    "switch.nursery_privacy_zones": st("switch.nursery_privacy_zones", "off"),
    "camera.nursery": st("camera.nursery", "idle", { friendly_name: "Nursery", entity_picture: "/api/camera_proxy/camera.nursery?token=x" }),
    "binary_sensor.nursery_baby_cry": st("binary_sensor.nursery_baby_cry", "off", { device_class: "sound" }),
    "binary_sensor.nursery_motion": st("binary_sensor.nursery_motion", "off", { device_class: "motion" }),
    "light.nursery_night_light": st("light.nursery_night_light", "on", { brightness: 51 }),
    "switch.nursery_microphone_mute": st("switch.nursery_microphone_mute", "off"),
    "switch.nursery_privacy_mode": st("switch.nursery_privacy_mode", "off"),
    "switch.nursery_smart_track_baby": st("switch.nursery_smart_track_baby", "on"),
    "switch.nursery_face_cover_detection": st("switch.nursery_face_cover_detection", "on"),
    "switch.nursery_alarm_on_facecover": st("switch.nursery_alarm_on_facecover", "off"),
    "select.nursery_baby_cry_detection": st("select.nursery_baby_cry_detection", "normal"),
    "select.nursery_baby_sleep_detection": st("select.nursery_baby_sleep_detection", "high"),
    "select.nursery_baby_leave_detection": st("select.nursery_baby_leave_detection", "off"),
    "select.nursery_safe_fence_detection": st("select.nursery_safe_fence_detection", "off"),
    "sensor.nursery_temperature": st("sensor.nursery_temperature", "20.4", { device_class: "temperature", unit_of_measurement: "°C" }),
    "sensor.nursery_humidity": st("sensor.nursery_humidity", "48", { device_class: "humidity", unit_of_measurement: "%" }),
    "sensor.baby_last_feeding": st("sensor.baby_last_feeding", new Date(NOW - 135 * 60000).toISOString(), { device_class: "timestamp" }),
    "sensor.baby_last_diaper_change": st("sensor.baby_last_diaper_change", new Date(NOW - 65 * 60000).toISOString(), { device_class: "timestamp" }),
    "light.living_room": st("light.living_room", "off"),
  };
  // The cry sensor's history: a cry 48 min ago (2 min long), one at 23:10 (5 min long).
  const cry = [
    { s: "off", lu: sec(NOW - 7 * 3600000) },
    { s: "on", lu: sec(new Date(2026, 11, 7, 23, 10).getTime()) },
    { s: "off", lu: sec(new Date(2026, 11, 7, 23, 15).getTime()) },
    { s: "on", lu: sec(NOW - 48 * 60000) },
    { s: "off", lu: sec(NOW - 46 * 60000) },
  ];
  const hass = {
    language: "en",
    locale: { language: "en" },
    themes: { darkMode: false },
    entities,
    devices: { [DEVICE]: { id: DEVICE, area_id: "nursery" } },
    areas: { nursery: { area_id: "nursery", name: "Nursery" } },
    states,
    ws: [],
    services: [],
    __history: { "binary_sensor.nursery_baby_cry": cry },
    callWS: async (msg) => {
      hass.ws.push(msg);
      return Object.fromEntries(msg.entity_ids.filter((id) => hass.__history[id]).map((id) => [id, hass.__history[id]]));
    },
    callService: async (domain, service, data) => {
      hass.services.push([domain, service, data]);
    },
    ...overrides,
  };
  return hass;
};
