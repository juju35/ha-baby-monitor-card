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
