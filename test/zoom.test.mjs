// The zoom of the video in Chromium (needs `npm run build`; skipped without Chromium), juju35/ha-camera#145: double tap,
// drag, slow pinch, the single tap that still goes fullscreen, and what brings the whole picture back.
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

test("video zoom: double tap, drag, slow pinch, tap, badge", { skip: !browser && "no Chromium or no build" }, async () => {
  const page = await harness.openServedPage(browser, { theme: "light", width: 400, script: mock.pageScript("calm") });
  const { hass, config } = mock.setup({ scene: "calm", theme: "light", config: { animations: false } });
  await page.evaluate(
    ({ hass, config }) => {
      Element.prototype.requestFullscreen = undefined;
      const el = document.createElement("baby-monitor-card");
      el.setConfig({ type: "custom:baby-monitor-card", ...config });
      window.set = (states = {}) => {
        el.hass = { ...hass, states: { ...hass.states, ...states }, language: "en", locale: { language: "en" }, themes: { darkMode: false }, callService: async () => {}, callWS: window.__ws };
      };
      window.set();
      document.getElementById("root").appendChild(el);
      window.el = el;
      window.$ = (s) => el.shadowRoot.querySelector(s);
    },
    { hass, config },
  );
  await page.waitForTimeout(200);
  const zoom = () =>
    page.evaluate(() => {
      const [p, v] = [$(".vs"), $(".vid")].map((n) => n.getBoundingClientRect());
      const m = new DOMMatrix(getComputedStyle($(".vs")).transform);
      return {
        k: Math.round(m.a * 100) / 100,
        x: Math.round(m.e),
        covered: p.left <= v.left + 0.5 && p.right >= v.right - 0.5 && p.top <= v.top + 0.5 && p.bottom >= v.bottom - 0.5,
        badge: $(".unzoom").hidden ? "" : $(".unzoom").textContent,
        full: $(".vid").classList.contains("full"),
      };
    });
  const r = await page.evaluate(() => {
    const b = $(".vid").getBoundingClientRect();
    return { x: b.left, y: b.top, w: b.width, h: b.height };
  });
  const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
  const twice = async (x, y) => {
    await page.mouse.dblclick(x, y);
    await page.waitForTimeout(350);
  };
  // On the left edge: that edge stays at the edge
  await twice(r.x + 2, cy);
  let z = await zoom();
  assert.deepEqual([z.k, z.covered, z.badge, z.full], [2.5, true, "2.5×", false]);
  assert.ok(z.x > -10, String(z.x));
  // Dragged past the other edge: no gap, no fullscreen
  await page.mouse.move(r.x + r.w - 30, cy);
  await page.mouse.down();
  await page.mouse.move(r.x - 1000, cy, { steps: 30 });
  await page.mouse.up();
  await page.waitForTimeout(350);
  const moved = await zoom();
  assert.deepEqual([moved.k, moved.covered, moved.full], [2.5, true, false]);
  assert.ok(moved.x < z.x - 200, String(moved.x));
  // Drawn again by an update: the zoom stays
  await page.evaluate(() => {
    el._sig = null;
    window.set();
  });
  assert.deepEqual(await zoom(), moved);
  await page.evaluate(() => $(".unzoom").click());
  assert.deepEqual([(await zoom()).k, (await zoom()).badge], [1, ""]);
  // Two fingers, less than 1 % further apart at each move
  const fire = (type, id, x) =>
    page.evaluate(
      ([type, pointerId, clientX, clientY]) =>
        $(".vs").dispatchEvent(new PointerEvent(type, { pointerId, clientX, clientY, pointerType: "touch", isPrimary: pointerId === 11, bubbles: true, composed: true })),
      [type, id, x, cy],
    );
  await fire("pointerdown", 11, cx - 60);
  await fire("pointerdown", 12, cx + 60);
  for (let i = 1; i <= 60; i++) await fire("pointermove", 12, cx + 60 + i);
  await fire("pointerup", 12, cx + 120);
  await fire("pointerup", 11, cx - 60);
  assert.ok(Math.abs((await zoom()).k - 1.5) < 0.02, String((await zoom()).k));
  await page.evaluate(() => $(".unzoom").click());
  // One tap: fullscreen once no second one came; zoomed there too; a tap leaves
  await page.mouse.click(cx, cy);
  assert.equal((await zoom()).full, false);
  await page.waitForTimeout(400);
  assert.equal((await zoom()).full, true);
  await twice(400, 400);
  z = await zoom();
  assert.deepEqual([z.k, z.full, z.covered], [2.5, true, true]);
  await page.mouse.click(400, 400);
  await page.waitForTimeout(400);
  z = await zoom();
  assert.deepEqual([z.full, z.k], [false, 1]);
  await twice(cx, cy); // zoomed in the card
  // Pressed near the edge, let go outside: back over the picture, no button held, it does not follow the mouse
  await page.mouse.move(r.x + 3, cy);
  await page.mouse.down();
  await page.mouse.move(r.x - 12, cy);
  await page.mouse.up();
  const before = await zoom();
  await page.mouse.move(cx, cy);
  await page.mouse.move(cx + 80, cy + 20, { steps: 4 });
  assert.deepEqual(await zoom(), before);
  // A tap to leave fullscreen, then Escape before it counts: out, and not in again
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(400);
  z = await zoom();
  assert.deepEqual([z.full, z.k, z.badge], [true, 1, ""], "fullscreen from the zoomed picture: the whole one");
  await page.mouse.click(400, 400);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  assert.equal((await zoom()).full, false);
  // The camera gone: the whole picture when it comes back
  await page.evaluate(() => {
    const id = el._items.roles.camera;
    window.set({ [id]: { ...el._hass.states[id], state: "unavailable" } });
  });
  assert.equal((await zoom()).k, 1);
  await page.close();
});

test("fullscreen_quality, overlay_timeout and hide_overlay (juju35/ha-camera#148, #149)", { skip: !browser && "no Chromium or no build" }, async () => {
  const page = await harness.openServedPage(browser, { theme: "light", width: 400, script: mock.pageScript("calm") });
  const { hass, config } = mock.setup({ scene: "calm", theme: "light", config: { animations: false } });
  const quality = Object.keys(hass.states).find((id) => /^select\..*quality/.test(id)) ?? "select.test_quality";
  await page.evaluate(
    ({ hass, config, quality }) => {
      Element.prototype.requestFullscreen = undefined;
      window.calls = [];
      window.q = "sd";
      const el = document.createElement("baby-monitor-card");
      const base = { type: "custom:baby-monitor-card", ...config, entities: { ...config.entities, quality } };
      window.conf = (extra) => el.setConfig({ ...base, ...extra });
      conf({ overlay_timeout: 0.6 });
      window.set = () => {
        el.hass = {
          ...hass,
          states: { ...hass.states, [quality]: { entity_id: quality, state: q, attributes: { options: ["hd", "sd"] } } },
          language: "en", locale: { language: "en" }, themes: { darkMode: false }, callWS: window.__ws,
          callService: async (domain, service, data) => {
            if (domain === "select") calls.push(data.option);
            if (domain === "select") window.q = data.option;
          },
        };
      };
      set();
      document.getElementById("root").appendChild(el);
      window.el = el;
      window.$ = (s) => el.shadowRoot.querySelector(s);
    },
    { hass, config, quality },
  );
  const see = () => page.evaluate(() => ({ idle: $(".vid").hasAttribute("idle"), full: $(".vid").classList.contains("full"), calls: calls.join() }));
  const opacity = (s) => page.evaluate((s) => getComputedStyle($(s)).opacity, s);
  // HD for the time of the fullscreen by default, then back
  await page.evaluate(() => el._toggleFull(true).then(set));
  assert.deepEqual(await see(), { idle: false, full: true, calls: "hd" });
  // Faded there too; a finger's tap brings the controls back without leaving, a second one leaves
  await page.waitForTimeout(1100);
  assert.equal((await see()).idle, true);
  assert.equal(await opacity(".vtr"), "0");
  const tap = () =>
    page.evaluate(() => {
      const at = { clientX: 100, clientY: 300, bubbles: true, composed: true };
      const on = el.shadowRoot.elementFromPoint(100, 300);
      on.dispatchEvent(new PointerEvent("pointerdown", { ...at, pointerType: "touch", pointerId: 5, isPrimary: true }));
      on.dispatchEvent(new PointerEvent("pointerup", { ...at, pointerType: "touch", pointerId: 5, isPrimary: true }));
      on.dispatchEvent(new MouseEvent("click", { ...at, detail: 1 }));
    });
  await tap();
  await page.waitForTimeout(320);
  assert.deepEqual(await see(), { idle: false, full: true, calls: "hd" });
  await tap();
  await page.waitForTimeout(350);
  await page.evaluate(() => set());
  assert.deepEqual(await see(), { idle: false, full: false, calls: "hd,sd" });
  // Picked in fullscreen, without the option too: the one from before comes back; the header's switch stays
  await page.evaluate(async () => {
    calls.length = 0;
    await el._toggleFull(true);
    set();
    $('.vtl [data-quality="sd"]').click();
    set();
    await el._toggleFull(false);
    set();
    calls.push("|");
    conf({ fullscreen_quality: "same", overlay_timeout: 0.6 });
    await el._toggleFull(true);
    $('.vtl [data-quality="hd"]').click();
    set();
    await el._toggleFull(false);
    set();
    calls.push("|");
    $('.head [data-quality="hd"]').click();
    set();
    await el._toggleFull(true);
    await el._toggleFull(false);
    q = "sd";
    conf({ overlay_timeout: 0.6 });
    set();
  });
  assert.equal((await see()).calls, "hd,sd,sd,|,hd,sd,|,hd");
  // The card leaving the page while fullscreen: put back
  await page.evaluate(async () => {
    calls.length = 0;
    await el._toggleFull(true);
    set();
    el.remove();
  });
  assert.equal((await see()).calls, "hd,sd");
  // hide_overlay
  const bare = await page.evaluate(() => {
    document.getElementById("root").appendChild(el);
    conf({ hide_overlay: ["live", "sound", "pip", "details", "full", "ptz"] });
    set();
    return [$(".vtr").children.length, !!$(".lbl .rec"), !!$('[data-v="ptz"]')];
  });
  assert.deepEqual(bare, [0, false, false]);
  await page.waitForTimeout(800);
  assert.equal((await see()).idle, false);
  await page.close();
});

test("optical zoom: its bar with the pad, a slider when the camera tells its zoom, a stop at the release", { skip: !browser && "no Chromium or no build" }, async () => {
  const page = await harness.openServedPage(browser, { theme: "light", width: 400, script: mock.pageScript("calm") });
  const { hass, config } = mock.setup({ scene: "calm", theme: "light", config: { animations: false } });
  const r = await page.evaluate(
    async ({ hass, config }) => {
      const got = [];
      const el = document.createElement("baby-monitor-card");
      const $ = (s) => el.shadowRoot.querySelector(s);
      const set = (extra) => {
        const states = { ...hass.states };
        const entities = { ...hass.entities };
        for (const [id, [state, attributes = {}]] of Object.entries(extra)) {
          states[id] = { entity_id: id, state, attributes };
          entities[id] = { entity_id: id, device_id: "c840" };
        }
        el.hass = { ...hass, states, entities, themes: { darkMode: false }, callService: async (d, s, data) => got.push([d, s, data.entity_id, data.value]), callWS: window.__ws };
      };
      const press = async (n) => {
        n.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true, button: 0 }));
        window.dispatchEvent(new PointerEvent("pointerup"));
        // The card draws the updates held back during a press right after it
        await new Promise((done) => setTimeout(done, 5));
      };
      const conf = (c = {}) => el.setConfig({ type: "custom:baby-monitor-card", ...config, ...c });
      conf();
      const range = { min: 0, max: 30, step: 1 };
      set({ "number.nursery_digital_zoom": ["1"] });
      document.getElementById("root").appendChild(el);
      $('[data-v="ptz"]').click();
      const out = { digital: !!$(".lens") };
      // Arrows never pressed yet (unknown) can be pressed
      out.off = el.shadowRoot.querySelectorAll(".pa.dis").length;
      await press($(".pa.p-left"));
      const at = (v) => set({ "number.nursery_zoom": [v, range] });
      at("10");
      const input = $(".lens input");
      out.range = [input.min, input.max, input.value];
      await press($('.lz[data-dir="in"]'));
      await press($('.lz[data-dir="in"]'));
      out.asked = input.value;
      await new Promise((done) => setTimeout(done, 450));
      input.value = 25;
      input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      at("11"); // a report while the slider is held
      out.held = [$(".lens input") === input, input.value];
      input.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      at("25");
      out.reported = [input.value];
      // Let go where it started while a value is still awaited: that value holds
      await press($('.lz[data-dir="out"]'));
      input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      window.dispatchEvent(new PointerEvent("pointerup"));
      await new Promise((done) => setTimeout(done, 450));
      out.held.push(input.value);
      at("22");
      at("3");
      out.reported.push(input.value);
      // Dragged and let go where it started: no change event, the slider follows the camera again
      input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      window.dispatchEvent(new PointerEvent("pointerup"));
      await new Promise((done) => setTimeout(done, 5));
      at("7");
      out.reported.push(input.value);
      $(".lens").click();
      out.open = !!$(".lens");
      const buttons = { "button.nursery_ptz_zoom_in": ["unknown"], "button.nursery_ptz_zoom_out": ["unavailable"], "button.nursery_ptz_stop": ["unknown"] };
      set(buttons);
      out.slider = !!$(".lens input");
      await press($('.lz[data-dir="in"]'));
      await press($('.lz[data-dir="out"]'));
      conf({ hide_overlay: ["optical_zoom"] });
      set(buttons);
      out.hidden = [!!$(".pad"), !!$(".lens")];
      out.got = got;
      return out;
    },
    { hass, config },
  );
  assert.equal(r.digital, false);
  assert.equal(r.off, 0);
  assert.deepEqual(r.range, ["0", "30", "10"]);
  assert.equal(r.asked, "16");
  assert.deepEqual(r.held, [true, "25", "22"]);
  assert.deepEqual(r.reported, ["25", "3", "7"]);
  assert.equal(r.open, true);
  assert.equal(r.slider, false);
  assert.deepEqual(r.hidden, [true, false]);
  assert.deepEqual(r.got.map((c) => c.filter((x) => x != null)), [
    ["button", "press", "button.nursery_move_left"],
    ["number", "set_value", "number.nursery_zoom", 16],
    ["number", "set_value", "number.nursery_zoom", 25],
    ["number", "set_value", "number.nursery_zoom", 22],
    ["button", "press", "button.nursery_ptz_zoom_in"],
    ["button", "press", "button.nursery_ptz_stop"],
  ]);
  await page.close();
});

// The mock nursery's C840 with its telephoto lens, and a microphone, on an HTTPS page
const mountLenses = async (tag, options = {}, width = 400) => {
  const page = await harness.openServedPage(browser, { theme: "light", width, script: mock.pageScript("calm") });
  page.errors = [];
  page.on("pageerror", (err) => page.errors.push(err.message));
  const { hass, config } = mock.setup({ scene: "calm", theme: "light", lens: true, config: { animations: false } });
  await page.evaluate(
    async ({ hass, config, tag }) => {
      Element.prototype.requestFullscreen = undefined;
      Object.defineProperty(window, "isSecureContext", { value: true });
      window.mic = [];
      const stand = (name, more = class extends HTMLElement {}) => customElements.get(name) || customElements.define(name, more);
      stand("ha-camera-stream");
      stand("ha-web-rtc-player", class extends HTMLElement {
        microphoneState = "off";
        async toggleMicrophone() {
          this.microphoneState = this.microphoneState === "off" ? "on" : "off";
          mic.push(`${this.entityid}:${this.microphoneState}${this.muted ? ":muted" : ""}`);
          this.dispatchEvent(new CustomEvent("microphone-changed", { bubbles: true, composed: true }));
        }
      });
      for (const id of ["camera.nursery", "camera.nursery_telephoto"]) hass.states[id].attributes.supported_features = 2;
      const el = document.createElement(tag);
      el.setConfig({ type: `custom:${tag}`, ...config });
      window.asked = async (msg) => (msg.type === "camera/capabilities" ? { frontend_stream_types: ["web_rtc"], two_way_audio: true } : window.__ws(msg));
      el.hass = { ...hass, themes: { darkMode: false }, callService: async () => {}, callWS: asked };
      document.getElementById("root").appendChild(el);
      window.el = el;
      window.$ = (s) => el.shadowRoot.querySelector(s);
      window.later = (ms = 30) => new Promise((r) => setTimeout(r, ms));
      window.fire = (node, type, pointerId = 1) => node.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, button: 0, pointerId }));
      window.look = () => ({
        large: $("ha-web-rtc-player").entityid,
        inset: $(".inset").offsetWidth ? $(".lname").textContent : null,
        pill: $(".lpill").offsetWidth ? $(".lpill").title : null,
        full: $(".vid").classList.contains("full"),
      });
      await later();
    },
    { hass, config: { ...config, ...options }, tag },
  );
  return page;
};

test("dual lens camera: the telephoto lens a still picture over the wide one, swapped by a tap, folded by its button", { skip: !browser && "no Chromium or no build" }, async () => {
  let page = await mountLenses("baby-monitor-card");
  const look = () => page.evaluate(() => look());
  const first = { large: "camera.nursery", inset: "Tele", pill: null, full: false };
  assert.deepEqual(await look(), first);
  await page.locator(".inset").click();
  await page.waitForTimeout(400);
  assert.deepEqual(await look(), { ...first, large: "camera.nursery_telephoto", inset: "Wide" });
  await page.evaluate(() => el._toggleFull(true));
  await page.locator(".inset").click();
  await page.waitForTimeout(100);
  assert.deepEqual(await look(), { ...first, full: true });
  await page.locator(".lfold").click();
  assert.deepEqual(await look(), { ...first, inset: null, pill: "Show Tele", full: true });
  assert.equal(await page.evaluate(() => el._lens2._timer), null, "no picture asked");
  await page.locator(".lpill").click();
  assert.equal((await look()).inset, "Tele");
  await page.evaluate(() => el.remove());
  assert.equal(await page.evaluate(() => el._lens2._timer), null);
  assert.deepEqual(page.errors, []);
  await page.close();
  // Too narrow for the picture: its button alone, a tap swaps
  page = await mountLenses("baby-monitor-card", {}, 320);
  assert.deepEqual(await look(), { ...first, inset: null, pill: "Show Tele" });
  await page.locator(".lpill").click();
  await page.waitForTimeout(100);
  assert.equal((await look()).large, "camera.nursery_telephoto");
  // The compact card has no button for it: the first lens there, whatever the choice kept
  const compact = await page.evaluate(() => {
    const mini = document.createElement("baby-monitor-mini-card");
    mini.setConfig({ ...el._config, type: "custom:baby-monitor-mini-card" });
    mini.hass = el._hass;
    el.after(mini);
    return [mini._items.roles.camera, el._items.roles.camera];
  });
  assert.deepEqual(compact, ["camera.nursery", "camera.nursery_telephoto"]);
  await page.close();
  page = await mountLenses("baby-monitor-card", { second_lens: false });
  assert.equal(await page.evaluate(() => !!$(".lens2")), false);
  await page.close();
});

test("hold to talk: on the video, in fullscreen and in the mini card's live player, only while the button is held", { skip: !browser && "no Chromium or no build" }, async () => {
  let page = await mountLenses("baby-monitor-card");
  const r = await page.evaluate(async () => {
    const talk = () => $('[data-v="talk"]');
    fire(talk(), "pointerdown", 1);
    await later();
    const out = [talk().classList.contains("on"), $("ha-web-rtc-player").muted];
    // An update while it is held, then another finger let go
    el.hass = { ...el._hass };
    fire(window, "pointerup", 2);
    out.push(el._talk.held);
    fire(window, "pointerup", 1);
    await later();
    out.push(el._talk.held, talk().classList.contains("on"), $(".vid").classList.contains("full"));
    await el._toggleFull(true);
    fire($('.vfb [data-v="talk"]'), "pointerdown", 1);
    await later();
    out.push(el._talk.held);
    // The lenses swapped while it is held: closed
    const stream = el._talk;
    await el._swapLens();
    out.push(stream.held);
    return out;
  });
  assert.deepEqual(r, [true, false, true, false, false, false, true, false]);
  assert.deepEqual(await page.evaluate(() => mic), ["camera.nursery:on", "camera.nursery:off", "camera.nursery:on", "camera.nursery:off"]);
  assert.deepEqual(page.errors, []);
  await page.close();
  page = await mountLenses("baby-monitor-card", { hide_overlay: ["talk"] });
  assert.equal(await page.evaluate(() => !!$('[data-v="talk"]')), false);
  await page.close();
  page = await mountLenses("baby-monitor-mini-card");
  const mini = await page.evaluate(async () => {
    $('[data-k="live"]').click();
    await later(60);
    $("ha-web-rtc-player").dispatchEvent(new Event("load", { bubbles: true, composed: true }));
    const b = $('[data-p="talk"]');
    const out = [b.hidden, getComputedStyle(b).display !== "none"];
    fire(b, "pointerdown", 1);
    await later();
    out.push(b.classList.contains("on"), $("ha-web-rtc-player").muted);
    $('[data-p="close"]').click();
    return out;
  });
  assert.deepEqual(mini, [false, true, true, false]);
  assert.deepEqual(await page.evaluate(() => mic), ["camera.nursery:on", "camera.nursery:off"]);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("mini card: folded then opened again, the second lens is over the new video", { skip: !browser && "no Chromium or no build" }, async () => {
  const page = await mountLenses("baby-monitor-mini-card");
  const zoom = () =>
    page.evaluate(async () => {
      $(".zoom").click();
      await later(60);
      return $(".vid .inset")?.offsetWidth > 0;
    });
  assert.deepEqual([await zoom(), await zoom(), await zoom()], [true, false, true]);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("the lenses are read once per registry; drawn again, the second one's words are not written again", { skip: !browser && "no Chromium or no build" }, async () => {
  const page = await mountLenses("baby-monitor-card");
  const r = await page.evaluate(async () => {
    let reads = 0;
    const { hass } = { hass: el._hass };
    const entities = new Proxy({ ...hass.entities }, { ownKeys: (t) => (reads++, Reflect.ownKeys(t)) });
    el.hass = { ...hass, entities };
    const first = reads;
    for (let i = 0; i < 10; i++) el.hass = { ...hass, entities, states: { ...hass.states } };
    const again = (reads - first) / 10;
    let writes = 0;
    new MutationObserver((l) => (writes += l.length)).observe($(".lens2"), { subtree: true, childList: true, characterData: true, attributeFilter: ["title"] });
    for (let i = 0; i < 3; i++) {
      el._sig = null;
      el._render();
    }
    await later();
    return { again, writes };
  });
  assert.ok(r.again <= 1, `the whole registry read ${r.again} times per state`);
  assert.equal(r.writes, 0);
  await page.close();
});

test("out of fullscreen, the page is where it was", { skip: !browser && "no Chromium or no build" }, async () => {
  const page = await mountLenses("baby-monitor-card");
  const r = await page.evaluate(async () => {
    // Safari puts nothing back by itself
    document.scrollingElement.style.overflowAnchor = "none";
    document.body.insertAdjacentHTML("afterbegin", '<div style="height:2000px"></div>');
    scrollTo(0, 1e6);
    const y = [scrollY];
    for (const on of [true, false]) {
      await el._toggleFull(on);
      await later(60);
      y.push(scrollY);
    }
    return y;
  });
  assert.ok(r[1] < r[0], "the page closed up");
  assert.equal(r[2], r[0]);
  await page.close();
});
