// The mini card's live player in Chromium (needs `npm run build`; skipped without Chromium): Live opens it at the top of
// the card — Connecting…, then Live with its clock, or Unavailable with Retry when no frame comes — and its stream
// stops when it closes (✕, Escape, a click outside, the page hidden, the full card).
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, test } from "node:test";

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

// A stand-in for Home Assistant's player: it says nothing by itself; the test fires its first frame.
const STUB = `customElements.get("ha-camera-stream") || customElements.define("ha-camera-stream", class extends HTMLElement {
  connectedCallback() { window.__players = (window.__players || 0) + 1; }
  disconnectedCallback() { window.__players--; }
});`;

const mount = async () => {
  const page = await harness.openServedPage(browser, { theme: "light", width: 380, script: mock.pageScript("calm") });
  const { hass, config } = mock.setup({ scene: "calm", theme: "light", config: { animations: false } });
  await page.evaluate(
    async ({ hass, config, stub }) => {
      new Function(stub)();
      const root = document.getElementById("root");
      root.innerHTML = "";
      const el = document.createElement("baby-monitor-mini-card");
      el.setConfig({ type: "custom:baby-monitor-mini-card", ...config });
      el.hass = { ...hass, language: "en", locale: { language: "en" }, themes: { darkMode: false }, callService: async () => {}, callWS: window.__ws };
      root.appendChild(el);
      window.el = el;
      window.$ = (s) => el.shadowRoot.querySelector(s);
      window.frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))));
      await window.frames();
    },
    { hass, config, stub: STUB },
  );
  return page;
};

test("mini card live player: Connecting, then Live with its clock; the stream stops when closed", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    $('[data-k="live"]').click();
    await frames();
    const connecting = { cls: $(".pop").className, state: $(".pstate").textContent, players: window.__players, playing: el.hasAttribute("playing") };
    $(".pop ha-camera-stream").dispatchEvent(new Event("load", { bubbles: true, composed: true }));
    const live = { cls: $(".pop").className, state: $(".pstate").textContent, over: $(".pover").textContent };
    // A state update draws the card again: the player stays, its stream goes on
    el.hass = { ...el._hass, states: { ...el._hass.states } };
    el._sig = null;
    el._render();
    await frames();
    const kept = !!$(".pop ha-camera-stream") && window.__players === 1;
    $('.pop [data-p="close"]').click();
    return { connecting, live, kept, gone: !$(".pop"), players: window.__players, playing: el.hasAttribute("playing") };
  });
  await page.close();
  assert.deepEqual(r.connecting, { cls: "pop connecting", state: "Connecting…", players: 1, playing: true });
  assert.deepEqual(r.live, { cls: "pop live", state: "Live · 0:00", over: "" });
  assert.equal(r.kept, true);
  assert.deepEqual({ gone: r.gone, players: r.players, playing: r.playing }, { gone: true, players: 0, playing: false });
});

test("mini card live player: Unavailable when no frame comes, Retry asks again; a frame seen is Live (MJPEG)", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    $('[data-k="live"]').click();
    await frames();
    el._popOff();
    const off = { cls: $(".pop").className, state: $(".pstate").textContent, players: window.__players, retry: !!$(".pretry") };
    $(".pretry").click();
    await frames();
    const again = { cls: $(".pop").className, players: window.__players };
    const img = new Image();
    img.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    await img.decode().catch(() => {});
    $(".pop ha-camera-stream").appendChild(img);
    await new Promise((res) => setTimeout(res, 700));
    return { off, again, seen: $(".pop").className };
  });
  await page.close();
  assert.deepEqual(r.off, { cls: "pop off", state: "Unavailable", players: 0, retry: true });
  assert.deepEqual(r.again, { cls: "pop connecting", players: 1 });
  assert.equal(r.seen, "pop live");
});

test("mini card live player: closed at once when privacy is turned on; ✕ gives the focus back; follows the width", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    $('[data-k="live"]').click();
    await frames();
    $('.pop [data-p="close"]').click();
    const focus = el.shadowRoot.activeElement?.dataset.k;
    $('[data-k="live"]').click();
    await frames();
    const h1 = parseFloat(el.style.minHeight);
    el.style.display = "block";
    el.style.width = "300px";
    await frames();
    const h2 = parseFloat(el.style.minHeight);
    const follows = h2 < h1 && Math.abs(h2 - ($(".pop").offsetHeight + 16)) < 1;
    el.style.width = "";
    const privacy = Object.keys(el._hass.states).find((id) => id.startsWith("switch.") && id.includes("privacy"));
    el.hass = { ...el._hass, states: { ...el._hass.states, [privacy]: { ...el._hass.states[privacy], state: "on" } } };
    await frames();
    return { focus, follows, privacy: !!privacy, closed: !$(".pop"), players: window.__players };
  });
  await page.close();
  assert.deepEqual(r, { focus: "live", follows: true, privacy: true, closed: true, players: 0 });
});

test("mini card live player: closed by Escape, a click outside, the page hidden and the full card", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    const open = async () => {
      $('[data-k="live"]').click();
      await frames();
    };
    await open();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    const escaped = !$(".pop");
    await open();
    $(".pop").click();
    const inside = !!$(".pop");
    document.body.click();
    const outside = !$(".pop");
    await open();
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
    const hidden = !$(".pop");
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    document.dispatchEvent(new Event("visibilitychange"));
    await frames();
    await open();
    $(".zoom").dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, detail: 1 }));
    await frames();
    // (the full card then plays its own video)
    return { escape: escaped, inside, outside, hidden, zoomed: !$(".pop") && !el._pop && el._zoomed };
  });
  await page.close();
  assert.deepEqual(r, { escape: true, inside: true, outside: true, hidden: true, zoomed: true });
});

test("mini card: a tap on the picture puts the video fullscreen, and out of it the card is compact again", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    // The Home Assistant app: no element fullscreen, the card's own instead
    Element.prototype.requestFullscreen = undefined;
    $(".mvid img").click();
    await frames();
    const vid = $(".vid");
    const rect = vid.getBoundingClientRect();
    const full = {
      zoomed: el._zoomed,
      full: el._full,
      pop: !!$(".pop"),
      // Above the page (the dashboard around the card cannot hold it), the picture letterboxed from the start
      raised: vid.matches(":popover-open"),
      covers: Math.round(rect.width) === innerWidth && Math.round(rect.height) === innerHeight,
      fit: $(".vs ha-camera-stream")?.fitMode,
    };
    await el._toggleFull(false);
    await frames();
    return { full, zoomed: el._zoomed, picture: !!$(".mvid img") };
  });
  await page.close();
  assert.deepEqual(r.full, { zoomed: true, full: true, pop: false, raised: true, covers: true, fit: "contain" }, "fullscreen, no live player");
  assert.deepEqual({ zoomed: r.zoomed, picture: r.picture }, { zoomed: false, picture: true });
});

test("a camera offering WebRTC plays it alone, its still as the poster, and keeps its session in and out of fullscreen", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    customElements.get("ha-web-rtc-player") ||
      customElements.define("ha-web-rtc-player", class extends HTMLElement {
        connectedCallback() { window.__rtc = (window.__rtc || 0) + 1; }
      });
    const ws = el._hass.callWS;
    const cam = el._hass.states["camera.nursery"];
    const states = { ...el._hass.states, "camera.nursery": { ...cam, attributes: { ...cam.attributes, supported_features: 2 } } };
    el.hass = { ...el._hass, states, callWS: async (msg) => (msg.type === "camera/capabilities" ? { frontend_stream_types: ["hls", "web_rtc"] } : ws(msg)) };
    await frames();
    Element.prototype.requestFullscreen = undefined;
    const players = window.__players || 0;
    $(".mvid img").click();
    await frames();
    const stream = $(".vs bm-camera-stream");
    const rtc = stream?.querySelector("ha-web-rtc-player");
    const full = { rtc: !!rtc, hls: !!stream?.querySelector("ha-camera-stream"), poster: !!rtc?.posterUrl, fit: rtc?.fitMode, sessions: window.__rtc };
    // Out of fullscreen from the expanded view: the same session, filling the card
    el._fromFolded = false;
    await el._toggleFull(false);
    await frames();
    const after = { same: $(".vs ha-web-rtc-player") === rtc, fit: rtc?.fitMode, sessions: window.__rtc };
    return { full, after, players: (window.__players || 0) - players };
  });
  await page.close();
  assert.deepEqual(r, {
    full: { rtc: true, hls: false, poster: true, fit: "contain", sessions: 1 },
    after: { same: true, fit: "cover", sessions: 1 },
    players: 0,
  });
});

test("a WebRTC that fails: HLS alone, then WebRTC tried behind it, which takes over once it plays (juju35/ha-security-panel#33)", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    for (const tag of ["ha-web-rtc-player", "ha-hls-player"]) customElements.get(tag) || customElements.define(tag, class extends HTMLElement {});
    const says = (el, hasVideo) => el.dispatchEvent(new CustomEvent("streams", { detail: { hasAudio: false, hasVideo }, bubbles: true, composed: true }));
    const s = document.createElement("bm-camera-stream");
    const tags = () => [...s.children].map((c) => c.localName).join();
    const cam = { entity_id: "camera.x", state: "idle", attributes: { supported_features: 2 } };
    s.hass = { callWS: async () => ({ frontend_stream_types: ["hls", "web_rtc"] }) };
    document.body.append(s);
    s.stateObj = cam;
    await window.frames();
    const out = [tags()];
    says(s.firstChild, false);
    out.push(tags());
    s.stateObj = undefined;
    out.push(tags());
    s.stateObj = cam;
    out.push(tags());
    // The minute gone by
    s._tryRtc();
    out.push(tags());
    says(s.lastChild, false);
    out.push(tags());
    s.muted = false;
    s._tryRtc();
    out.push(tags());
    s.muted = true;
    s._tryRtc();
    says(s.lastChild, true);
    out.push(tags());
    // Its HLS stops during a trial: HLS again, alone
    says(s.firstChild, false);
    s._tryRtc();
    out.push(tags());
    says(s.firstChild, false);
    out.push(tags());
    s.remove();
    return out;
  });
  await page.close();
  const [rtc, hls] = ["ha-web-rtc-player", "ha-hls-player"];
  assert.deepEqual(r, [rtc, hls, "", hls, `${hls},${rtc}`, hls, hls, rtc, `${hls},${rtc}`, hls]);
});

test("fullscreen: a double click opens it once; the video goes on while the page under it scrolls the card out", { skip }, async () => {
  const page = await harness.openServedPage(browser, { theme: "light", width: 400, script: mock.pageScript("calm") });
  const { hass, config } = mock.setup({ scene: "calm", theme: "light", config: { animations: false } });
  const r = await page.evaluate(
    async ({ hass, config, stub }) => {
      new Function(stub)();
      const wait = (ms) => new Promise((done) => setTimeout(done, ms));
      const el = document.createElement("baby-monitor-card");
      el.setConfig({ type: "custom:baby-monitor-card", ...config });
      el.hass = { ...hass, language: "en", locale: { language: "en" }, themes: {}, callService: async () => {}, callWS: window.__ws };
      document.getElementById("root").replaceChildren(el);
      await wait(200);
      const full = () => [!!el._full, !!document.fullscreenElement];
      const button = () => el.shadowRoot.querySelector('[data-v="full"]');
      const out = [];
      button().click();
      button().click();
      await wait(400);
      out.push(full());
      const player = el._player;
      const seen = (on) => {
        el._onScreen = on;
        el._setVisible();
      };
      seen(false);
      out.push(el._player === player);
      button().click();
      await wait(400);
      out.push(full(), el._player === player);
      await wait(3000);
      out.push(el._player);
      return out;
    },
    { hass, config, stub: STUB },
  );
  await page.close();
  assert.deepEqual(r, [[true, true], true, [false, false], true, null]);
});

test("the label of the picture: Live once the stream shows, Connecting before and when it drops (juju35/ha-camera#127)", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    const { _config } = el;
    const full = document.createElement("baby-monitor-card");
    full.setConfig({ ..._config, type: "custom:baby-monitor-card" });
    full.hass = el._hass;
    document.getElementById("root").replaceChildren(full);
    await frames();
    const label = () => full.shadowRoot.querySelector(".vtl .lt").textContent;
    const out = [label()];
    const player = full.shadowRoot.querySelector("ha-camera-stream");
    const video = document.createElement("video");
    Object.defineProperty(video, "readyState", { value: 4 });
    player.append(video);
    const says = async (target, type) => {
      target.dispatchEvent(new Event(type, { bubbles: type === "load", composed: true }));
      await frames();
      out.push(label());
    };
    await says(player, "load");
    await says(video, "emptied");
    await says(video, "playing");
    const same = full.shadowRoot.querySelector("ha-camera-stream") === player;
    // HD / SD: another stream, which connects in its turn
    const id = "select.nursery_stream_quality";
    const st = full._hass.states[id];
    full.hass = { ...full._hass, states: { ...full._hass.states, [id]: { ...st, state: st.attributes.options.find((o) => o !== st.state) } } };
    await frames();
    out.push(label());
    const other = full.shadowRoot.querySelector("ha-camera-stream");
    await says(other, "load");
    return { out, same, changed: other !== player, players: window.__players };
  });
  assert.deepEqual(r, { out: ["Connecting…", "Live", "Connecting…", "Live", "Connecting…", "Live"], same: true, changed: true, players: 1 });
  await page.close();
});

test("mini card live player: the stream drops, Connecting again until it plays", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    $('[data-k="live"]').click();
    await frames();
    const player = $(".pop ha-camera-stream");
    const video = document.createElement("video");
    Object.defineProperty(video, "readyState", { value: 4 });
    player.append(video);
    player.dispatchEvent(new Event("load", { bubbles: true, composed: true }));
    const out = [$(".pop").className];
    video.dispatchEvent(new Event("emptied"));
    out.push($(".pop").className);
    video.dispatchEvent(new Event("playing"));
    out.push($(".pop").className);
    return out;
  });
  assert.deepEqual(r, ["pop live", "pop connecting", "pop live"]);
  await page.close();
});

test("a sensor's last decimals leave the card as it is, full card and mini", { skip }, async () => {
  const page = await harness.openServedPage(browser, { theme: "light", width: 380, script: mock.pageScript("calm") });
  const { hass, config } = mock.setup({ scene: "calm", theme: "light", config: { animations: false } });
  for (const tag of ["baby-monitor-card", "baby-monitor-mini-card"]) {
    const out = await page.evaluate(
      async ({ tag, hass, config }) => {
        const el = document.createElement(tag);
        el.setConfig({ type: `custom:${tag}`, ...config });
        const update = (off, darkMode = false) => {
          const states = Object.fromEntries(
            Object.entries(hass.states).map(([id, st]) => [id, st.state !== "" && Number.isFinite(Number(st.state)) ? { ...st, state: String(Number(st.state) + off) } : st]),
          );
          el.hass = { ...hass, states, language: "en", locale: { language: "en" }, themes: { darkMode }, callService: async () => {}, callWS: window.__ws };
        };
        update(0);
        document.getElementById("root").replaceChildren(el);
        await new Promise((r) => setTimeout(r, 200));
        const inside = () => el.shadowRoot.querySelector(".banner");
        const [first, sig] = [inside(), el._sig];
        // A mark that no markup has: gone once the card is written again.
        first.setAttribute("data-was", "");
        update(1e-5);
        const out = { same: inside() === first && first.hasAttribute("data-was"), reached: el._sig !== sig };
        update(0, true);
        return { ...out, changed: inside() === first && !first.hasAttribute("data-was") };
      },
      { tag, hass, config },
    );
    assert.deepEqual(out, { same: true, reached: true, changed: true }, tag);
  }
  await page.close();
});

test("live_permission (ha-camera#200): no stream before a press, none without the permission, a new press once it is back", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    const $ = (q) => window.el.shadowRoot.querySelector(q);
    const config = { ...el._config, live_permission: "binary_sensor.live" };
    const set = async (state) => {
      const states = { ...el._hass.states };
      delete states["binary_sensor.live"];
      if (state) states["binary_sensor.live"] = { entity_id: "binary_sensor.live", state, attributes: {} };
      el.hass = { ...el._hass, states };
      await frames();
    };
    const start = async (tag) => {
      const full = document.createElement(tag);
      full.setConfig({ ...config, type: `custom:${tag}` });
      full.hass = el._hass;
      document.getElementById("root").replaceChildren(full);
      window.el = full;
      await set(null);
    };
    const full = () => [!!$(".vs > *"), $(".vph")?.textContent.trim() ?? null];
    const out = { full: [], mini: [] };
    await start("baby-monitor-card");
    for (const s of [null, "off", "unknown", "unavailable"]) {
      await set(s);
      el._act("live");
      await frames();
      out.full.push(full());
    }
    await set("on");
    out.full.push(full());
    $('[data-v="ask"]').click();
    await frames();
    out.full.push(full());
    await set("off");
    out.full.push(full());
    await set("on");
    out.full.push(full());
    await start("baby-monitor-mini-card");
    const mini = () => [!!$(".pop"), $(".mvid .lt")?.textContent ?? null, !!$('[data-k="live"]')];
    out.mini.push(mini());
    el._act("live");
    out.mini.push(mini());
    await set("on");
    out.mini.push(mini());
    $('[data-k="live"]').click();
    await frames();
    out.mini.push(mini());
    await set("unavailable");
    out.mini.push(mini());
    await set("on");
    out.mini.push(mini());
    return out;
  });
  const deny = [false, "Live view not allowed"];
  const ask = [false, "See live"];
  assert.deepEqual(r.full, [deny, deny, deny, deny, ask, [true, null], deny, ask]);
  assert.deepEqual(r.mini, [[false, "Live view not allowed", false], [false, "Live view not allowed", false], [false, "Live", true], [true, "Live", true], [false, "Live view not allowed", false], [false, "Live", true]]);
  await page.close();
});

test("live_ask_again (ha-camera#203): the page hidden closes the live view, which waits for a press", { skip }, async () => {
  const page = await mount();
  const r = await page.evaluate(async () => {
    const $ = (q) => window.el.shadowRoot.querySelector(q);
    const show = async (hidden) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event("visibilitychange"));
      await frames();
    };
    const start = async (tag) => {
      const card = document.createElement(tag);
      card.setConfig({ ...el._config, type: `custom:${tag}`, live_ask_again: true });
      card.hass = el._hass;
      document.getElementById("root").replaceChildren(card);
      window.el = card;
      await frames();
    };
    const full = () => [!!$(".vs > *"), $(".vph")?.textContent.trim() ?? null];
    const out = { full: [], mini: [] };
    await start("baby-monitor-card");
    out.full.push(full());
    el._onScreen = false;
    el._setVisible();
    el._onScreen = true;
    el._setVisible();
    await frames();
    out.full.push(full());
    await show(true);
    await show(false);
    out.full.push(full());
    $('[data-v="ask"]').click();
    await frames();
    out.full.push(full());
    await start("baby-monitor-mini-card");
    for (let i = 0; i < 2; i++) {
      $('[data-k="live"]').click();
      await frames();
      out.mini.push(!!$(".pop"));
      await show(true);
      await show(false);
      out.mini.push(!!$(".pop"));
    }
    return out;
  });
  assert.deepEqual(r, { full: [[true, null], [true, null], [false, "See live"], [true, null]], mini: [true, false, true, false] });
  await page.close();
});
