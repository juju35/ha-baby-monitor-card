// Recordings (juju35/ha-camera#151): the days and the hours read from the names, the folders looked into, the moment tapped.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const { bmRecDayOf, bmRecTimes, bmRecPath, bmRecConf, bmRecTapo, bmRecDays, bmRecClips, bmRecAt, bmRecSources, bmRecCopied, bmRecReady } = load();
const plain = (v) => JSON.parse(JSON.stringify(v));
const hms = (h, m, s = 0) => h * 3600 + m * 60 + s;

test("the day in a name, guessed or by its format", () => {
  for (const name of ["2026-12-23", "20261223", "2026_12_23", "2026/12/23", "cam_20261223101500.mp4", "23.12.2026", "Tuesday 23-12-2026"]) assert.equal(bmRecDayOf(name), "2026-12-23", name);
  for (const name of ["videos", "2026-13-40", "10-15-00", "1766484000"]) assert.equal(bmRecDayOf(name), null, name);
  assert.equal(bmRecDayOf("12-23-2026", "MM-DD-YYYY"), "2026-12-23");
});

test("the start and the end in a file's name, guessed or by its format", () => {
  const range = { start: hms(10, 15), end: hms(10, 16, 2) };
  for (const name of ["10-15-00_10-16-02.mp4", "10:15:00 - 10:16:02", "101500-101602.mp4", "2026-12-23_10-15-00_10-16-02.mkv", "20261223101500_20261223101602.mp4"]) assert.deepEqual(plain(bmRecTimes(name)), range, name);
  assert.deepEqual(plain(bmRecTimes("12:05:10 0:00:21")), { start: hms(12, 5, 10), end: hms(12, 5, 31) }, "a length");
  assert.deepEqual(plain(bmRecTimes("front 10h15.mp4")), { start: hms(10, 15), end: null });
  assert.deepEqual(plain(bmRecTimes("23-59-30_00-00-30.mp4")), { start: hms(23, 59, 30), end: 86400 + 30 }, "past midnight");
  assert.deepEqual(plain(bmRecTimes("cam7 10-15-00 to 10-16-02.mp4", "HH-MM-SS to HH-MM-SS")), range, "MM is the minutes after the hours");
  assert.equal(bmRecTimes("cover.mp4"), null);
});

test("a folder: a media-source address, or a path in the media folder", () => {
  for (const p of ["/media/tapo/living", "media/tapo/living/", "tapo/living", "local/tapo/living", "media-source://media_source/local/tapo/living"])
    assert.equal(bmRecPath(p), "media-source://media_source/local/tapo/living", p);
  assert.equal(bmRecConf(""), null);
  assert.deepEqual(plain(bmRecConf({ path: "tapo", file_format: "HH-mm" })), { path: "media-source://media_source/local/tapo", dayFormat: "", fileFormat: "HH-mm" });
});

// A media browser made of nested objects: a folder is an object, a file `true` (or its media class)
const media = (tree, asked = []) => ({
  asked,
  async callWS({ media_content_id: id }) {
    asked.push(id);
    const node = id.replace("root", "").split("/").filter(Boolean).reduce((n, k) => n?.[k], tree);
    if (!node) throw { code: "browse_media_failed", message: "Path does not exist." };
    return { children: Object.entries(node).map(([title, v]) => ({ title, media_content_id: `${id}/${title}`, can_expand: typeof v === "object", can_play: typeof v !== "object", media_class: v === "image" ? "image" : typeof v === "object" ? "directory" : "video" })) };
  },
});
const conf = { path: "root", dayFormat: "", fileFormat: "" };

test("a folder per day: only the camera's own folder is looked into to list them, the day's when it is shown", async () => {
  const hass = media({ "2026-12-22": { "10-15-00_10-16-02.mp4": true }, "2026-12-23": { "12-00-00_12-01-00.mp4": true, "08-00-00_08-00-30.mp4": true, "08-00-00.jpg": "image", "notes.txt": true } });
  const days = await bmRecDays(hass, conf);
  assert.deepEqual([...days.map((d) => d.day)], ["2026-12-23", "2026-12-22"]);
  assert.deepEqual(hass.asked, ["root"]);
  const clips = await bmRecClips(hass, conf, days[0]);
  assert.deepEqual([...clips.map((c) => [c.start, c.end].join())], [`${hms(8, 0)},${hms(8, 0, 30)}`, `${hms(12, 0)},${hms(12, 1)}`]);
  assert.equal(clips[0].image, "root/2026-12-23/08-00-00.jpg", "the picture saved with it");
});

test("year / month / day folders, a folder in between, files that say their day, hours in folders", async () => {
  const deep = await bmRecDays(media({ videos: { 2026: { 12: { 23: { "10-00-00.mp4": true } }, 11: { "07": {} } } } }), conf);
  assert.deepEqual([...deep.map((d) => d.day)], ["2026-12-23", "2026-11-07"]);
  const flat = media({ "2026-12-23_10-15-00.mp4": true, "2026-12-22_09-00-00.mp4": true });
  const days = await bmRecDays(flat, conf);
  assert.deepEqual([...days.map((d) => d.day)], ["2026-12-23", "2026-12-22"]);
  assert.equal((await bmRecClips(flat, conf, days[0]))[0].start, hms(10, 15));
  const hours = media({ "2026-12-23": { morning: { "10-00-00.mp4": true } } });
  assert.equal((await bmRecClips(hours, conf, (await bmRecDays(hours, conf))[0])).length, 1);
});

test("a folder that is not there says so; a huge tree is not walked whole", async () => {
  await assert.rejects(bmRecDays(media({}), { ...conf, path: "root/nope" }));
  const wide = media(Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`cam${i}`, {}])));
  await bmRecDays(wide, conf);
  assert.ok(wide.asked.length <= 60, String(wide.asked.length));
});

test("the moment tapped: in a recording, near a short one, else the next", () => {
  const clips = [{ id: "a", start: 100, end: 200 }, { id: "b", start: 1000, end: 1010 }];
  const at = (...args) => { const { clip, offset } = bmRecAt(clips, ...args); return `${clip.id}${offset}`; };
  assert.equal(at(150), "a50");
  assert.equal(at(1030, 60), "b0");
  assert.equal(at(500, 60), "b0");
  assert.equal(at(9000, 60), "b0");
  assert.equal(bmRecAt([], 5), null);
});

test("Tapo Cameras: a camera's own recordings are found once its media source lists it", async () => {
  const hass = {
    states: { "camera.living": { attributes: { friendly_name: "Living room" } } },
    entities: { "camera.living": { entity_id: "camera.living", platform: "tapo_cameras", device_id: "d" } },
    devices: { d: { primary_config_entry: "ENTRY" } },
    callWS: async () => ({ children: [{ media_content_id: "media-source://tapo_cameras/ENTRY" }] }),
  };
  assert.equal(bmRecTapo(hass, "camera.living").path, "media-source://tapo_cameras/ENTRY");
  const cams = [{ key: "camera.living", name: "Living room", recordings: bmRecTapo(hass, "camera.living") }];
  let told = 0;
  assert.equal(bmRecSources(hass, cams, () => told++).length, 0, "not known yet");
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(told, 1);
  assert.equal(bmRecSources(hass, cams, () => told++)[0].path, "media-source://tapo_cameras/ENTRY");
});

test("Tapo Cameras: a recording is given to the player once copied, asked for again when cut on the way", async () => {
  assert.ok(bmRecCopied("media-source://tapo_cameras/ENTRY/2026-12-22/1-2"));
  assert.ok(!bmRecCopied("media-source://media_source/local/a.mp4"));
  let answers = [];
  let asked = 0;
  globalThis.fetch = async (_url, { signal }) => {
    asked++;
    signal.throwIfAborted();
    const a = answers.shift();
    if (a === "cut") throw new TypeError("Load failed");
    return { ok: a < 300, status: a };
  };
  const ready = async (list, signal = new AbortController().signal) => {
    answers = [...list];
    asked = 0;
    await bmRecReady("/r.mp4", signal);
    return asked;
  };
  assert.equal(await ready([206]), 1);
  assert.equal(await ready(["cut", 504, 206]), 3, "the time limit of the browser, then of a proxy");
  await assert.rejects(ready([502, 206]), /502/, "the camera gave up: not asked again");
  assert.equal(asked, 1);
  await assert.rejects(ready(["cut", "cut", "cut", 206]));
  assert.equal(asked, 3);
  await assert.rejects(ready(["cut", 206], AbortSignal.abort()), "another one chosen meanwhile");
  assert.equal(asked, 1);
});

test("every text of the recordings exists in English, which the other languages follow", () => {
  const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const used = ["src/shared/recordings.js"].flatMap((file) => [...read(file).matchAll(/['"](rec_[a-z_]+)['"]/g)].map((m) => m[1]));
  const texts = read("src/shared/i18n/en.js");
  assert.ok(used.includes("rec_no_days"));
  assert.deepEqual([...new Set(used)].filter((key) => !new RegExp(`^\\s*${key}: `, "m").test(texts)), []);
});
