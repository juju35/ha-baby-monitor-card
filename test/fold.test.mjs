// The mini card among the cards of a page that gives its header to one button (--fold-…, as House Card does): a press
// anywhere on the header goes from the compact view to the full card and back. `fold: false`: the full card from the start.
// Needs `npm run build`; skipped without Chromium.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, test } from "node:test";

let harness;
let mock;
try {
  harness = await import("../scripts/screenshots/harness.mjs");
  mock = await import("../scripts/screenshots/mock.mjs");
} catch {}
const browser = existsSync(new URL("../dist/ha-baby-monitor-card.js", import.meta.url)) ? await harness?.launch().catch(() => null) : null;
after(() => browser?.close());

for (const illustration of [false, true]) {
  test(`the whole header opens the full card and closes it (illustration: ${illustration})`, { skip: !browser && "no Chromium or no build" }, async () => {
    const page = await harness.openServedPage(browser, { theme: "light", width: 440, script: mock.pageScript("calm") });
    const show = (more) => page.evaluate(async ({ hass, config }) => {
      window.el = document.createElement("baby-monitor-mini-card");
      el.setConfig({ type: "custom:baby-monitor-mini-card", ...config });
      el.hass = { ...hass, language: "en", locale: { language: "en" }, themes: { darkMode: false }, callService: async () => {}, callWS: window.__ws };
      for (const [k, v] of Object.entries({ position: "static", area: "0", corner: "0", wide: "100%", chevron: "block", arrows: "none" })) el.style.setProperty(`--fold-${k}`, v);
      document.getElementById("root").replaceChildren(el);
      await new Promise((r) => setTimeout(r, 200));
    }, mock.setup({ scene: "calm", theme: "light", config: { animations: false, illustration, ...more } }));
    const now = () => page.evaluate(() => [!!el.shadowRoot.querySelector(".mvid"), !!el.shadowRoot.querySelector(".tiles"), el.shadowRoot.querySelector(".zoom").getAttribute("aria-expanded")]);
    const press = async () => {
      const box = await page.locator(".title").boundingBox();
      await page.mouse.click(box.x + 4, box.y + box.height / 2);
      await page.waitForTimeout(100);
    };
    await show({});
    assert.deepEqual(await now(), [true, false, "false"]);
    assert.equal(await page.locator(".ground.rib span").count() > 0, true, "the sound of the last hour, with its picture or not");
    await press();
    assert.deepEqual(await now(), [false, true, "true"]);
    await press();
    assert.deepEqual(await now(), [true, false, "false"]);
    // Low in the page, it does not move
    await page.setViewportSize({ width: 440, height: 600 });
    await page.evaluate(() => {
      document.getElementById("root").style.paddingTop = "900px";
      scrollTo(0, 99999);
    });
    const top = await page.evaluate(() => scrollY);
    assert.ok(top > 0);
    await page.evaluate(() => el.shadowRoot.querySelector(".zoom").click());
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => scrollY), top);
    assert.equal(await page.evaluate(() => el.style.minHeight), "");
    await show({ fold: false });
    await page.mouse.click(2, 2);
    assert.deepEqual(await now(), [false, true, "true"]);
    await page.close();
  });
}
