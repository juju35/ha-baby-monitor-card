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
