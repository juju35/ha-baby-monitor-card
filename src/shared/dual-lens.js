// ── Dual lens cameras (ha-camera's) ──────────────────────────────────────────
// Two lenses of one camera (Tapo's C840, Reolink's Duo, TrackMix…), each with its camera entity: one large and live, the
// other one a small still picture over it. Home Assistant 2026.12 gives each lens of a Reolink camera a child device;
// before, and with Tapo Cameras, the lenses share the camera's device and their entity ids or keys tell them apart.
import { rcT } from "./helpers.js";

const bmParent = (hass, device) => hass.devices?.[device]?.parent_device_id || null;
// A device, the lenses that are its child devices, and the camera it is a lens of
export const bmDeviceFamily = (hass, device) => {
  const parent = bmParent(hass, device);
  const children = Object.keys(hass.devices ?? {}).filter((d) => bmParent(hass, d) === device);
  return [device, ...children, ...(parent ? [parent] : [])];
};

// The cameras of the registry and what is known of their lenses, read once until the registry changes: asked at every
// state of the home
const bmLensIndex = new WeakMap();
const bmLenses = (hass) => {
  let index = bmLensIndex.get(hass.entities);
  if (!index || index.devices !== hass.devices) {
    index = { devices: hass.devices, cameras: Object.values(hass.entities).filter((e) => e.entity_id.startsWith("camera.") && !e.hidden), lens: new Map() };
    bmLensIndex.set(hass.entities, index);
  }
  return index;
};

// Which lens a camera entity is: { group: the camera's device, n, kind: wide | tele | null, name }, null for an ordinary one
export const bmLensOf = (hass, id) => {
  if (!hass?.entities) return null;
  const { lens } = bmLenses(hass);
  if (!lens.has(id)) lens.set(id, bmReadLens(hass, id));
  return lens.get(id);
};
const bmReadLens = (hass, id) => {
  const entry = hass?.entities?.[id];
  const device = entry?.device_id;
  if (!device || !id.startsWith("camera.")) return null;
  const dev = hass.devices?.[device];
  const parent = bmParent(hass, device);
  const nth = parent && (dev.identifiers ?? []).map((i) => /_lens(\d+)$/.exec(String(i[1]))).find(Boolean);
  if (nth) {
    const text = `${id} ${dev.name ?? ""}`;
    const kind = /wide/i.test(text) ? "wide" : /tele|track/i.test(text) ? "tele" : null;
    const whole = hass.devices[parent]?.name ?? "";
    // Neither word in it: Home Assistant's own name of the lens, in the user's language
    return { group: parent, n: Number(nth[1]), kind, name: kind ? "" : (dev.name_by_user || dev.name || "").replace(whole, "").trim() };
  }
  const own = /_lens_(\d+)(_|$)/.exec(id);
  if (own) return { group: device, n: Number(own[1]), kind: null, name: "" };
  // Named in the user's language, the key alone tells it (Reolink: main_lens_1)
  const keyed = /_lens_(\d+)(_|$)/.exec(entry.translation_key ?? "");
  if (keyed) return { group: device, n: Number(keyed[1]), kind: null, name: "" };
  // A telephoto camera beside the camera's own: Tapo Cameras (telephoto), Reolink's streams (telephoto_*, autotrack_* before)
  if (!["reolink", "tapo_cameras"].includes(entry.platform)) return null;
  const tele = (e) => /^(telephoto|autotrack)(_|$)/.test(hass.entities[e]?.translation_key ?? "");
  if (tele(id)) return { group: device, n: 1, kind: "tele", name: "" };
  const beside = bmLenses(hass).cameras.some((e) => e.device_id === device && tele(e.entity_id));
  return beside ? { group: device, n: 0, kind: "wide", name: "" } : null;
};

// The camera entity of the other lens: of the same stream (Clear, Fluent) when it has it, else its first one
export const bmOtherLens = (hass, id) => {
  const lens = bmLensOf(hass, id);
  if (!lens) return null;
  // Its stream, by its key (Reolink: main, ext, sub), else by its entity id
  const stream = (e) => {
    const key = /(?:^|_)(main|ext|sub)(?:_|$)/.exec(hass.entities[e]?.translation_key ?? "")?.[1];
    return key ?? { clear: "main", balanced: "ext", fluent: "sub" }[/_(clear|balanced|fluent)(_|$)/.exec(e)?.[1]];
  };
  const others = bmLenses(hass)
    .cameras.filter((e) => !/snapshot/.test(`${e.entity_id} ${e.translation_key ?? ""}`) && hass.states[e.entity_id])
    .map((e) => ({ id: e.entity_id, lens: bmLensOf(hass, e.entity_id) }))
    .filter((e) => e.lens?.group === lens.group && e.lens.n !== lens.n);
  const n = Math.min(...others.map((e) => e.lens.n));
  const same = others.filter((e) => e.lens.n === n);
  return (same.find((e) => stream(e.id) === stream(id)) ?? same[0])?.id ?? null;
};

// What is said of a lens; `n`: the first or the second one
export const bmLensName = (i18n, lang, hass, id, n) => {
  const lens = bmLensOf(hass, id);
  if (lens?.kind) return rcT(i18n, lang, `lens_${lens.kind}`);
  return lens?.name || rcT(i18n, lang, "lens_nth", { n });
};

// ── What this browser shows of each camera: { swap, fold } by its first lens ──
const BM_LENS_KEY = "baby-monitor-card-lenses";
let bmLensKept = null;
export const bmLensView = (id, change) => {
  if (!bmLensKept) {
    try {
      bmLensKept = JSON.parse(localStorage.getItem(BM_LENS_KEY)) ?? {};
    } catch {
      bmLensKept = {};
    }
  }
  if (change) {
    bmLensKept[id] = { ...bmLensKept[id], ...change };
    try {
      localStorage.setItem(BM_LENS_KEY, JSON.stringify(bmLensKept));
    } catch {
      // No storage: until the page reloads
    }
  }
  return bmLensKept[id] ?? {};
};

// Under this width, the video has no room for the small picture: its button alone (the same width in the stylesheet)
export const BM_LENS_ROOM = 340;
const BM_LENS_HOLD_MS = 500;

// The second lens over the video: a still picture, taken again every `every` ms while it shows, a button that folds it
// and the pill that is left then.
export class BmLensInset {
  // `on`: { swap(), fold(folded), url(at) }
  constructor(vid, on, every) {
    this._vid = vid;
    this._on = on;
    this._every = every;
    this.el = document.createElement("div");
    this.el.className = "lens2";
    this.el.hidden = true;
    this.el.innerHTML =
      '<button class="inset" data-v="lens_swap"><img alt="" draggable="false"><ha-icon icon="mdi:cctv-off"></ha-icon><span class="lname"></span></button>' +
      '<button class="gl vb lfold" data-v="lens_fold"><ha-icon icon="mdi:minus"></ha-icon></button>' +
      '<button class="gl lpill" data-v="lens_open"><ha-icon icon="mdi:camera-switch-outline"></ha-icon><span></span></button>';
    this._img = this.el.querySelector("img");
    for (const type of ["load", "error"]) this._img.addEventListener(type, () => this.el.classList.toggle("ko", type === "error"));
  }

  // `name`: the small lens' (none: no second lens); `say(key, vars)`: the words
  render(name, folded, say) {
    this.el.hidden = !name;
    if (!name) return;
    this.el.classList.toggle("folded", !!folded);
    const words = ["lens_swap", "lens_fold", "lens_open"].map((key) => say(key, { l: name }));
    // Drawn again with the same words: nothing is written
    if (this._said === words.join("|")) return;
    this._said = words.join("|");
    this.el.querySelector(".lname").textContent = name;
    this.el.querySelector(".lpill > span").textContent = name;
    for (const [i, cls] of ["inset", "lfold", "lpill"].entries()) {
      const b = this.el.querySelector(`.${cls}`);
      b.title = words[i];
      b.setAttribute("aria-label", b.title);
    }
  }

  // Taken again when it is time; `on`: the video is on screen. Folded, or without room, nothing is asked.
  sync(on) {
    this._shown = on;
    if (!on || !(this._img.parentElement.offsetWidth > 0)) {
      clearInterval(this._timer);
      this._timer = null;
      this._at = null;
      return;
    }
    this._at ??= Date.now();
    this._timer ??= setInterval(() => {
      // The last one is still on its way (a slow camera)
      if (!this._img.complete) return;
      this._at = Date.now();
      this.sync(this._vid.isConnected);
    }, this._every);
    const url = this._on.url(this._at);
    this.el.classList.toggle("off", !url);
    if (url && this._img.getAttribute("src") !== url) this._img.setAttribute("src", url);
  }

  // A new width: room for the picture, or no longer
  resized() {
    if (this._shown) this.sync(true);
  }

  stop() {
    this.sync(false);
    clearTimeout(this._hold);
  }

  // The pill held: the lenses swap without opening it
  press() {
    this._held = false;
    const abort = new AbortController();
    const end = () => {
      abort.abort();
      clearTimeout(this._hold);
    };
    this._hold = setTimeout(() => {
      this._held = true;
      this._on.swap();
    }, BM_LENS_HOLD_MS);
    for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, end, { signal: abort.signal, capture: true });
  }

  // A tap on the pill: the small picture again, or the other lens where there is no room for it
  open() {
    if (this._held) this._held = false;
    else if (this._vid.clientWidth < BM_LENS_ROOM) this._on.swap();
    else this._on.fold(false);
  }
}
