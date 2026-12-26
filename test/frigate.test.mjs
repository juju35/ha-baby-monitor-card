// The Frigate cameras (juju35/ha-security-panel#39), in Chromium with stand-ins for WebRTC and Home Assistant's players
// (needs `npm run build`; skipped without Chromium).
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, test } from "node:test";
import { load } from "./load.mjs";

let harness;
let mock;
try {
  harness = await import("../scripts/screenshots/harness.mjs");
  mock = await import("../scripts/screenshots/mock.mjs");
} catch {}
const built = existsSync(new URL("../dist/ha-baby-monitor-card.js", import.meta.url));
const browser = built ? await harness?.launch().catch(() => null) : null;
after(() => browser?.close());
const skip = !browser && "no Chromium or no build";
const bm = load();

const mount = async (frigate) => {
  const page = await harness.openServedPage(browser, { theme: "light", width: 400, script: mock.pageScript("calm") });
  const { hass, config } = mock.setup({ scene: "calm", theme: "light", config: { animations: false } });
  await page.evaluate(
    async ({ hass, config, frigate }) => {
      Element.prototype.requestFullscreen = undefined;
      for (const tag of ["ha-camera-stream", "ha-web-rtc-player"]) customElements.get(tag) || customElements.define(tag, class extends HTMLElement {});
      window.RTCPeerConnection = class {
        addTransceiver() {}
        close() {}
      };
      window.sockets = [];
      window.WebSocket = class {
        constructor(url) {
          this.url = url;
          window.sockets.push(this);
        }
        close() {}
      };
      window.selects = 0;
      const cam = hass.states["camera.nursery"];
      const el = document.createElement("baby-monitor-card");
      el.setConfig({ type: "custom:baby-monitor-card", ...config, ...(frigate ? { frigate } : {}) });
      el.hass = {
        ...hass,
        states: { ...hass.states, "camera.nursery": { ...cam, attributes: { ...cam.attributes, supported_features: 2, camera_name: "nursery", client_id: "nas" } } },
        entities: { ...hass.entities, "camera.nursery": { ...hass.entities?.["camera.nursery"], platform: "frigate" } },
        language: "en", locale: { language: "en" }, themes: { darkMode: false },
        callService: async (domain) => {
          if (domain === "select") window.selects++;
        },
        callWS: async (m) => (m.type === "camera/capabilities" ? { frontend_stream_types: ["hls", "web_rtc"] } : m.type === "auth/sign_path" ? { path: m.path } : window.__ws(m)),
      };
      document.getElementById("root").replaceChildren(el);
      window.el = el;
      window.$ = (s) => el.shadowRoot.querySelector(s);
      window.frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))));
      window.plays = async () => {
        await window.frames();
        const p = $(".vs bm-camera-stream").firstElementChild;
        return p.localName === "bm-frigate-player" ? p.source.stream : p.localName;
      };
      window.on = () => $('[data-quality][aria-checked="true"]')?.dataset.quality;
    },
    { hass, config, frigate },
  );
  return page;
};

test("Frigate: its sub-stream in SD, HD in fullscreen then back, the choice kept in the browser, no select touched", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    const out = [[await plays(), on()]];
    $('.head [data-quality="sd"]').click();
    out.push([await plays(), on()]);
    const url = sockets.at(-1).url;
    // Its picture fills the card, as Home Assistant's player does
    const [video, box] = [$("bm-frigate-player video"), $(".vs")].map((n) => n.getBoundingClientRect());
    const fills = Math.abs(video.height - box.height) < 1 && Math.abs(video.width - box.width) < 1;
    await el._toggleFull(true);
    out.push([await plays(), on()]);
    $('.vtl [data-quality="sd"]').click();
    out.push([await plays(), on()]);
    await el._toggleFull(false);
    out.push([await plays(), on()]);
    const kept = localStorage.getItem("baby-monitor-card-quality");
    // Frigate has no such stream: Home Assistant's player, and not asked again at once
    sockets.at(-1).onmessage({ data: JSON.stringify({ type: "error", value: "stream not found" }) });
    out.push([await plays(), on()]);
    el.remove();
    document.getElementById("root").append(el);
    out.push([await plays(), on()]);
    return { out, url, fills, kept, selects };
  });
  await page.close();
  const ha = "ha-web-rtc-player";
  assert.deepEqual(r.out, [[ha, "hd"], ["nursery_sub", "sd"], [ha, "hd"], ["nursery_sub", "sd"], ["nursery_sub", "sd"], [ha, "sd"], [ha, "sd"]]);
  assert.match(r.url, /^ws:.*\/api\/frigate\/nas\/webrtc\/api\/ws\?src=nursery_sub$/);
  assert.deepEqual([r.fills, r.kept, r.selects], [true, "sd", 0]);
});

test("Frigate: a stream put back on the page plays on; the options choose the player and the sub-stream", { skip }, async () => {
  const page = await mount({ player: "frigate", sd_stream: "{camera}_low" });
  const r = await page.evaluate(async () => {
    const out = [await plays()];
    $('.head [data-quality="sd"]').click();
    out.push(await plays());
    el.setConfig({ ...el._config, frigate: { player: "home_assistant" } });
    out.push(await plays());
    return out;
  });
  assert.deepEqual(r, ["nursery", "nursery_low", "ha-web-rtc-player"]);
  const failed = await page.evaluate(async () => {
    let failed = 0;
    const timers = [];
    const { setTimeout: real } = window;
    window.setTimeout = (fn, ms) => (ms === 15000 ? timers.push(fn) + 1e6 : real(fn, ms));
    const { clearTimeout: clear } = window;
    window.clearTimeout = (id) => (id > 1e6 ? (timers[id - 1e6 - 1] = null) : clear(id));
    const p = document.createElement("bm-frigate-player");
    p.addEventListener("bm-frigate-failed", () => failed++);
    p.source = { path: "/x", stream: "a" };
    p.hass = el._hass;
    const frame = () => p.querySelector("video").dispatchEvent(new Event("loadeddata"));
    document.body.append(p);
    frame();
    p.remove();
    document.body.append(p);
    frame();
    for (const fn of timers) fn?.();
    return failed;
  });
  assert.equal(failed, 0);
  await page.close();
});

test("the editor writes only what differs from the defaults of `frigate`", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(() => {
    const ed = document.createElement("baby-monitor-card-editor");
    const out = [];
    ed.addEventListener("config-changed", (ev) => out.push(ev.detail.config.frigate));
    ed.setConfig({ device: "d" });
    ed.hass = el._hass;
    const { data } = ed._form;
    const change = (frigate) => ed._form.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { ...data, frigate } } }));
    change(data.frigate);
    change({ ...data.frigate, player: "frigate" });
    change({ ...data.frigate, sd_stream: "" });
    return [data.frigate, out];
  });
  await page.close();
  assert.deepEqual(r, [{ player: "auto", sd_stream: "{camera}_sub", instance: "" }, [undefined, { player: "frigate" }, undefined]]);
});

test("Frigate without the sub-stream: the player that took over is not cut to try it again; Frigate down is said", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    let skew = 0;
    const now = Date.now.bind(Date);
    Date.now = () => now() + skew;
    const update = async (change) => {
      const cam = el._hass.states["camera.nursery"];
      el.hass = { ...el._hass, states: { ...el._hass.states, "camera.nursery": { ...cam, ...change } } };
      el._sig = null;
      el._render();
      await frames();
    };
    await plays();
    $('.head [data-quality="sd"]').click();
    await plays();
    sockets.at(-1).onmessage({ data: JSON.stringify({ type: "error" }) });
    const out = [await plays()];
    skew = 301000;
    await update({ last_updated: "later" });
    out.push(await plays(), sockets.length);
    // The stream started again (back on screen): Frigate gets another chance
    el._onScreen = false;
    el._setVisible();
    await frames();
    el._onScreen = true;
    el._setVisible();
    out.push(await plays());
    await update({ state: "unavailable" });
    out.push($(".vph span").textContent);
    return out;
  });
  await page.close();
  assert.deepEqual(r, ["ha-web-rtc-player", "ha-web-rtc-player", 1, "nursery_sub", "Frigate unavailable"]);
});

const pair = () => ({
  entities: {
    "camera.crib": { entity_id: "camera.crib", platform: "frigate", device_id: "f", area_id: "nursery" },
    "binary_sensor.crib_motion": { entity_id: "binary_sensor.crib_motion", platform: "frigate", device_id: "f" },
    "camera.tapo": { entity_id: "camera.tapo", platform: "tapo_cameras", device_id: "t" },
    "switch.tapo_privacy_mode": { entity_id: "switch.tapo_privacy_mode", device_id: "t" },
    "binary_sensor.tapo_motion": { entity_id: "binary_sensor.tapo_motion", device_id: "t" },
    "select.tapo_stream_quality": { entity_id: "select.tapo_stream_quality", device_id: "t" },
    "camera.garden": { entity_id: "camera.garden", platform: "reolink", device_id: "g" },
  },
  devices: { f: {}, t: { area_id: "nursery", name: "Tapo" }, g: { area_id: "garden", name: "Crib" } },
  states: Object.fromEntries(
    ["camera.crib", "binary_sensor.crib_motion", "camera.tapo", "switch.tapo_privacy_mode", "binary_sensor.tapo_motion", "select.tapo_stream_quality", "camera.garden"].map((id) => [id, { entity_id: id, state: "on", attributes: {} }]),
  ),
});

test("the native camera of a Frigate one completes the card, and stands for it while Frigate is unavailable", () => {
  const hass = pair();
  const roles = (config = {}) => ({ ...bm.bmRoles(hass, { device: "f", ...config }) });
  assert.deepEqual(roles(), { camera: "camera.crib", motion: "binary_sensor.crib_motion", privacy: "switch.tapo_privacy_mode", native: "camera.tapo" }, "no quality select: Frigate reads the camera itself");
  assert.equal(roles({ entities: { privacy: "" } }).privacy, undefined);
  assert.deepEqual(roles({ controls_from: false }), { camera: "camera.crib", motion: "binary_sensor.crib_motion" });
  assert.equal(roles({ controls_from: "camera.garden" }).native, "camera.garden");
  hass.states["camera.crib"].state = "unavailable";
  const down = roles();
  assert.deepEqual([down.camera, down.frigate, down.quality], ["camera.tapo", "camera.crib", "select.tapo_stream_quality"]);
  hass.states["camera.tapo"].state = "unavailable";
  assert.deepEqual([roles().camera, roles().frigate], ["camera.crib", undefined]);
  // Without an area, by its name
  hass.entities["camera.crib"].area_id = null;
  assert.equal(bm.bmNative(hass, "camera.crib"), "camera.tapo", "remembered while Frigate is unavailable");
  hass.states["camera.crib"].state = "idle";
  assert.equal(bm.bmNative(hass, "camera.crib"), "camera.garden");
  assert.equal(bm.bmNative(hass, "camera.tapo"), null, "not a Frigate camera");
});

test("Frigate unavailable: the native camera plays, says so, and gives the place back", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    const read = async () => {
      const kind = await plays();
      return [kind, $(".vs bm-camera-stream").stateObj.entity_id, $(".fdown")?.textContent.trim() ?? null];
    };
    const update = (state) => {
      const { states, entities } = el._hass;
      el.hass = {
        ...el._hass,
        entities: { ...entities, "camera.tapo": { entity_id: "camera.tapo", platform: "tapo_cameras" } },
        states: { ...states, "camera.tapo": { ...states["camera.nursery"], entity_id: "camera.tapo", state: "idle" }, "camera.nursery": { ...states["camera.nursery"], entity_id: "camera.nursery", state } },
      };
    };
    el.setConfig({ ...el._config, controls_from: "camera.tapo" });
    update("idle");
    const out = [await read()];
    update("unavailable");
    out.push(await read());
    update("idle");
    out.push(await read());
    return out;
  });
  await page.close();
  const ha = "ha-web-rtc-player";
  assert.deepEqual(r, [[ha, "camera.nursery", null], [ha, "camera.tapo", "Frigate unavailable"], [ha, "camera.nursery", null]]);
});

test("Frigate unavailable: the native camera's crying sensor takes over; without one, the card is not calm", () => {
  const hass = pair();
  const add = (id, device_id, state) => {
    hass.entities[id] = { entity_id: id, device_id };
    hass.states[id] = { entity_id: id, state, attributes: {} };
  };
  add("binary_sensor.crib_crying", "f", "unavailable");
  hass.states["camera.crib"].state = "unavailable";
  hass.states["switch.tapo_privacy_mode"].state = "off";
  const status = (config = {}) => {
    const roles = bm.bmRoles(hass, { device: "f", ...config });
    return [roles.cry, bm.bmStatus(hass, roles, {})];
  };
  assert.deepEqual(status(), ["binary_sensor.crib_crying", "offline"]);
  add("binary_sensor.tapo_baby_cry", "t", "off");
  assert.deepEqual(status(), ["binary_sensor.tapo_baby_cry", "calm"]);
  hass.states["binary_sensor.tapo_baby_cry"].state = "on";
  assert.deepEqual(status(), ["binary_sensor.tapo_baby_cry", "crying"]);
  assert.deepEqual(status({ entities: { cry: "binary_sensor.crib_crying" } }), ["binary_sensor.tapo_baby_cry", "crying"]);
  assert.equal(status({ entities: { cry: "" } })[0], undefined);
  // Frigate back: its own again
  hass.states["camera.crib"].state = "idle";
  hass.states["binary_sensor.crib_crying"].state = "off";
  assert.equal(status()[0], "binary_sensor.crib_crying");
});

test("the native camera found by the name Frigate gives is remembered while Frigate is unavailable", () => {
  const hass = pair();
  hass.entities["camera.x"] = { entity_id: "camera.x", platform: "reolink", area_id: "nursery" };
  hass.states["camera.x"] = { state: "idle", attributes: {} };
  hass.devices.t.name = "Tapo nursery";
  hass.states["camera.crib"].state = "unavailable";
  const fresh = load();
  assert.equal(fresh.bmNative(hass, "camera.crib"), null);
  hass.states["camera.crib"] = { state: "idle", attributes: { camera_name: "tapo_nursery" } };
  assert.equal(fresh.bmNative(hass, "camera.crib"), "camera.tapo");
  hass.states["camera.crib"] = { state: "unavailable", attributes: {} };
  assert.equal(fresh.bmNative(hass, "camera.crib"), "camera.tapo");
});
