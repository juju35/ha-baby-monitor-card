/**
 * baby-monitor-card / baby-monitor-mini-card: a baby monitor of any integration on one card. The nursery drawn in the
 * header (the baby on the monitor, in its crib, in a bassinet or close up, the night light, the sound waves), the live video, the room's climate against its ideal
 * range, the sound of the last hour as a ribbon, the actions (night light, lullaby, mute) and the night so far.
 * https://github.com/juju35/ha-baby-monitor-card
 */

// How often the history behind the sound ribbon and the night is fetched again (ms), besides each change of the
// crying, sound and sleep sensors.
const BM_REFRESH = 60 * 1000;
// One loop of the calm scene's animations (s): z's float up, the lights and the waves pulse.
const BM_LOOP = 6;
// Status → level (colour of the pill and of the badge).
const BM_LEVEL = { offline: "off", face: "alert", leave: "alert", fence: "alert", crying: "alert", privacy: "off", noise: "warn", calm: "ok" };
const BM_PILL_ICON = {
  offline: "mdi:wifi-off",
  face: "mdi:alert",
  leave: "mdi:exit-run",
  fence: "mdi:fence",
  crying: "mdi:volume-high",
  privacy: "mdi:eye-off",
  noise: "mdi:volume-medium",
  calm: "mdi:weather-night",
};
const BM_DET_ICON = { det_cry: "mdi:baby-face-outline", det_face: "mdi:emoticon-sick-outline", det_sleep: "mdi:sleep", det_leave: "mdi:exit-run", det_fence: "mdi:fence" };
const BM_RIBBON = { 1: "#5dcaa5", 2: "#ef9f27", 3: "#e24b4a" };
// Pan / tilt: an arrow held repeats a step every BM_PTZ_REPEAT_MS after BM_PTZ_HOLD_MS (the moves of ha-camera).
const BM_PTZ_DIRS = ["up", "left", "right", "down"];
const BM_PTZ_ICON = { up: "mdi:chevron-up", left: "mdi:chevron-left", right: "mdi:chevron-right", down: "mdi:chevron-down" };
const BM_PTZ_HOLD_MS = 500;
const BM_PTZ_REPEAT_MS = 350;
// Optical zoom: how long the level asked for shows before the camera reports it.
const BM_LENS_WAIT_MS = 8000;
// …and how long a new reading of it, asked for then, may take to come in.
const BM_LENS_READ_MS = 1000;
// − and + on a number: sent once they rest this long, longer than BM_PTZ_REPEAT_MS so that a button held sends its end
// alone (Reolink takes 3 seconds and more over each value).
const BM_LENS_SEND_MS = 400;
// What `hide_overlay` may leave out of the video
const BM_OVERLAY = ["live", "quality", "sound", "pip", "details", "full", "ptz", "optical_zoom", "preset", "talk", "light", "track", "siren"];
// Out of fullscreen with the card out of the screen: the stream stops after this long (ms).
const BM_BACK_MS = 3000;
// The camera's still, when the video is not live: fetched again this often (ms).
const BM_STILL_MS = 10 * 1000;

// The <video> (or <img>) of Home Assistant's player, through its shadow roots (picture in picture).
const bmFindMedia = (root, selector) => {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (!node) continue;
    const found = node.querySelector?.(selector);
    if (found) return found;
    if (node.shadowRoot) stack.push(node.shadowRoot);
    for (const el of node.querySelectorAll?.("*") ?? []) if (el.shadowRoot) stack.push(el.shadowRoot);
  }
  return null;
};
const bmMedia = (player) => bmFindMedia(player, "video") || bmFindMedia(player, "img");

// Home Assistant's live player (WebRTC through go2rtc, HLS or MJPEG, whichever the camera offers) ships with the
// picture cards, loaded on demand: building one loads it.
let bmStreamLoad = null;
const bmLoadStream = (entity) => {
  if (customElements.get("ha-camera-stream")) return Promise.resolve();
  bmStreamLoad ??= (async () => {
    const helpers = await window.loadCardHelpers?.();
    if (!helpers) throw new Error("loadCardHelpers unavailable");
    helpers.createCardElement({ type: "picture-entity", entity, camera_view: "live" });
    await customElements.whenDefined("ha-camera-stream");
  })().catch((err) => {
    bmStreamLoad = null;
    throw err;
  });
  return bmStreamLoad;
};

// ── Frigate (as on ha-camera) ──
// The `frigate:` options. player: auto (Home Assistant's player, which the Frigate integration already connects to
// Frigate's go2rtc; Frigate's own sub-stream, sd_stream, for SD), frigate (always Frigate's go2rtc, through the
// integration's proxy) or home_assistant (never). instance: the Frigate client id, else the camera's own.
const BM_FRIGATE_DEFAULTS = { player: "auto", sd_stream: "{camera}_sub", instance: "" };
const BM_PLAYERS = ["auto", "frigate", "home_assistant"];
// The streams of a Frigate camera played straight from Frigate: { path, hd, sd }, a null one by Home Assistant's player.
// Null for the other cameras.
const bmFrigate = (hass, id, config) => {
  if (!bmIsFrigate(hass, id)) return null;
  const at = hass.states?.[id]?.attributes ?? {};
  const fc = { ...BM_FRIGATE_DEFAULTS, ...config?.frigate };
  if (fc.player === "home_assistant") return null;
  const name = at.camera_name || id.replace(/^camera\./, "");
  return {
    path: `/api/frigate/${encodeURIComponent(fc.instance || at.client_id || "frigate")}/webrtc/api/ws`,
    hd: fc.player === "frigate" ? name : null,
    sd: fc.sd_stream ? String(fc.sd_stream).replace("{camera}", name) : null,
  };
};
// What BmCameraStream plays from Frigate, or null: Home Assistant's player.
const bmFrigateSource = (frigate, sd) => {
  const stream = (sd && frigate?.sd) || frigate?.hd;
  return stream ? { key: `${frigate.path}?src=${stream}`, path: frigate.path, stream } : null;
};
// The HD / SD choice of this browser, for the Frigate cameras (the others keep it in their own select)
const BM_QUALITY_KEY = "baby-monitor-card-quality";

// A Frigate camera's stream straight from Frigate's go2rtc: WebRTC negotiated over go2rtc's WebSocket, through the
// Frigate integration's proxy, on a path signed by Home Assistant (a browser WebSocket carries no token). A session
// that brings no picture within BM_FRIGATE_TIMEOUT_MS says so (bm-frigate-failed): Home Assistant's player instead.
const BM_FRIGATE_TIMEOUT_MS = 15000;
// The sources that brought no picture → when, left out for BM_FRIGATE_FORGET_MS, then until the stream starts again: the
// player that took over is never cut to try Frigate once more
const BM_FRIGATE_FORGET_MS = 300000;
const bmFrigateFailed = new Map();
const bmFrigateForget = () => {
  for (const [key, at] of bmFrigateFailed) if (Date.now() - at > BM_FRIGATE_FORGET_MS) bmFrigateFailed.delete(key);
};
class BmFrigatePlayer extends HTMLElement {
  static elementProperties = new Map([["hass", {}]]);

  constructor() {
    super();
    this._video = document.createElement("video");
    this._video.muted = true;
    this._video.autoplay = true;
    this._video.playsInline = true;
    this._video.setAttribute("playsinline", "");
    this._video.style.cssText = "display: block; width: 100%; height: 100%; max-height: var(--video-max-height, none);";
    this._video.addEventListener("loadeddata", () => this._loaded());
    this._run = 0;
    this._apply();
  }

  get hass() {
    return this._hass;
  }
  set hass(v) {
    this._hass = v;
    if (this.isConnected && !this._pc && !this._starting && !this._failed) this._start();
  }
  get source() {
    return this._source;
  }
  set source(v) {
    this._source = v;
  }
  get muted() {
    return this._video.muted;
  }
  set muted(v) {
    this._video.muted = !!v;
  }
  set posterUrl(v) {
    if (v) this._video.poster = v;
  }
  get updateComplete() {
    return Promise.resolve(true);
  }

  get fitMode() {
    return this._fit;
  }
  set fitMode(v) {
    this._fit = v;
    this._apply();
  }

  _apply() {
    this._video.style.objectFit = this._fit || "contain";
  }

  connectedCallback() {
    if (!this._video.isConnected) this.append(this._video);
    this._start();
  }

  disconnectedCallback() {
    this._close();
  }

  _close() {
    this._run++;
    // A session given up while its path was being signed: the next one may start
    this._starting = false;
    clearTimeout(this._timer);
    this._timer = null;
    if (this._ws) {
      this._ws.onopen = this._ws.onmessage = this._ws.onerror = this._ws.onclose = null;
      try {
        this._ws.close();
      } catch (_e) {
        // already closed
      }
    }
    this._ws = null;
    this._pc?.close();
    this._pc = null;
    this._video.srcObject = null;
    // Put back on the page, its picture is waited for again: _loaded() then stops the new timer
    this._shown = false;
  }

  _fail() {
    if (this._failed) return;
    this._failed = true;
    this._close();
    this.dispatchEvent(new Event("bm-frigate-failed", { bubbles: true }));
  }

  _loaded() {
    if (this._shown) return;
    this._shown = true;
    clearTimeout(this._timer);
    const media = this._video.srcObject;
    this.dispatchEvent(new Event("load", { bubbles: true, composed: true }));
    this.dispatchEvent(
      new CustomEvent("streams", {
        detail: { hasAudio: !!media?.getAudioTracks?.().length, hasVideo: true },
        bubbles: true,
        composed: true,
      }),
    );
  }

  async _start() {
    const src = this._source;
    if (!this._hass?.callWS || !src || this._pc || this._starting || this._failed || !this.isConnected) return;
    if (typeof RTCPeerConnection !== "function" || typeof WebSocket !== "function") {
      this._fail();
      return;
    }
    this._starting = true;
    const run = ++this._run;
    // An answer that comes late, for a session closed since (moved in the page), says nothing of the new one
    const fail = () => run === this._run && this._fail();
    this._timer = setTimeout(fail, BM_FRIGATE_TIMEOUT_MS);
    try {
      const { path } = await this._hass.callWS({
        type: "auth/sign_path",
        path: `${src.path}?src=${encodeURIComponent(src.stream)}`,
        expires: 300,
      });
      if (run !== this._run) return;
      const http = this._hass.hassUrl ? this._hass.hassUrl(path) : new URL(path, location.href).href;
      const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
      this._pc = pc;
      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });
      const media = new MediaStream();
      pc.ontrack = (ev) => {
        media.addTrack(ev.track);
        if (this._video.srcObject !== media) this._video.srcObject = media;
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") fail();
      };
      const ws = new WebSocket(http.replace(/^http/, "ws"));
      this._ws = ws;
      const send = (type, value) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type, value }));
      };
      pc.onicecandidate = (ev) => send("webrtc/candidate", ev.candidate ? ev.candidate.candidate : "");
      ws.onopen = async () => {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          send("webrtc/offer", offer.sdp);
        } catch (_e) {
          fail();
        }
      };
      ws.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch (_e) {
          return;
        }
        if (msg.type === "webrtc/answer") pc.setRemoteDescription({ type: "answer", sdp: msg.value }).catch(fail);
        else if (msg.type === "webrtc/candidate" && msg.value) pc.addIceCandidate({ candidate: msg.value, sdpMid: "0" }).catch(() => {});
        else if (msg.type === "error") fail();
      };
      ws.onerror = fail;
      // go2rtc keeps the socket open for the session: closed before the picture, the stream is not there
      ws.onclose = () => {
        if (!this._shown) fail();
      };
    } catch (_e) {
      fail();
    } finally {
      if (run === this._run) this._starting = false;
    }
  }
}
if (!customElements.get("bm-frigate-player")) customElements.define("bm-frigate-player", BmFrigatePlayer);

// The card's player. Home Assistant's own (ha-camera-stream) starts HLS and WebRTC side by side and keeps the one that
// loads: two sessions per camera (a Tapo camera allows very few), and the picture changes size as each player takes
// over. A camera that offers WebRTC plays it alone here (ha-web-rtc-player, one session in go2rtc), its last still as
// the poster while the session starts; Home Assistant's player is the fallback, for the other cameras and a WebRTC
// session that brings no video. As in ha-camera-card.
const BM_STREAM_FEATURE = 2;
// A WebRTC session that brings no video gives way to HLS alone (ha-hls-player): Home Assistant's player would start
// WebRTC again beside it, two sessions once more. WebRTC is then tried behind the HLS, later and later, and takes its
// place with its first frame. A camera back on screen starts with HLS until then.
const BM_RTC_RETRY_MS = [60000, 300000, 900000];
const BM_RTC_TRIAL_MS = 60000;
class BmCameraStream extends HTMLElement {
  // The card gives hass only to a player that declares it; passed on to the inner one.
  static elementProperties = new Map([["hass", {}]]);

  constructor() {
    super();
    this._muted = true;
    this._controls = false;
    this._caps = new Map(); // entity → true (WebRTC), false, or the pending request
    this._hls = new Set(); // entities that offer HLS too
    this._twoWay = new Set(); // entities that take a microphone
    this._failed = new Set(); // entities whose WebRTC session brought no video
    this._hlsFailed = new Set(); // entities whose HLS brought none either: Home Assistant's player
    this._alone = new Set(); // entities whose HLS stopped during a trial: one session at a time
    this._tries = 0;
    this._player = null;
    this._frigate = null;
    bmFrigateForget();
    this.addEventListener("bm-frigate-failed", (ev) => {
      ev.stopPropagation();
      if (ev.target !== this._player || !this._frigate) return;
      bmFrigateFailed.set(this._frigate.key, Date.now());
      this._sync();
    });
    this.addEventListener("streams", (ev) => {
      const none = ev.detail?.hasVideo === false;
      if (this._trial && ev.target === this._trial) {
        ev.stopPropagation();
        if (none) this._retryLater();
        else this._takeTrial();
        return;
      }
      if (ev.target !== this._player || !none) return;
      const id = this._player.entityid;
      if (this._player.localName === "ha-web-rtc-player") this._failed.add(id);
      else if (this.hls && this._trial) {
        // The camera does not stand a second session: HLS again, alone, and no more trial behind it
        this._alone.add(id);
        this._use(null);
      } else if (this.hls) this._hlsFailed.add(id);
      else return;
      this._sync();
    });
  }

  connectedCallback() {
    if (this.hls) this._retryLater();
  }

  disconnectedCallback() {
    this._stopTrial();
  }

  get stateObj() {
    return this._obj;
  }
  set stateObj(v) {
    if (v === this._obj) return;
    if (!v && this._obj) this._forget(this._obj.entity_id);
    this._obj = v;
    this._sync();
  }
  // A Frigate source (bmFrigateSource), or null: Home Assistant's player.
  get frigate() {
    return this._frigate;
  }
  set frigate(v) {
    if ((v?.key ?? null) === (this._frigate?.key ?? null)) return;
    this._frigate = v ?? null;
    this._sync();
  }
  get hass() {
    return this._hass;
  }
  set hass(v) {
    this._hass = v;
    this._pass("hass", v);
  }
  get muted() {
    return this._muted;
  }
  set muted(v) {
    this._muted = !!v;
    this._pass("muted", this._muted);
  }
  get controls() {
    return this._controls;
  }
  set controls(v) {
    this._controls = !!v;
    this._pass("controls", this._controls);
  }
  get fitMode() {
    return this._fit;
  }
  set fitMode(v) {
    this._fit = v;
    this._pass("fitMode", v);
  }
  get aspectRatio() {
    return this._ratio;
  }
  set aspectRatio(v) {
    this._ratio = v;
    this._pass("aspectRatio", v);
  }
  get updateComplete() {
    return this._player?.updateComplete ?? Promise.resolve(true);
  }

  // Two-way audio (talk.js): Home Assistant's WebRTC player has the microphone, which browsers give to HTTPS pages only
  get canTalk() {
    const p = this._player;
    return !!window.isSecureContext && p?.localName === "ha-web-rtc-player" && typeof p.toggleMicrophone === "function" && this._twoWay.has(p.entityid);
  }
  get micState() {
    return this._player?.microphoneState || "off";
  }
  toggleMicrophone() {
    return this.canTalk ? Promise.resolve(this._player.toggleMicrophone()) : Promise.reject(new Error("no microphone"));
  }

  _pass(key, v) {
    if (this._player) this._player[key] = v;
  }

  // Emptied (off screen, a camera going away). A failed WebRTC is not waited for again where HLS plays: the camera comes
  // back with HLS, and WebRTC is tried behind it. Without HLS, or without
  // trials (_alone), it gets another chance.
  _forget(id) {
    if (!this._hls.has(id) || this._hlsFailed.has(id) || this._alone.has(id)) this._failed.delete(id);
    this._hlsFailed.delete(id);
    this._tries = 0;
    bmFrigateForget();
  }

  // Whether HLS plays alone, in place of a WebRTC that failed
  get hls() {
    return this._player?.localName === "ha-hls-player";
  }

  // One of Home Assistant's players (ha-web-rtc-player, ha-hls-player) for a camera.
  _single(tag, obj) {
    const player = document.createElement(tag);
    player.entityid = obj.entity_id;
    // The camera's last still while the session starts (connection, then the first keyframe): a picture at once
    // instead of a black frame.
    const still = obj.attributes?.entity_picture;
    if (still) player.posterUrl = this._hass?.hassUrl ? this._hass.hassUrl(still) : still;
    player.setAttribute("autoplay", "");
    player.setAttribute("playsinline", "");
    player.autoplay = true;
    player.playsinline = true;
    return player;
  }

  // ── WebRTC tried again behind the HLS ──
  _stopTrial() {
    clearTimeout(this._retry);
    this._trial?.remove();
    this._trial = null;
  }

  _retryLater() {
    this._stopTrial();
    if (this._alone.has(this._obj?.entity_id)) return;
    this._retry = setTimeout(() => this._tryRtc(), BM_RTC_RETRY_MS[Math.min(this._tries, BM_RTC_RETRY_MS.length - 1)]);
  }

  // Heard, or in picture in picture: the player is not changed under the user
  _busy() {
    if (!this._muted || document.pictureInPictureElement) return true;
    return bmFindMedia(this._player, "video")?.webkitPresentationMode === "picture-in-picture";
  }

  _tryRtc() {
    if (!this.hls || !this._obj || !this.isConnected) return;
    if (this._busy()) {
      this._retryLater();
      return;
    }
    this._tries++;
    const trial = this._single("ha-web-rtc-player", this._obj);
    this._dress(trial);
    trial.style.cssText = "position: absolute; inset: 0; opacity: 0; pointer-events: none;";
    this._trial = trial;
    this.append(trial);
    this._retry = setTimeout(() => this._retryLater(), BM_RTC_TRIAL_MS);
  }

  _takeTrial() {
    if (this._busy()) {
      this._retryLater();
      return;
    }
    const trial = this._trial;
    this._trial = null;
    clearTimeout(this._retry);
    this._failed.delete(trial.entityid);
    this._player.remove();
    this._player = trial;
    this._dress(trial);
    trial.style.cssText = "";
    this.dispatchEvent(new Event("load", { bubbles: true, composed: true }));
    this.dispatchEvent(new Event("bm-player"));
  }

  // WebRTC alone when the camera offers it; asked once per camera.
  _webRtc(id) {
    const known = this._caps.get(id);
    if (typeof known === "boolean") return known;
    if (known) return undefined; // asking
    if (!this._hass?.callWS || !customElements.get("ha-web-rtc-player")) return false;
    const ask = this._hass
      .callWS({ type: "camera/capabilities", entity_id: id })
      .then(
        (caps) => {
          this._caps.set(id, !!caps?.frontend_stream_types?.includes("web_rtc"));
          if (caps?.frontend_stream_types?.includes("hls")) this._hls.add(id);
          if (caps?.two_way_audio === true) this._twoWay.add(id);
        },
        () => this._caps.set(id, false),
      )
      .then(() => {
        if (this._obj?.entity_id === id) this._sync();
      });
    this._caps.set(id, ask);
    return undefined;
  }

  _sync() {
    const obj = this._obj;
    const id = obj?.entity_id;
    const live = !!id && (obj.attributes?.supported_features & BM_STREAM_FEATURE) !== 0;
    const f = this._frigate;
    if (live && f && !bmFrigateFailed.has(f.key)) {
      const p = this._player;
      if (p?.localName !== "bm-frigate-player" || p.source.key !== f.key) {
        const player = document.createElement("bm-frigate-player");
        player.source = f;
        const still = obj.attributes?.entity_picture;
        if (still) player.posterUrl = this._hass?.hassUrl ? this._hass.hassUrl(still) : still;
        this._use(player);
      }
      return;
    }
    const rtc = live && !this._failed.has(id) ? this._webRtc(id) : false;
    if (rtc === undefined) {
      this._use(null); // nothing until the camera says what it offers: no HLS session for nothing
      return;
    }
    if (rtc) {
      const p = this._player;
      if (p?.localName !== "ha-web-rtc-player" || p.entityid !== id) this._use(this._single("ha-web-rtc-player", obj));
      return;
    }
    if (live && this._failed.has(id) && this._hls.has(id) && !this._hlsFailed.has(id) && customElements.get("ha-hls-player")) {
      if (!this.hls || this._player.entityid !== id) {
        this._use(this._single("ha-hls-player", obj));
        this._tries = 0;
        this._retryLater();
      }
      return;
    }
    if (!id) {
      this._use(null);
      return;
    }
    if (this._player?.localName !== "ha-camera-stream") this._use(document.createElement("ha-camera-stream"));
    this._player.stateObj = obj;
  }

  _use(player) {
    this._stopTrial();
    this._player?.remove();
    this._player = player;
    if (player) {
      this._dress(player);
      this.append(player);
      this.dispatchEvent(new Event("player-changed"));
    }
    this.dispatchEvent(new Event("bm-player"));
  }

  _dress(player) {
    player.hass = this._hass;
    player.muted = this._muted;
    player.controls = this._controls;
    player.fitMode = this._fit;
    player.aspectRatio = this._ratio;
  }
}
if (!customElements.get("bm-camera-stream")) customElements.define("bm-camera-stream", BmCameraStream);

// The status pill's place, decided by measurement after each render and each new width (the rule of the other cards):
// on the title row when the whole title and the pill's whole label fit there; else on its own line under the
// subtitle; else its dot alone, on the title row (its label kept in title and aria-label).
// A text's whole width (px, fractional), cut or not: its text measured by a range, which neither the ellipsis nor the
// box clips — scrollWidth and clientWidth are whole pixels, so a text cut by less than one went unseen.
const bmTextWidth = (el) => {
  let w = 0;
  try {
    const range = el.ownerDocument.createRange();
    range.selectNodeContents(el);
    w = range.getBoundingClientRect().width;
  } catch {
    // No range (an old engine): the box's measures below.
  }
  return Math.max(w, el.scrollWidth > el.clientWidth ? el.scrollWidth : el.getBoundingClientRect().width);
};
const bmPlacePill = (head, row, ground) => {
  if (!head) return;
  head.removeAttribute("data-wrap");
  head.removeAttribute("data-dot");
  const pill = row.querySelector(":scope > .bpill, :scope > .pill");
  const text = pill?.querySelector(".bpt, .pt");
  if (!text?.getBoundingClientRect || text.getBoundingClientRect().width <= 1) return;
  const name = row.querySelector(".title");
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
  const title = name ? bmTextWidth(name) + gap : 0;
  if (title + pill.getBoundingClientRect().width <= row.getBoundingClientRect().width + 0.05) return;
  head.setAttribute("data-wrap", "");
  const box = row.parentElement.getBoundingClientRect();
  const frame = head.getBoundingClientRect();
  const out = ground && (box.bottom > ground.getBoundingClientRect().top + 0.5 || box.top < frame.top - 0.5);
  if (bmTextWidth(text) > text.getBoundingClientRect().width + 0.05 || out) {
    head.removeAttribute("data-wrap");
    head.setAttribute("data-dot", "");
  }
};

// How long the alarm's question waits for an answer in fullscreen
const BM_SIREN_ASK_MS = 6000;

// ── Card ─────────────────────────────────────────────────────────────────────
class BabyMonitorCard extends RcCard {
  static tag = "baby-monitor-card";
  static i18n = BM_I18N;
  static defaults = {
    illustration: true,
    illustration_style: "monitor",
    illustration_theme: "auto",
    show_subtitle: true,
    animations: true,
    show_video: true,
    live: true,
    ptz: true,
    fullscreen_quality: "hd",
    overlay_timeout: 0,
    show_tonight: true,
    recordings_admin_only: false,
    live_ask_again: false,
    night_start: "19:00",
    noise_threshold: 50,
  };

  // The first device with a camera and a crying sensor, else the first device with a crying sensor.
  static getStubConfig(hass) {
    const reg = hass?.entities ?? {};
    const byDevice = {};
    for (const [id, e] of Object.entries(reg)) if (e.device_id) (byDevice[e.device_id] ||= []).push(id);
    const has = (ids, re) => ids.some((id) => re.test(`${id} ${reg[id]?.translation_key ?? ""}`));
    const devices = Object.entries(byDevice);
    const pick =
      devices.find(([, ids]) => ids.some((id) => id.startsWith("camera.")) && has(ids, /^binary_sensor\..*cry/)) ??
      devices.find(([, ids]) => has(ids, /^binary_sensor\..*cry/));
    return pick ? { device: pick[0] } : {};
  }

  setConfig(config) {
    if (!config.device && !config.area && !Object.values(config.entities ?? {}).some(Boolean)) {
      throw new Error(rcT(BM_I18N, rcLang(BM_I18N, this._hass, config), "err_config"));
    }
    // hide_overlay: what is left out of the video (an entry or a list)
    this._bare = new Set([].concat(config.hide_overlay || []).filter((k) => BM_OVERLAY.includes(k)));
    this._lensWant = null;
    super.setConfig(config);
    this._idle?.wake();
  }

  getCardSize() {
    return 6;
  }

  connectedCallback() {
    super.connectedCallback?.();
    this._timer ??= setInterval(() => this._fetch(true), BM_REFRESH);
    this._stillTimer ??= setInterval(() => this._refreshStill(), BM_STILL_MS);
    this._outside ??= watchOutside(this, (ev) => {
      if (!rcOutside(this, ev)) return;
      // A click elsewhere: the Tonight section and the pan / tilt pad fold back.
      if (this._open || this._ptzOpen) {
        this._open = false;
        this._ptzOpen = false;
        this._sig = null;
        this._render();
      }
    });
    this._outside.on();
    // The stream plays only while the card is on screen and the page shown (phone locked, other tab: stopped).
    this._onVisibility ??= () => {
      if (document.hidden) this._askAgain();
      this._setVisible();
    };
    document.addEventListener("visibilitychange", this._onVisibility);
    this._onFsChange ??= () => {
      if (this._full && !this._pseudo && !document.fullscreenElement) this._toggleFull(false);
    };
    document.addEventListener("fullscreenchange", this._onFsChange);
    this._onEscape ??= (ev) => {
      if (ev.key === "Escape" && this._pseudo) this._toggleFull(false);
    };
    window.addEventListener("keydown", this._onEscape);
    if (typeof IntersectionObserver === "function") {
      this._io ??= new IntersectionObserver((entries) => {
        clearTimeout(this._backTimer);
        this._onScreen = entries.at(-1).isIntersecting;
        this._setVisible();
      });
      this._io.observe(this);
    }
    this._idle?.wake();
    this._fetch(true);
    if (typeof ResizeObserver !== "function") return;
    this._resize ??= new ResizeObserver((entries) => {
      // The exact width: a CSS breakpoint crossed by a fraction of a pixel changes the header too.
      const w = entries.at(-1).contentRect.width;
      if (w === this._fitWidth) return;
      this._fitWidth = w;
      cancelAnimationFrame(this._fitFrame);
      this._fitFrame = requestAnimationFrame(() => {
        this._fitPill();
        this._lens2?.resized();
      });
    });
    this._resize.observe(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback?.();
    clearInterval(this._timer);
    this._timer = undefined;
    clearInterval(this._stillTimer);
    this._stillTimer = undefined;
    this._outside?.off();
    this._io?.disconnect();
    clearTimeout(this._backTimer);
    document.removeEventListener("visibilitychange", this._onVisibility);
    document.removeEventListener("fullscreenchange", this._onFsChange);
    window.removeEventListener("keydown", this._onEscape);
    this._stopRepeat();
    this._dropTap();
    if (this._pic?.k > 1) this._pic.reset();
    this._wake(false);
    this._idle?.stop();
    this._lens2?.stop();
    this._fullQuality(false, true);
    // Left (another view, a conditional card hidden): the stream stops, the fullscreen ends, a press is awaited again.
    this._asked = this._again = false;
    this._full = false;
    this._pseudo = false;
    if (this._skel) this._topLayer(this._skel.vid, false);
    this._dropStream();
    this._resize?.disconnect();
    this._fitWidth = undefined;
    if (this._fitFrame) cancelAnimationFrame(this._fitFrame);
    // The section and the pad fold back, without acting.
    this._open = false;
    this._ptzOpen = false;
    this._recOpen = false;
    this._sig = null;
  }

  // The history of the crying, sound and sleep sensors since the night began (at least the last hour), fetched again
  // every minute and when one of them changes.
  async _fetch(force = false) {
    const hass = this._hass;
    if (!hass?.callWS || !this._config || !this.isConnected) return;
    const roles = this._roles ?? bmRoles(hass, this._config);
    const ids = ["cry", "sound", "sleep"].map((r) => roles[r]).filter(Boolean);
    if (!ids.length) return;
    const key = ids.map((id) => `${id}:${hass.states[id]?.last_changed ?? ""}`).join("|");
    if (!force && key === this._histKey) return;
    this._histKey = key;
    const now = Date.now();
    const start = Math.min(bmNightStart(now, this._config.night_start), now - 3600000);
    try {
      const hist = await hass.callWS({
        type: "history/history_during_period",
        start_time: new Date(start).toISOString(),
        end_time: new Date(now).toISOString(),
        entity_ids: ids,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      });
      this._hist = { data: hist ?? {}, at: now };
      this._sig = null;
      this._render();
    } catch {
      // No history (recorder excluded): the ribbon and the night are left out.
    }
  }

  _swapsLenses() {
    return true;
  }

  _collect() {
    const hass = this._hass;
    const c = this._config;
    const roles = bmLensRoles(hass, c, bmRoles(hass, c), this._swapsLenses());
    this._roles = roles;
    const s = (role) => (roles[role] ? hass.states[roles[role]] : undefined);
    const status = bmStatus(hass, roles, c);
    const now = this._hist?.at ?? Date.now();
    const ribbon = this._hist ? bmRibbon(this._hist.data, roles, now, c) : null;
    const night =
      this._hist && c.show_tonight !== false && (roles.cry || roles.sleep)
        ? bmNight(this._hist.data, roles, bmNightStart(now, c.night_start), now, c)
        : null;
    // The history is fetched again as soon as a sensor behind it changes.
    Promise.resolve().then(() => this._fetch());
    return { roles, s, status, ribbon, night };
  }

  _night() {
    const theme = this._config.illustration_theme;
    if (theme === "night" || theme === "day") return theme === "night";
    return this._dark();
  }

  _dark() {
    return !!this._hass.themes?.darkMode;
  }

  _animate() {
    if (this._config.animations === false) return false;
    try {
      return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return true;
    }
  }

  _num(value, digits = 1) {
    return new Intl.NumberFormat(this._lang(), { maximumFractionDigits: digits }).format(value);
  }

  // "20.4 °C · 48 %": the room's climate, the line under the title.
  _climate(m) {
    const parts = [];
    for (const role of ["temperature", "humidity"]) {
      const st = m.s(role);
      const n = bmNum(st);
      if (n != null) parts.push(`${this._num(n)} ${st.attributes?.unit_of_measurement ?? ""}`.trim());
    }
    return parts.join(" · ");
  }

  // "3 min ago", "2 h ago", in the card's language.
  _ago(ms) {
    const min = Math.max(0, Math.round((Date.now() - ms) / 60000));
    const rtf = new Intl.RelativeTimeFormat(this._lang(), { numeric: "auto", style: "short" });
    return min < 60 ? rtf.format(-min, "minute") : min < 2880 ? rtf.format(-Math.round(min / 60), "hour") : rtf.format(-Math.round(min / 1440), "day");
  }

  // "4 h 50 min", in the card's language.
  _duration(ms) {
    const total = Math.round(ms / 60000);
    const [h, m] = [Math.floor(total / 60), total % 60];
    const f = (n, unit) => new Intl.NumberFormat(this._lang(), { style: "unit", unit, unitDisplay: "short" }).format(n);
    return h ? `${f(h, "hour")} ${f(m, "minute")}` : f(m, "minute");
  }

  _clock(ms) {
    return new Date(ms).toLocaleTimeString(this._lang(), { hour: "2-digit", minute: "2-digit" });
  }

  _statusText(m) {
    return this._t(`st_${m.status}`);
  }

  // Under the title: crying for how long, offline since when, else the climate.
  _subText(m) {
    const cry = m.s("cry");
    if (m.status === "crying" && cry?.last_changed) return this._t("crying_for", { d: this._duration(Date.now() - Date.parse(cry.last_changed)) });
    if (m.status === "offline") {
      const main = (m.roles.frigate ? this._hass.states[m.roles.frigate] : m.s("camera")) ?? m.s("cry");
      return main?.last_changed ? this._t("offline_since", { t: this._clock(Date.parse(main.last_changed)) }) : "";
    }
    return this._climate(m);
  }

  // The privacy switch in the header, as ha-camera-card's for a single camera: a round button at the right, the red
  // live dot while the camera films, a green-tinted lock while it is hidden. Tap: toggle; hold: its details. Its switch
  // unavailable (camera offline): greyed out, and a tap does nothing.
  _privacyToggle(m) {
    const sw = m.s("privacy");
    if (!sw) return "";
    const label = rcEsc(this._t("a_privacy"));
    if (bmGone(sw)) {
      return `<button class="ptg dis" data-k="privacy" disabled aria-disabled="true" title="${label}" aria-label="${label}"><ha-icon icon="mdi:cancel"></ha-icon></button>`;
    }
    const on = bmIsOn(sw);
    const title = on ? rcEsc(this._t("privacy_on")) : label;
    const mark = on ? `<ha-icon icon="mdi:eye-lock"></ha-icon>` : `<span class="pdot"></span>`;
    return `<button class="ptg${on ? " private" : ""}" data-k="privacy" aria-pressed="${on}" title="${title}" aria-label="${title}">${mark}</button>`;
  }

  // The illustrated header: badge, title, `sub` and pill on the left, the nursery at the right, the floor (or the sound
  // ribbon of the mini card) along the bottom.
  _banner(m, sub, ground, side = "") {
    const c = this._config;
    const nav = c.navigation_path;
    const night = this._night();
    const pill = this._statusText(m);
    const chip = `<span class="bpill" title="${rcEsc(pill)}" aria-label="${rcEsc(pill)}"><ha-icon icon="${BM_PILL_ICON[m.status]}"></ha-icon><span class="bpt">${rcEsc(pill)}</span></span>`;
    // Offline, the room is grey by day as by night.
    const off = m.status === "offline";
    const look = { status: m.status, style: BM_PICTURES.includes(c.illustration_style) ? c.illustration_style : BM_PICTURES[0], light: bmIsOn(m.s("night_light")), side: !!side, short: !!side && this.constructor.tag.endsWith("-mini-card"), loop: this._animate() ? BM_LOOP : 0 };
    const scene = bannerScene({ wall: off ? "offline" : "main", night: night || off, state: look, draw: (k) => nurseryScene(k, look) });
    return `
      <div class="banner${night ? " night" : ""}">
        <div class="head${nav ? " nav" : ""}"${nav ? ' role="link" tabindex="0"' : ""}>
          <div class="badge"><ha-icon icon="mdi:baby-carriage"></ha-icon></div>
          <div class="tt"><div class="trow"><div class="title">${rcEsc(c.title || this._t("title"))}</div>${chip}</div>${this._subRow(m, sub)}</div>
        </div>
        ${scene}
        ${side}${ground}
      </div>`;
  }

  _ground(ribbon) {
    if (!ribbon) return `<div class="ground"></div>`;
    return `<div class="ground rib" aria-hidden="true">${ribbon.map((v) => `<span style="background:${BM_RIBBON[v]}"></span>`).join("")}</div>`;
  }

  // A pill on a line of its own leaves it for a moment to be measured: the card keeps the height it had before the
  // drawing meanwhile, or a page scrolled to its end would move up.
  _fitPill() {
    const { style } = this;
    const own = style?.minHeight;
    if (style) style.minHeight = `${Math.max(this._fitHeight || 0, parseFloat(own) || 0)}px`;
    this._measurePill();
    if (!style) return;
    style.minHeight = own;
    this._fitHeight = this.offsetHeight;
  }

  _measurePill() {
    for (const row of this.shadowRoot?.querySelectorAll?.(".trow") || []) {
      const banner = row.closest(".banner");
      bmPlacePill(banner || row.closest(".head"), row, banner?.querySelector(".ground"));
    }
    fitScene(this.shadowRoot, ".head :is(.title, .subt, .bpill, .seg)", 0.45);
  }

  // A climate tile: the reading, its ideal range under it as a bar with a marker.
  _climateTile(m, role, icon, tint, fallback) {
    const st = m.s(role);
    const n = bmNum(st);
    if (n == null) return "";
    const unit = st.attributes?.unit_of_measurement ?? "";
    const [lo, hi] = bmRange(this._config[`ideal_${role}`], fallback, unit);
    const span = hi - lo;
    const [min, max] = [lo - span, hi + span];
    const pos = Math.max(0, Math.min(100, ((n - min) / (max - min)) * 100));
    const state = n < lo ? (role === "temperature" ? "too_cold" : "too_dry") : n > hi ? (role === "temperature" ? "too_warm" : "too_humid") : "ideal";
    const lvl = state === "ideal" ? "ok" : "warn";
    return `<button class="btile t-${tint} v-${lvl}" data-id="${rcEsc(bmRoleOf(m, role))}">
      <span class="ti"><ha-icon icon="${icon}"></ha-icon></span>
      <span class="tx"><span class="tn">${rcEsc(`${this._num(n)} ${unit}`.trim())}</span>
        <span class="tv">${rcEsc(state === "ideal" ? this._t("v_ideal", { min: this._num(lo), max: this._num(hi) }) : this._t(`v_${state}`))}</span></span>
      <span class="dot"></span>
      <span class="rg"><span style="left:33.3%;right:33.3%"></span><em style="left:${pos.toFixed(1)}%"></em></span>
    </button>`;
  }

  _tile(m, role, icon, tint, value, lvl) {
    return `<button class="btile t-${tint} v-${lvl}" data-id="${rcEsc(bmRoleOf(m, role))}">
      <span class="ti"><ha-icon icon="${icon}"></ha-icon></span>
      <span class="tx"><span class="tn">${rcEsc(this._t(`t_${role}`))}</span><span class="tv">${rcEsc(value)}</span></span>
      <span class="dot"></span>
    </button>`;
  }

  // What listens (crying, sound) does not answer: nobody knows whether the baby is quiet. Unknown is another thing: a
  // detection that never went off yet
  _deaf(m) {
    return ["cry", "sound"].every((role) => (m.s(role)?.state ?? "unavailable") === "unavailable");
  }

  _tileGrid(m) {
    const c = this._config;
    const out = [this._climateTile(m, "temperature", "mdi:thermometer", "amber", [18, 22]), this._climateTile(m, "humidity", "mdi:water-percent", "blue", [40, 60])];
    const sound = m.s("sound");
    if ((m.roles.cry || sound) && this._deaf(m)) out.push(this._tile(m, m.roles.cry ? "cry" : "sound", "mdi:volume-off", "gray", this._t("unavailable"), "idle"));
    else if (m.roles.cry || sound) {
      const cry = bmIsOn(m.s("cry"));
      const loud = bmLoud(sound, c);
      const n = sound && bmNum(sound);
      const level = n != null && sound.attributes?.unit_of_measurement ? ` · ${this._num(n, 0)} ${sound.attributes.unit_of_measurement}` : "";
      out.push(this._tile(m, m.roles.cry ? "cry" : "sound", "mdi:volume-high", cry ? "red" : loud ? "amber" : "teal", `${this._t(cry ? "v_crying" : loud ? "v_noise" : "v_quiet")}${level}`, cry ? "alert" : loud ? "warn" : "ok"));
    }
    const light = m.s("night_light");
    if (light) {
      const on = bmIsOn(light);
      const pct = on && light.attributes?.brightness != null ? ` · ${Math.round((light.attributes.brightness / 255) * 100)} %` : "";
      out.push(this._tile(m, "night_light", "mdi:lightbulb-night", "amber", `${this._t(on ? "v_on" : "v_off")}${pct}`, on ? "warn" : "idle"));
    }
    for (const [role, icon, tint, unit] of [["heart_rate", "mdi:heart-pulse", "pink", "bpm"], ["oxygen", "mdi:lungs", "blue", "%"]]) {
      const n = bmNum(m.s(role));
      if (n != null) out.push(this._tile(m, role, icon, tint, `${this._num(n, 0)} ${m.s(role).attributes?.unit_of_measurement ?? unit}`, "ok"));
    }
    if (m.roles.motion) out.push(this._tile(m, "motion", "mdi:motion-sensor", "purple", this._t(bmIsOn(m.s("motion")) ? "v_motion" : "v_still"), bmIsOn(m.s("motion")) ? "warn" : "idle"));
    const tiles = out.filter(Boolean);
    return tiles.length ? `<div class="tiles">${tiles.join("")}</div>` : "";
  }


  // The last hour as 12 bars of 5 min: calm low and teal, noise amber, crying high and red.
  _ribbon(m) {
    if (!m.ribbon) return "";
    const h = { 1: 30, 2: 60, 3: 100 };
    const last = this._lastCry(m);
    return `<div class="sec"><span>${rcEsc(this._t("sound_60"))}</span><span>${rcEsc(last)}</span></div>
      <div class="rb" role="img" aria-label="${rcEsc(this._t("sound_60"))}">${m.ribbon.map((v) => `<span class="r${v}" style="height:${h[v]}%"></span>`).join("")}</div>
      <div class="rbx"><span>${rcEsc(this._t("minus_60"))}</span><span>${rcEsc(this._t("now"))}</span></div>`;
  }

  _lastCry(m) {
    const list = this._hist?.data?.[m.roles.cry];
    if (!list) return "";
    const starts = list.filter((e) => bmIsOn(e.s)).map((e) => (e.lu ?? e.lc) * 1000);
    const last = starts.at(-1);
    return last && Date.now() - last <= 3600000 ? this._t("last_cry", { t: this._ago(last) }) : this._t("no_cry");
  }

  // The toggles among `keys` the device has, as [key, icon, on].
  _toggles(m, keys) {
    const icons = {
      light: ["night_light", "mdi:lightbulb-night", "mdi:lightbulb-night"],
      lullaby: ["lullaby", "mdi:music", "mdi:music"],
      mute: ["mute", "mdi:microphone", "mdi:microphone-off"],
      track: ["track", "mdi:target-account", "mdi:target-account"],
      privacy: ["privacy", "mdi:eye-lock-open", "mdi:eye-lock"],
    };
    return keys
      .filter((k) => m.s(icons[k][0]))
      .map((k) => {
        const on = bmIsOn(m.s(icons[k][0]));
        return [k, on ? icons[k][2] : icons[k][1], on];
      });
  }

  _actions(m, privacy = true) {
    const acts = this._toggles(m, ["light", "lullaby", "mute", "track", ...(privacy ? ["privacy"] : [])]);
    if (m.s("camera") && !bmGone(m.s("camera"))) acts.push(["live", "mdi:cctv", false]);
    if (!acts.length) return "";
    return `<div class="acts">${acts
      .map(([k, icon, on]) => `<button class="act${on ? " on" : ""}" data-k="${k}" aria-pressed="${on}"><ha-icon icon="${icon}"></ha-icon><span>${rcEsc(this._t(`a_${k}`))}</span></button>`)
      .join("")}</div>`;
  }

  // The camera's detection settings as chips (the Tapo C840's crying, face cover, sleep, leaving and safe fence
  // detections): their level or on / off; a tap opens the setting.
  _detections(m) {
    const chips = BM_DETECTIONS.filter((r) => m.s(r) && !bmGone(m.s(r))).map((r) => {
      const st = m.s(r);
      const v = String(st.state).toLowerCase();
      const on = v !== "off";
      const label = ["on", "off", "low", "normal", "high"].includes(v) ? this._t(`v_${v}`) : st.state;
      return `<button class="det${on ? " on" : ""}" data-id="${rcEsc(st.entity_id)}"><ha-icon icon="${BM_DET_ICON[r]}"></ha-icon><span class="dn">${rcEsc(this._t(r))}</span><span class="dv">${rcEsc(label)}</span></button>`;
    });
    return chips.length ? `<div class="sec"><span>${rcEsc(this._t("detections"))}</span></div><div class="dets">${chips.join("")}</div>` : "";
  }

  // Tonight, folded by default: the night strip (asleep, awake, noise, crying), the time asleep, the cries, then
  // Baby Buddy's last feed and diaper change.
  _tonight(m) {
    const feed = m.s("last_feed");
    const diaper = m.s("last_diaper");
    if (!m.night && !feed && !diaper) return "";
    const n = m.night;
    const summary = n ? [n.asleep != null ? this._t("asleep_for", { d: this._duration(n.asleep) }) : "", this._t("cries", { n: n.cries })].filter(Boolean).join(" · ") : "";
    const head = `<button class="fh" data-k="tonight" aria-expanded="${!!this._open}"><ha-icon icon="${this._open ? "mdi:chevron-down" : "mdi:chevron-right"}"></ha-icon><span class="fn">${rcEsc(this._t("tonight"))}</span><span class="fs">${rcEsc(summary)}</span></button>`;
    if (!this._open) return `<div class="fold">${head}</div>`;
    const total = Math.max(1, n ? n.now - n.start : 1);
    const strip = n
      ? `<div class="nx"><span>${rcEsc(this._clock(n.start))}</span><span>${rcEsc(this._t("now"))}</span></div>
         <div class="ns">${n.segs.map(([a, b, k]) => `<span class="k-${k}" style="flex:${(((b - a) / total) * 100).toFixed(2)}"></span>`).join("")}</div>
         <div class="lg">${[...new Set(n.segs.map((s) => s[2]))].map((k) => `<span class="k-${k}"><i></i>${rcEsc(this._t(`k_${k}`))}</span>`).join("")}</div>`
      : "";
    const when = (st) => {
      const t = Date.parse(st.state);
      return Number.isFinite(t) ? this._ago(t) : st.state;
    };
    const rows = [
      feed ? `<button class="ln" data-id="${rcEsc(feed.entity_id)}"><span><ha-icon icon="mdi:baby-bottle-outline"></ha-icon>${rcEsc(this._t("last_feed"))}</span><b>${rcEsc(when(feed))}</b></button>` : "",
      diaper ? `<button class="ln" data-id="${rcEsc(diaper.entity_id)}"><span><ha-icon icon="mdi:human-baby-changing-table"></ha-icon>${rcEsc(this._t("last_diaper"))}</span><b>${rcEsc(when(diaper))}</b></button>` : "",
    ].join("");
    return `<div class="fold">${head}${strip}${rows}</div>`;
  }


  _draw(m) {
    const c = this._config;
    const dark = this._dark();
    const night = this._night();
    const states = Object.values(m.roles).map((id) => {
      const st = this._hass.states[id];
      return [id, st?.state, st?.last_changed, st?.attributes?.brightness, st?.attributes?.options];
    });
    if (!this._full && this._sirenAsk) this._askSiren(false);
    const video = [this._full, this._pseudo, this._ptzOpen, this._muted, this._visible, this._playerReady, this._sirenAsk, this._player?.canTalk, this._holds(), this._allowed()];
    if (!this._changed([states, m.status, m.ribbon, m.night, dark, night, this._open, video])) {
      this._updatePlayer(m);
      if (this._recs) this._recs.hass = this._hass;
      return;
    }
    const sub = c.show_subtitle !== false ? this._subText(m) : "";
    const subHtml = sub ? `<div class="subt">${rcEsc(sub)}</div>` : "";
    const head = c.illustration !== false ? this._banner(m, subHtml, this._ground(null), this._privacyToggle(m)) : this._plainHead(m, subHtml);
    // Privacy is in the header, as in ha-camera-card: not among the buttons
    const rest = `${this._tileGrid(m)}${this._ribbon(m)}${this._actions(m, false)}${this._detections(m)}${this._tonight(m)}`;
    this._layout(m, `lvl-${BM_LEVEL[m.status]} st-${m.status}${dark ? " dk" : ""}`, head, rest);
    this._fitPill();
  }

  // The card is drawn in three parts: the header and the rest are rewritten at each change, the video in between is
  // kept, so that the live stream goes on (only its controls are rewritten).
  _layout(m, cls, head, rest) {
    const root = this.shadowRoot;
    const active = this._byPointer ? null : root.activeElement;
    const focusKey = active?.dataset?.k ?? active?.dataset?.v;
    if (!this._skel) {
      this._miniHtml = null;
      root.innerHTML = `<style>${RC_BASE_STYLES}${this.constructor.styles}</style>
        <ha-card><div class="top"></div><div class="vid" tabindex="-1"><div class="vs"></div><div class="vctl"></div><button class="gl unzoom" data-v="unzoom" hidden></button></div><div class="rest"></div><div class="recs" hidden></div></ha-card>`;
      const q = (sel) => root.querySelector(sel);
      this._skel = { card: q("ha-card"), top: q(".top"), vid: q(".vid"), vs: q(".vs"), vctl: q(".vctl"), rest: q(".rest"), recs: q(".recs") };
      this._recs = null;
      this._lens2?.stop();
      this._lens2 = null; // it was over the video of before
      this._streamKey = null;
      const vid = this._skel.vid;
      const badge = q(".unzoom");
      this._pic = new BmVideoZoom(vid, this._skel.vs, {
        full: () => this._full,
        shows: () => !!this._items && this._videoMode(this._items) !== "none",
        changed: (k) => {
          badge.hidden = k === 1;
          badge.textContent = `${k.toLocaleString(this._lang(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×`;
          badge.title = this._t("zoom_reset");
          badge.setAttribute("aria-label", badge.title);
        },
        // A drag or a pinch right after a tap: no fullscreen under the finger
        gesture: () => this._dropTap(),
      });
      this._idle = new BmVideoIdle(vid, {
        after: () => Math.max(0, Number(this._config.overlay_timeout) || 0) * 1000,
        busy: () => !!this._held || !!this._lensDrag || !!this._sirenAsk || !!this._talk?.held,
      });
      this._idle.wake();
      // A finger held on the talk button, or on the second lens' pill, opens no menu
      rcOn(vid, "contextmenu", (ev) => {
        if (ev.composedPath().some((n) => ["talk", "lens_open"].includes(n.dataset?.v))) ev.preventDefault();
      });
      rcOn(vid, "click", (ev) => this._onVideoClick(ev));
      rcOn(vid, "pointerdown", (ev) => this._onPtzDown(ev));
      rcOn(vid, "keydown", (ev) => this._onVideoKey(ev));
      rcOn(vid, "change", (ev) => this._onLensInput(ev) || this._onPreset(ev));
      rcOn(vid, "input", (ev) => this._onLensInput(ev));
    }
    const k = this._skel;
    // Pseudo fullscreen: the card's containment (container queries) and clipping would keep the fixed video inside it.
    k.card.className = `${cls}${this._pseudo ? " pfs" : ""}`;
    // The same header or the same tiles again (a sensor's last decimals): left as they are, with their listeners.
    const parts = [
      [k.top, head],
      [k.rest, rest],
    ].filter(([el, html]) => el._html !== html);
    for (const [el, html] of parts) {
      el._html = html;
      rcMorph(el, html);
    }
    const shown = this._videoShown(m);
    k.vid.hidden = !shown;
    k.vid.className = `vid${this._full ? " full" : ""}${this._pseudo ? " pseudo" : ""}`;
    this._topLayer(k.vid, this._pseudo);
    // The stream first: the label over it says whether this very player shows it
    this._syncStream(m);
    rcMorph(k.vctl, shown ? this._videoControls(m) : "");
    this._talk?.sync();
    this._syncLens2(m);
    if (this._config.navigation_path && parts.some(([el]) => el === k.top)) {
      const h = k.top.querySelector(".head");
      if (h) rcBindNav(h, this._config.navigation_path);
      // The privacy switch sits in the header without the illustration: a tap on it toggles, it does not navigate.
      rcOn(h?.querySelector(".ptg"), "click", (ev) => ev.stopPropagation());
    }
    for (const [el] of parts) this._bindAfter(el);
    this._syncRecs(m);
    if (focusKey) root.querySelector(`[data-k="${focusKey}"], [data-v="${focusKey}"]`)?.focus({ preventScroll: true });
  }

  // ── Recordings (juju35/ha-camera#151) ──
  // Under the card, folded: the camera's recordings on a timeline (bm-recordings), from the folder set in `recordings`,
  // else the camera's own storage with Tapo Cameras or Reolink. Nothing is asked before it is unfolded; kept, as the video, when the rest
  // of the card is drawn again.
  _syncRecs(m) {
    const box = this._skel?.recs;
    if (!box) return;
    const c = this._config;
    // The same for both lenses: one memory card, one folder
    const entity = m.roles.first_lens ?? m.roles.camera;
    const recordings = !entity || c.recordings === false || (c.recordings_admin_only && this._hass.user?.is_admin === false) ? null : bmRecConf(c.recordings) || bmRecAuto(this._hass, entity) || (m.roles.native ? bmRecAuto(this._hass, m.roles.native) : null);
    const [source] = bmRecSources(this._hass, [{ key: entity, name: "", recordings, storage: bmRecStorage(this._hass, entity) || bmRecStorage(this._hass, m.roles.native) }], () => this._items && this._syncRecs(this._items));
    box.hidden = !source;
    const open = !!source && !!this._recOpen;
    if (!open) {
      this._recs?.remove();
      this._recs = null;
    }
    if (!source) return;
    const html = `<ha-icon icon="mdi:chevron-${open ? "down" : "right"}"></ha-icon><span class="fn">${rcEsc(this._t("rec_title"))}</span>`;
    let head = box.querySelector(".fh");
    if (!head) {
      box.innerHTML = '<button class="fh"></button>';
      head = box.querySelector(".fh");
      rcOn(head, "click", () => {
        this._recOpen = !this._recOpen;
        this._syncRecs(this._items);
      });
    }
    if (head._html !== html) {
      head._html = html;
      head.innerHTML = html;
      head.setAttribute("aria-expanded", String(open));
    }
    if (!open) return;
    if (!this._recs) {
      this._recs = document.createElement("bm-recordings");
      rcOn(this._recs, "bm-recordings-live", () => {
        this._recOpen = false;
        this._syncRecs(this._items);
        this._skel?.vid.scrollIntoView?.({ block: "nearest", behavior: this._plStill ? "auto" : "smooth" });
      });
      box.appendChild(this._recs);
    }
    this._recs.setup({ sources: [source], options: typeof c.recordings === "object" ? c.recordings : {}, lang: this._lang(), t: (k, vars) => this._t(k, vars) });
    this._recs.hass = this._hass;
  }

  // ── Video ──
  _videoShown(m) {
    return !!m.s("camera") && this._config.show_video !== false;
  }

  // `live_permission` (juju35/ha-camera#200): whether Home Assistant allows the live view now. Only `on` does: an entity
  // that is off, missing, unknown or unavailable does not. Without the option, always.
  _allowed() {
    const id = this._config.live_permission;
    return !id || this._hass?.states?.[id]?.state === "on";
  }

  // The camera waits for a press before it plays, allowed or not: no stream is asked. A permission lost, even for a
  // moment, takes another press.
  _holds() {
    if ((!this._config.live_permission && !this._again) || this._config.live === false) return false;
    if (!this._allowed()) this._asked = false;
    return !this._asked;
  }

  // `live_ask_again` (juju35/ha-camera#203): the page hidden (phone locked, another app or tab) closes the live view,
  // picture in picture included, and it waits for a press; an answer that comes meanwhile starts nothing.
  _askAgain() {
    if (this._config.live_ask_again !== true) return;
    const pip = document.pictureInPictureElement;
    if (pip && bmFindMedia(this._skel?.vs, "video") === pip) this._pip();
    this._again = true;
    this._asked = false;
    this._sig = null;
    this._render();
  }

  // What the video shows: the live stream, the still, or nothing (offline, privacy, a press awaited: a panel says why).
  _videoMode(m) {
    const cam = m.s("camera");
    if (!this._videoShown(m) || bmGone(cam) || m.status === "privacy" || this._holds()) return "none";
    return this._config.live !== false && this._visible !== false ? "live" : "still";
  }

  // In fullscreen, the page under the video closes up and may scroll the card out: it says nothing of what is seen.
  _setVisible() {
    const visible = (this._onScreen !== false || !!this._full) && !document.hidden;
    if (visible === this._visible) return;
    this._visible = visible;
    this._sig = null;
    this._render();
  }

  // Out of fullscreen, the video is back in the page: the stream waits for the page to say where the card is now.
  _backInPage() {
    if (this._onScreen !== false) return;
    this._onScreen = true;
    clearTimeout(this._backTimer);
    this._backTimer = setTimeout(() => {
      this._onScreen = false;
      this._setVisible();
    }, BM_BACK_MS);
  }

  _dropStream() {
    this._talk?.stop();
    this._talk = null;
    if (!this._full) this._fullQuality(false, true);
    this._player = null;
    this._still = null;
    this._streamKey = null;
    this._playerReady = false;
    this._plays = false;
    if (this._skel?.vs) this._skel.vs.innerHTML = "";
  }

  // Live once the stream shows; Connecting… before its first frame, and again when it drops.
  _setPlays(on) {
    if (on === !!this._plays) return;
    this._plays = on;
    queueMicrotask(() => {
      this._sig = null;
      this._render();
    });
  }

  // The stream in place: Home Assistant's player (live), the camera's picture (still), or nothing. A new player only
  // when the camera, the mode or the HD / SD stream changes.
  _syncStream(m) {
    const vs = this._skel?.vs;
    if (!vs) return;
    const cam = m.s("camera");
    const mode = this._videoMode(m);
    // No longer allowed in fullscreen: out of it, where the way back is
    if (this._full && this._holds()) queueMicrotask(() => this._full && this._toggleFull(false));
    const key = mode === "none" ? "none" : `${mode}:${cam.entity_id}:${m.s("quality")?.state ?? ""}:${this._frigateSource(m)?.key ?? ""}`;
    // Nothing to see any more (offline, privacy): the whole picture when it comes back
    if (mode === "none" && this._pic?.k > 1) this._pic.reset();
    if (key !== this._streamKey) {
      this._dropStream();
      this._streamKey = key;
      if (mode === "live" && customElements.get("ha-camera-stream")) {
        this._player = document.createElement("bm-camera-stream");
        this._playerReady = true;
        const player = this._player;
        this._talk = new BmTalk(player, { button: () => this._skel?.vctl.querySelector('[data-v="talk"]'), hear: () => this._hear() });
        // The button comes and goes with the player that can take the microphone
        rcOn(player, "bm-player", () => queueMicrotask(() => player === this._player && this._render()));
        bmWatchPlay(player, () => bmMedia(player), (on) => player === this._player && this._setPlays(on));
        vs.appendChild(player);
      } else if (mode !== "none") {
        // Still (or live while the player loads): the camera's picture.
        this._still = document.createElement("img");
        this._still.alt = "";
        this._still.draggable = false; // dragged with the mouse once zoomed: moved, not carried away
        vs.appendChild(this._still);
        if (mode === "live")
          bmLoadStream(cam.entity_id)
            .then(() => {
              this._streamKey = null;
              this._sig = null;
              this._render();
            })
            .catch(() => {});
      }
    }
    this._updatePlayer(m);
  }

  _updatePlayer(m) {
    const cam = m.s("camera");
    if (this._player && cam) {
      this._player.hass = this._hass;
      this._player.frigate = this._frigateSource(m);
      this._player.stateObj = cam;
      this._player.muted = this._muted !== false;
      this._player.controls = false;
      // The card's box filled; fullscreen: the whole picture, letterboxed, from the poster to the live stream.
      this._player.fitMode = this._full ? "contain" : "cover";
    }
    if (this._still && cam?.attributes?.entity_picture && !this._still.getAttribute?.("src")) this._still.src = cam.attributes.entity_picture;
  }

  // ── Hold to talk (ha-camera's, talk.js) ──
  // Talking to the camera, its answer is heard: its sound on, at once
  _hear() {
    this._muted = false;
    if (this._player) this._player.muted = false;
    this._sig = null;
  }

  // The talk button pressed, or Enter / Space held down on it: true when it was one
  _onTalk(ev) {
    if (!ev.composedPath().some((n) => n.dataset?.v === "talk")) return false;
    if (ev.button > 0) return true;
    ev.preventDefault();
    if (!ev.repeat) this._talk?.start(ev);
    return true;
  }

  // ── The second lens (dual-lens.js) ──
  _syncLens2(m) {
    const { small_lens: small, first_lens: first } = m.roles;
    const shown = !!small && this._videoMode(m) !== "none";
    const name = shown ? bmLensName(this.constructor.i18n, this._lang(), this._hass, small, small === first ? 1 : 2) : "";
    if (!name && !this._lens2) return;
    if (!this._lens2) {
      this._lens2 = new BmLensInset(this._skel.vid, { swap: () => this._swapLens(), fold: (fold) => this._foldLens(fold), url: (at) => this._lensStill(at) }, BM_STILL_MS);
      this._skel.vid.appendChild(this._lens2.el);
    }
    this._lens2.render(name, shown && bmLensView(first).fold, (key, vars) => this._t(key, vars));
    this._lens2.sync(shown && this._visible !== false);
  }

  // Its still picture, `at` a time; null while it is unavailable
  _lensStill(at) {
    const cam = this._items?.s("small_lens");
    const pic = !bmGone(cam) && cam.attributes?.entity_picture;
    return pic ? `${pic}${pic.includes("?") ? "&" : "?"}t=${at}` : null;
  }

  _foldLens(fold) {
    bmLensView(this._items.roles.first_lens, { fold });
    this._syncLens2(this._items);
    // The button pressed is gone: the focus goes to the one in its place
    this._lens2.el.querySelector(fold ? ".lpill" : ".inset").focus({ preventScroll: true });
  }

  // The other lens large and live; the sound stays on
  async _swapLens() {
    const first = this._items?.roles.first_lens;
    if (!first) return;
    if (document.pictureInPictureElement && bmFindMedia(this._skel?.vs, "video") === document.pictureInPictureElement) await this._pip();
    this._stopRepeat();
    if (this._pic?.k > 1) this._pic.reset();
    this._lensWant = null;
    bmLensView(first, { swap: !bmLensView(first).swap });
    this._sig = null;
    this._render();
  }

  _refreshStill() {
    const pic = this._items?.s?.("camera")?.attributes?.entity_picture;
    if (!this._still || !pic) return;
    this._still.src = `${pic}${pic.includes("?") ? "&" : "?"}t=${Date.now()}`;
  }

  // The pan / tilt buttons: { up, down, left, right } (the ones the device has), with `stop` for continuous moves.
  _ptz(m) {
    if (this._config.ptz === false || this._bare.has("ptz")) return null;
    const dirs = Object.fromEntries(BM_PTZ_DIRS.filter((d) => m.roles[`ptz_${d}`]).map((d) => [d, m.roles[`ptz_${d}`]]));
    return Object.keys(dirs).length ? dirs : null;
  }

  // ── Optical zoom (ha-camera's) ──
  // The lens itself moves, unlike the digital zoom of the picture: { level } a number that tells where the zoom is, else
  // { in, out, stop } its two buttons.
  _lens(m) {
    if (this._config.ptz === false || this._bare.has("ptz") || this._bare.has("optical_zoom")) return null;
    const { zoom, zoom_in, zoom_out, ptz_stop } = m.roles;
    if (zoom) return { level: zoom };
    return zoom_in && zoom_out ? { in: zoom_in, out: zoom_out, stop: ptz_stop } : null;
  }

  _lensRange(entity) {
    const st = this._hass?.states?.[entity];
    const { min = 0, max = 100, step = 1 } = st?.attributes ?? {};
    return { min: Number(min), max: Number(max), step: Number(step) || 1, value: Number(st?.state) };
  }

  // The bar: − and +, with a slider between them when the camera tells its zoom. The value asked for stays until the
  // camera reports it.
  _lensBar(lens) {
    const btn = (dir, icon) => {
      const id = lens.level ?? lens[dir];
      const state = this._hass.states[id]?.state;
      // A button never pressed is unknown too, but a number that is unknown cannot be stepped
      const off = state === "unavailable" || (!!lens.level && !Number.isFinite(Number.parseFloat(state)));
      const label = rcEsc(this._t(`lens_${dir}`));
      return `<button class="lz${off ? " dis" : ""}" data-k="lens_${dir}" data-v="lens" data-dir="${dir}" data-entity="${rcEsc(id)}"${lens.level ? ' data-level="1"' : ""}${lens.stop ? ` data-stop="${rcEsc(lens.stop)}"` : ""} title="${label}" aria-label="${label}"><ha-icon icon="${icon}"></ha-icon></button>`;
    };
    let slider = "";
    if (lens.level) {
      const { min, max, step, value } = this._lensRange(lens.level);
      const known = Number.isFinite(value);
      if (this._lensWant != null && !this._lensDrag && Math.abs(value - this._lensWant) < step) this._lensWant = null;
      const at = this._lensWant ?? (known ? value : min);
      slider = `<input type="range" data-lens="${rcEsc(lens.level)}" min="${min}" max="${max}" step="${step}" value="${at}" style="--v:${this._lensPart(at, min, max)}"${known ? "" : " disabled"} aria-label="${rcEsc(this._t("lens_level"))}">`;
    }
    return `<div class="lens" data-v="lensbar" role="group" aria-label="${rcEsc(this._t("lens"))}">${btn("out", "mdi:minus")}${slider}${btn("in", "mdi:plus")}</div>`;
  }

  _lensPart(at, min, max) {
    return `${max > min ? Math.round(((at - min) / (max - min)) * 100) : 0}%`;
  }

  // `rest`: sent once no other value comes for that long
  _setLens(entity, value, rest = 0) {
    const redraw = () => {
      this._sig = null;
      this._render();
    };
    // Never reported: back to what the camera says
    const drop = () => {
      this._lensWant = null;
      redraw();
    };
    this._lensWant = value;
    clearTimeout(this._lensTimer);
    clearTimeout(this._lensSend);
    // Still not there: a slow lens was read on its way, and its integration may not look again before a minute. Asked for
    // once, then shown as it is.
    const ask = () => {
      if (this._lensWant !== value) return;
      rcCall(this._hass, "homeassistant", "update_entity", { entity_id: entity }).then(() => {
        if (this._lensWant === value) this._lensTimer = setTimeout(drop, BM_LENS_READ_MS);
      });
    };
    const send = () => {
      this._lensTimer = setTimeout(ask, BM_LENS_WAIT_MS);
      rcCall(this._hass, entity.split(".")[0], "set_value", { entity_id: entity, value });
    };
    if (rest) this._lensSend = setTimeout(send, rest);
    else send();
    redraw();
  }

  // The slider: followed while it is dragged, sent once let go (each value is a move of the lens)
  _onLensInput(ev) {
    const input = ev.composedPath().find((n) => n.dataset?.lens);
    if (!input) return false;
    // The value asked for before the drag, not reported yet
    if (ev.type === "input" && !this._lensDrag) this._lensBefore = this._lensWant;
    this._lensDrag = ev.type === "input";
    if (this._lensDrag) {
      clearTimeout(this._lensTimer);
      this._lensWant = Number(input.value);
      input.style.setProperty("--v", this._lensPart(input.value, input.min, input.max));
      // Let go where it started, there is no change event
      this._lensAbort?.abort();
      this._lensAbort = new AbortController();
      const release = () => {
        this._lensAbort.abort();
        setTimeout(() => {
          if (!this._lensDrag) return;
          this._lensDrag = false;
          const redraw = () => {
            this._sig = null;
            this._render();
          };
          const before = this._lensBefore ?? null;
          this._lensWant = before;
          if (before != null)
            this._lensTimer = setTimeout(() => {
              if (this._lensWant !== before) return;
              this._lensWant = null;
              redraw();
            }, BM_LENS_WAIT_MS);
          redraw();
        });
      };
      for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, release, { signal: this._lensAbort.signal, capture: true });
    } else this._setLens(input.dataset.lens, Number(input.value));
    return true;
  }

  // − or + on a number: a tenth of its range
  _stepLens({ entity, dir }) {
    const { min, max, step, value } = this._lensRange(entity);
    const from = this._lensWant ?? value;
    if (!Number.isFinite(from)) return;
    const by = Math.max(step, Math.round((max - min) / 10 / step) * step);
    const to = Number(Math.max(min, Math.min(max, from + (dir === "in" ? by : -by))).toFixed(4));
    if (to !== from) this._setLens(entity, to, BM_LENS_SEND_MS);
  }

  // HD / SD as a two-way switch (ha-camera-card's): both options shown, the current one raised. For a camera whose
  // quality select switches its own stream (Tapo Cameras), so every viewer gets the choice; for a Frigate camera, its
  // sub-stream, for this browser alone (Frigate reads the camera itself: the select would change nothing here).
  _qualitySeg(m) {
    let hd = !this._sdOn();
    if (!this._frigate(m)?.sd) {
      const s = m.s("quality");
      if (!s || bmGone(s)) return "";
      const opts = (s.attributes?.options ?? []).map((o) => String(o).toLowerCase());
      if (!opts.includes("hd") || !opts.includes("sd")) return "";
      hd = String(s.state).toLowerCase() !== "sd";
    }
    const opt = (q, on) =>
      `<span class="opt${on ? " on" : ""}" data-v="quality" data-quality="${q}" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}">${q.toUpperCase()}</span>`;
    return `<span class="seg" role="radiogroup" title="${rcEsc(this._t("quality"))}" aria-label="${rcEsc(this._t("quality"))}">${opt("hd", hd)}${opt("sd", !hd)}</span>`;
  }

  // The HD / SD switch sits under the title, as in ha-camera-card's header for a single camera, in the folded mini card
  // too: only while the camera plays.
  _headSeg(m) {
    return this._videoShown(m) && this._videoMode(m) !== "none" ? this._qualitySeg(m) : "";
  }

  // The line under the title: the HD / SD switch, then the subtitle.
  // The plain header (`illustration: false`), on the full card and the mini card: the badge, the title and the pill,
  // the subtitle under them, the privacy toggle at the right.
  _plainHead(m, subHtml) {
    const c = this._config;
    return `<div class="head${c.navigation_path ? " nav" : ""}"${c.navigation_path ? ' role="link" tabindex="0"' : ""}>
            <div class="badge"><ha-icon icon="mdi:baby-carriage"></ha-icon></div>
            <div class="tt"><div class="trow"><div class="title">${rcEsc(c.title || this._t("title"))}</div><span class="pill"><span class="pt">${rcEsc(this._statusText(m))}</span></span></div>${this._subRow(m, subHtml)}</div>
            ${this._privacyToggle(m)}
          </div>`;
  }

  _subRow(m, sub) {
    const seg = this._headSeg(m);
    return seg ? `<div class="srow">${seg}${sub}</div>` : sub;
  }

  _frigate(m) {
    return bmFrigate(this._hass, m.roles.camera, this._config);
  }

  _frigateSource(m) {
    return bmFrigateSource(this._frigate(m), this._sdOn());
  }

  _sdOn() {
    if (this._sd === undefined) {
      try {
        this._sd = localStorage.getItem(BM_QUALITY_KEY) === "sd";
      } catch {
        this._sd = false; // No storage: HD, until it is switched
      }
    }
    return this._sd;
  }

  _setQuality(m, q) {
    if (this._frigate(m)?.sd) {
      if (this._sdOn() === (q === "sd")) return;
      if (this._full) this._before ??= { sd: this._sd };
      this._sd = q === "sd";
      try {
        if (!this._full) localStorage.setItem(BM_QUALITY_KEY, q);
      } catch {
        // Not kept
      }
      this._sig = null;
      this._render();
      return;
    }
    const s = m.s("quality");
    const option = (s?.attributes?.options ?? []).find((o) => String(o).toLowerCase() === q);
    if (!option || String(s.state).toLowerCase() === q) return;
    // Picked in fullscreen: until it is left, as on ha-camera; the header's switch is the lasting one
    if (this._full) this._before ??= { entity_id: m.roles.quality, option: s.state };
    rcCall(this._hass, "select", "select_option", { entity_id: m.roles.quality, option });
  }

  // `fullscreen_quality` (juju35/ha-camera#148): the camera's own quality select goes to hd or sd in fullscreen, and back
  // to what it was on the way out. In picture in picture, once its window closes: a new stream would close it.
  _fullQuality(on, now = false) {
    const m = this._items;
    if (on) {
      if (!m || this._videoMode(m) !== "live") return;
      const s = m.s("quality");
      const q = String(this._config.fullscreen_quality ?? "").toLowerCase();
      if (this._frigate(m)?.sd) {
        if (this._before || !["hd", "sd"].includes(q) || this._sdOn() === (q === "sd")) return;
        this._before = { sd: this._sd };
        this._sd = q === "sd";
        return;
      }
      const option = (s?.attributes?.options ?? []).find((o) => String(o).toLowerCase() === q);
      if (!option || bmGone(s) || this._before || String(s.state).toLowerCase() === q) return;
      this._before = { entity_id: m.roles.quality, option: s.state };
      rcCall(this._hass, "select", "select_option", { entity_id: m.roles.quality, option });
      return;
    }
    if (!this._before) return;
    const pip = globalThis.document?.pictureInPictureElement;
    if (!now && pip && bmFindMedia(this._skel?.vs, "video") === pip) {
      rcOn(pip, "leavepictureinpicture", () => this._full || this._fullQuality(false), { once: true });
      return;
    }
    const before = this._before;
    this._before = null;
    if ("sd" in before) {
      this._sd = before.sd;
      this._sig = null;
      if (!now) this._render();
      return;
    }
    rcCall(this._hass, "select", "select_option", before);
  }

  // The arrow keys on the HD / SD switch pick the other option (and keep the focus on it).
  _qualityKey(ev) {
    const radio = ev.composedPath().find((n) => n.dataset?.quality);
    if (!radio || !/^Arrow(Left|Right|Up|Down)$/.test(ev.key)) return false;
    ev.preventDefault();
    const q = radio.dataset.quality === "hd" ? "sd" : "hd";
    if (this._items) this._setQuality(this._items, q);
    radio.parentNode.querySelector(`[data-quality="${q}"]`)?.focus({ preventScroll: true });
    return true;
  }

  // The picture's label, bottom left, as ha-camera-card's: the red dot and Live (Connecting… until the stream shows), then an amber motion icon while the
  // motion sensor is on and an amber sound icon (a baby face when crying) while a sound is heard, both pulsing.
  // `tag`: a button in the compact view (it opens the live player), else a plain label.
  _liveLabel(m, tag = "span") {
    const motion = bmIsOn(m.s("motion"))
      ? `<span class="mot" role="img" aria-label="${rcEsc(this._t("v_motion"))}"><ha-icon icon="mdi:motion-sensor"></ha-icon></span>`
      : "";
    const heard = m.status === "crying" || m.status === "noise";
    const sound = heard
      ? `<span class="snd" role="img" aria-label="${rcEsc(this._statusText(m))}"><ha-icon icon="${m.status === "crying" ? "mdi:baby-face-outline" : "mdi:waveform"}"></ha-icon></span>`
      : "";
    const live = rcEsc(this._t("live"));
    // hide_overlay: live — the motion and sound marks alone, nothing without any
    if (tag === "span" && this._bare.has("live")) return motion || sound ? `<span class="lbl">${motion}${sound}</span>` : "";
    // On a still picture, the button that starts the live view
    if (tag === "button" && !this._allowed()) return `<span class="lbl"><ha-icon icon="mdi:video-off-outline"></ha-icon><span class="lt">${rcEsc(this._t("live_denied"))}</span>${motion}${sound}</span>`;
    if (tag === "button") return `<button class="lbl" data-k="live" title="${live}"><ha-icon icon="mdi:play"></ha-icon><span class="lt">${live}</span>${motion}${sound}</button>`;
    const said = this._plays ? `<span class="rec"></span><span class="lt">${live}</span>` : `<span class="lt">${rcEsc(this._t("connecting"))}</span>`;
    return `<span class="lbl">${said}${motion}${sound}</span>`;
  }

  // Why there is no picture
  _offWord(m) {
    return bmIsFrigate(this._hass, m.roles.camera) ? "frigate_down" : "st_offline";
  }

  // On the picture of the native camera, while it stands for the Frigate one
  _downMark(m) {
    return m.roles.frigate ? `<div class="fdown"><ha-icon icon="mdi:alert"></ha-icon><span>${rcEsc(this._t("frigate_down"))}</span></div>` : "";
  }

  _videoControls(m) {
    const cam = m.s("camera");
    const mode = this._videoMode(m);
    const btn = (v, icon, label, extra = "") => `<button class="gl vb" data-v="${v}" title="${rcEsc(label)}" aria-label="${rcEsc(label)}"${extra}><ha-icon icon="${icon}"></ha-icon></button>`;
    if (mode === "none") {
      const privacy = m.status === "privacy";
      if (!privacy && !bmGone(cam) && this._holds())
        return this._allowed()
          ? `<div class="vph"><button class="gl show ask" data-v="ask"><ha-icon icon="mdi:play-circle-outline"></ha-icon>${rcEsc(this._t("see_live"))}</button></div>`
          : `<div class="vph"><ha-icon icon="mdi:video-off-outline"></ha-icon><span>${rcEsc(this._t("live_denied"))}</span></div>`;
      return `<div class="vph"><ha-icon icon="${privacy ? "mdi:eye-off" : "mdi:cctv-off"}"></ha-icon><span>${rcEsc(this._t(privacy ? "privacy_on" : this._offWord(m)))}</span>
        ${privacy && m.roles.privacy ? `<button class="gl show" data-v="unprivacy">${rcEsc(this._t("show_camera"))}</button>` : ""}</div>`;
    }
    const bare = this._bare;
    const right = [
      mode === "live" && !bare.has("sound") ? btn("sound", this._muted !== false ? "mdi:volume-off" : "mdi:volume-high", this._t(this._muted !== false ? "sound_on" : "sound_off")) : "",
      mode === "live" && document.pictureInPictureEnabled && !bare.has("pip") ? btn("pip", "mdi:picture-in-picture-bottom-right", this._t("pip")) : "",
      bare.has("details") ? "" : btn("details", "mdi:information-outline", this._t("details")),
      // The way out of fullscreen always shows
      bare.has("full") && !this._full ? "" : btn("full", this._full ? "mdi:fullscreen-exit" : "mdi:fullscreen", this._t(this._full ? "close" : "fullscreen")),
    ].join("");
    const ptz = this._ptz(m);
    const lens = this._lens(m);
    const open = this._ptzOpen || this._full;
    const padOpen = ptz && open;
    // Classes rather than :has(): WebKit does not always follow it when the bar comes and goes
    const left = `<div class="vtl${lens && open && !this._full ? " up" : ""}">${mode === "live" ? this._liveLabel(m) : ""}${this._full && !this._bare.has("quality") ? this._qualitySeg(m) : ""}</div>`;
    const stop = m.roles.ptz_stop;
    const pad = padOpen
      ? `<div class="pad" role="group" aria-label="${rcEsc(this._t("ptz"))}">${BM_PTZ_DIRS.map((d) => {
          const id = ptz[d];
          // A button never pressed yet is unknown: it can be pressed
          const off = !id || (this._hass.states[id]?.state ?? "unavailable") === "unavailable";
          return `<button class="pa p-${d}${off ? " dis" : ""}" data-v="move" data-dir="${d}"${id ? ` data-entity="${rcEsc(id)}"` : ""}${stop ? ` data-stop="${rcEsc(stop)}"` : ""} title="${rcEsc(this._t(`ptz_${d}`))}" aria-label="${rcEsc(this._t(`ptz_${d}`))}"><ha-icon icon="${BM_PTZ_ICON[d]}"></ha-icon></button>`;
        }).join("")}</div>`
      : "";
    const presets = padOpen && !bare.has("preset") ? (m.s("preset")?.attributes?.options ?? []) : [];
    const select = presets.length
      ? `<select class="presetsel" data-v="preset" aria-label="${rcEsc(this._t("preset"))}"><option value="" disabled selected>${rcEsc(this._t("preset"))}</option>${presets.map((o) => `<option value="${rcEsc(o)}">${rcEsc(o)}</option>`).join("")}</select>`
      : "";
    const ptzBtn =
      (ptz || lens) && !this._full ? btn("ptz", ptz ? "mdi:arrow-all" : "mdi:magnify-plus-outline", this._t(ptz ? "ptz" : "lens"), ` aria-pressed="${!!this._ptzOpen}"`) : "";
    const talk = this._player?.canTalk && !bare.has("talk") ? btn("talk", "mdi:microphone", this._t("hold_talk"), ' aria-pressed="false"') : "";
    return `${left}${this._downMark(m)}<div class="vtr">${right}</div>${select}${pad}${lens && open ? this._lensBar(lens) : ""}<div class="vbr">${this._full || padOpen ? "" : talk}${ptzBtn}</div>${this._full ? this._fullButtons(m, !!padOpen, talk) : ""}`;
  }

  // Fullscreen: the night light, tracking and the alarm in the bottom right corner (above the pan / tilt pad), as
  // ha-camera-card's corner buttons; the alarm sounds only once confirmed at the top, and stops at once.
  _fullButtons(m, overPad, talk) {
    const one = (v, role, icon) => {
      const st = m.s(role);
      if (!st || this._bare.has(v)) return "";
      const on = bmIsOn(st);
      // A siren whose state the camera does not report (unknown) can still be sounded
      const off = v === "siren" ? st.state === "unavailable" : bmGone(st);
      const label = v === "siren" ? this._t(on ? "siren_on" : "siren_off") : this._t(`a_${v}`);
      return `<button class="gl vb fb f-${v}${on ? " on" : ""}${off ? " dis" : ""}" data-v="${v}" aria-pressed="${on}" title="${rcEsc(label)}" aria-label="${rcEsc(label)}"><ha-icon icon="${icon}"></ha-icon></button>`;
    };
    const buttons = [talk, one("light", "night_light", "mdi:lightbulb-night"), one("track", "track", "mdi:target-account"), one("siren", "siren", "mdi:alarm-light")].join("");
    const ask =
      this._sirenAsk && m.roles.siren
        ? `<div class="sask" role="alertdialog" aria-label="${rcEsc(this._t("siren_ask"))}"><ha-icon icon="mdi:alarm-light"></ha-icon><span>${rcEsc(this._t("siren_ask"))}</span>` +
          `<button class="sb yes" data-v="siren_yes">${rcEsc(this._t("siren_yes"))}</button><button class="sb" data-v="siren_no">${rcEsc(this._t("cancel"))}</button></div>`
        : "";
    return `${buttons ? `<div class="vfb${overPad ? " op" : ""}">${buttons}</div>` : ""}${ask}`;
  }

  // The alarm's question, open or closed; it closes by itself after BM_SIREN_ASK_MS.
  _askSiren(open) {
    clearTimeout(this._sirenTimer);
    this._sirenAsk = open;
    if (open)
      this._sirenTimer = setTimeout(() => {
        this._sirenAsk = false;
        this._sig = null;
        this._render();
      }, BM_SIREN_ASK_MS);
  }

  _onVideoClick(ev) {
    const m = this._items;
    if (!m) return;
    const b = ev.composedPath().find((n) => n.dataset?.v);
    // The tap that brings the faded controls back does nothing else; a second one right after still zooms in
    const revealed = !!this._idle?.revealed && !!ev.detail && this._videoMode(m) !== "none";
    if (!b) {
      if (this._videoMode(m) !== "none") this._tapPicture(ev, revealed);
      return;
    }
    if (revealed) return;
    ev.stopPropagation();
    const v = b.dataset.v;
    // Held, not tapped (_onTalk)
    if (v === "talk") return;
    if (v === "lens_swap") return this._swapLens();
    if (v === "lens_fold") return this._foldLens(true);
    if (v === "lens_open") return this._lens2.open();
    if (v === "move" || v === "lens") {
      // From the keyboard (Enter / Space): one step; the pointer moves on its press (_onPtzDown).
      if (ev.detail === 0 && !b.classList?.contains("dis")) this._nudge(b.dataset);
      return;
    }
    // The preset list, or the optical zoom's bar between its buttons
    if (v === "preset" || v === "lensbar") return;
    if (v === "unzoom") return this._pic.reset();
    if (v === "sound") this._muted = this._muted === false;
    else if (v === "quality") this._setQuality(m, b.dataset.quality);
    else if (v === "pip") this._pip();
    else if (v === "details") rcMoreInfo(this, m.roles.camera);
    else if (v === "full") return this._toggleFull();
    else if (v === "ptz") this._ptzOpen = !this._ptzOpen;
    else if (v === "ask") {
      this._asked = this._allowed();
      // The button goes, the video keeps the focus
      this._skel.vid.focus({ preventScroll: true });
    } else if (v === "unprivacy") rcCall(this._hass, "switch", "turn_off", { entity_id: m.roles.privacy });
    else if (v === "light" || v === "track") {
      if (!b.classList?.contains("dis")) this._act(v);
    } else if (v === "siren") {
      if (b.classList?.contains("dis")) return;
      if (bmIsOn(m.s("siren"))) rcCall(this._hass, "siren", "turn_off", { entity_id: m.roles.siren });
      else this._askSiren(true);
    } else if (v === "siren_yes") {
      rcCall(this._hass, "siren", "turn_on", { entity_id: m.roles.siren });
      this._askSiren(false);
    } else if (v === "siren_no") this._askSiren(false);
    this._sig = null;
    this._render();
  }

  // A tap on the picture: fullscreen and back; a double tap zooms in on that point, and back. A tap waits a moment for
  // a second one; assistive tools (no pointer: detail 0) do not.
  _tapPicture(ev, revealed = false) {
    if (!ev.detail || !this._pic) return this._toggleFull();
    // The end of a pinch or of a drag, not a tap
    if (this._pic.moved) return;
    if (this._tap) {
      this._dropTap();
      this._pic.toggle(ev.clientX, ev.clientY);
    } else
      this._tap = setTimeout(() => {
        this._tap = null;
        if (!revealed) this._toggleFull();
      }, BM_DOUBLE_TAP_MS);
  }

  _dropTap() {
    clearTimeout(this._tap);
    this._tap = null;
  }

  // A preset chosen: the camera goes there; the list shows its placeholder again.
  _onPreset(ev) {
    const sel = ev.composedPath().find((n) => n.dataset?.v === "preset");
    if (!sel?.value) return;
    rcCall(this._hass, "select", "select_option", { entity_id: this._items.roles.preset, option: sel.value });
    sel.value = "";
  }

  // An arrow pressed: one step, then one every BM_PTZ_REPEAT_MS while held; with a stop button, one continuous move
  // from the press, stopped at the release.
  _onPtzDown(ev) {
    if (this._onTalk(ev)) return;
    if (!(ev.button > 0) && ev.composedPath().some((n) => n.dataset?.v === "lens_open")) this._lens2.press();
    const b = ev.composedPath().find((n) => n.dataset?.v === "move" || n.dataset?.v === "lens");
    if (!b || ev.button > 0) return;
    ev.preventDefault?.();
    this._stopRepeat();
    const data = { ...b.dataset };
    if (b.classList.contains("dis") || !data.entity) return;
    this._move(data);
    this._held = data;
    if (!data.stop)
      this._repeat = setTimeout(() => {
        this._repeat = setInterval(() => this._move(data), BM_PTZ_REPEAT_MS);
      }, BM_PTZ_HOLD_MS);
    this._repeatAbort = new AbortController();
    const opts = { signal: this._repeatAbort.signal };
    const stop = () => this._stopRepeat();
    window.addEventListener("pointerup", stop, opts);
    window.addEventListener("pointercancel", stop, opts);
  }

  _stopRepeat() {
    if (this._held?.stop) rcCall(this._hass, "button", "press", { entity_id: this._held.stop });
    clearTimeout(this._repeat);
    clearInterval(this._repeat);
    this._repeat = null;
    this._held = null;
    this._repeatAbort?.abort();
    this._repeatAbort = null;
  }

  _move(data) {
    if (data.level) this._stepLens(data);
    else if (data.entity) rcCall(this._hass, "button", "press", { entity_id: data.entity });
  }

  // One step from the keyboard: a continuous move is stopped shortly after
  _nudge(data) {
    const { stop } = data;
    this._move(data);
    if (stop) setTimeout(() => rcCall(this._hass, "button", "press", { entity_id: stop }), BM_PTZ_HOLD_MS);
  }

  // Arrow keys move the camera while the pad is shown (always in fullscreen); not in the preset list nor on the optical
  // zoom's slider.
  _onVideoKey(ev) {
    if (this._qualityKey(ev)) return;
    if ((ev.key === "Enter" || ev.key === " ") && this._onTalk(ev)) return;
    const dir = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[ev.key];
    if (!dir || ev.composedPath().some((n) => n.localName === "select" || n.localName === "input")) return;
    const b = this._skel?.vctl.querySelector(`.pa.p-${dir}`);
    if (!b || b.classList.contains("dis")) return;
    ev.preventDefault();
    this._nudge(b.dataset);
  }

  // Fullscreen: the browser's own on the video, else (iPhone) the video covering the screen; the screen stays awake.
  async _toggleFull(on) {
    if (on === undefined) {
      // A second click while the browser is still opening it: the same request
      if (this._opensFull) return;
      on = !this._full;
    }
    // Escape or the button right after a tap: that tap does not turn it round again
    this._dropTap();
    // Fullscreen, in and out, starts from the whole picture
    if (this._pic?.k > 1) this._pic.reset();
    const vid = this._skel?.vid;
    if (on) {
      this._back = bmKeepScroll(vid);
      this._full = true;
      this._pseudo = !(vid?.requestFullscreen && document.fullscreenEnabled);
      if (!this._pseudo) {
        this._opensFull = true;
        const refused = await vid.requestFullscreen().then(
          () => false,
          () => true,
        );
        this._opensFull = false;
        // Closed meanwhile (the card left): the browser's too
        if (!this._full) {
          if (!refused) await document.exitFullscreen?.().catch(() => {});
          return;
        }
        this._pseudo = refused;
      }
      this._wake(true);
      this._fullQuality(true);
    } else {
      if (document.fullscreenElement) await document.exitFullscreen?.().catch(() => {});
      this._full = false;
      this._pseudo = false;
      this._wake(false);
      this._fullQuality(false);
      this._backInPage();
    }
    this._idle?.wake();
    this._sig = null;
    this._render();
    if (!this._full) this._back?.();
  }

  // In a dashboard, an ancestor of the card (a section, a theme's transform, filter or backdrop-filter, containment)
  // holds the position: fixed video inside the card, as in the Home Assistant app where the browser's fullscreen is
  // not offered. The video is raised to the top layer as a popover, which no ancestor confines; it stays in place in
  // the page, so its stream keeps playing.
  _topLayer(vid, on) {
    if (typeof vid?.showPopover !== "function") return;
    try {
      if (on) {
        vid.setAttribute("popover", "manual");
        if (!vid.matches(":popover-open")) vid.showPopover();
      } else if (vid.hasAttribute("popover")) {
        if (vid.matches(":popover-open")) vid.hidePopover();
        vid.removeAttribute("popover");
      }
    } catch (_e) {
      vid.removeAttribute("popover");
    }
  }

  _wake(on) {
    if (!on) {
      this._wakeLock?.release?.().catch?.(() => {});
      this._wakeLock = null;
      return;
    }
    if (this._wakeLock || !globalThis.navigator?.wakeLock?.request) return;
    globalThis.navigator.wakeLock
      .request("screen")
      .then((lock) => (this._wakeLock = lock))
      .catch(() => {});
  }

  async _pip() {
    const video = bmFindMedia(this._skel?.vs, "video");
    if (!video) return;
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {
      // Not allowed (no user gesture, MJPEG): nothing to do.
    }
  }

  _act(k) {
    const m = this._items;
    const id = (role) => m.roles[role];
    if (k === "light") rcCall(this._hass, "light", "toggle", { entity_id: id("night_light") });
    else if (k === "mute" || k === "track" || k === "privacy") rcCall(this._hass, "switch", "toggle", { entity_id: id(k) });
    else if (k === "lullaby") {
      const e = id("lullaby");
      const domain = e.split(".")[0];
      if (domain === "media_player") rcCall(this._hass, "media_player", "media_play_pause", { entity_id: e });
      else if (domain === "script") rcCall(this._hass, "script", "turn_on", { entity_id: e });
      else rcCall(this._hass, "homeassistant", "toggle", { entity_id: e });
    } else if (k === "live") {
      // Fullscreen live video, or the camera's details when the card shows no video.
      if (this._holds()) {
        if (!this._allowed()) return;
        this._asked = true;
      }
      if (this._videoMode(m) !== "none") this._toggleFull(true);
      else rcMoreInfo(this, id("camera"));
    } else if (k === "tonight") {
      this._open = !this._open;
      this._sig = null;
      this._render();
    }
  }

  _bindAfter(root) {
    for (const b of root.querySelectorAll("[data-k]") || []) {
      const k = b.dataset.k;
      const role = { light: "night_light", lullaby: "lullaby", mute: "mute", track: "track", privacy: "privacy" }[k];
      if (role) {
        // Tap: toggle; hold: the entity's details (the night light's brightness).
        this._bindPress(b, { onTap: () => this._act(k), onHold: () => rcMoreInfo(this, this._items.roles[role]) });
      } else {
        rcOn(b, "click", (ev) => {
          ev.stopPropagation();
          this._act(k);
        });
      }
    }
    for (const b of root.querySelectorAll(".btile[data-id], .ln[data-id], .det[data-id]") || []) rcOn(b, "click", () => rcMoreInfo(this, b.dataset.id));
    // The header's HD / SD switch (under the title): a tap picks the option (not the header's navigation), the arrow keys the other one
    for (const seg of root.querySelectorAll(".head .srow > .seg") || []) {
      rcOn(seg, "click", (ev) => {
        ev.stopPropagation();
        const q = ev.target.closest?.("[data-quality]")?.dataset.quality;
        if (q && this._items) this._setQuality(this._items, q);
      });
      rcOn(seg, "keydown", (ev) => {
        ev.stopPropagation();
        this._qualityKey(ev);
      });
    }
  }

  static styles = `${SCENE_STYLES}
    ha-card { --c: var(--rc-ok); }
    ha-card.lvl-ok { --c: #1d9e75; } ha-card.lvl-warn { --c: #ba7517; } ha-card.lvl-alert { --c: var(--rc-alert); } ha-card.lvl-off { --c: #888780; }
    .t-amber { --t: #ba7517; } .t-blue { --t: #378add; } .t-teal { --t: #1d9e75; } .t-red { --t: #e24b4a; } .t-pink { --t: #d4537e; } .t-purple { --t: #7f77dd; } .t-gray { --t: #888780; }
    .v-ok { --v: #639922; } .v-warn { --v: #ba7517; } .v-alert { --v: #e24b4a; } .v-idle { --v: #888780; }
    .tt { flex: 1 1 0; min-width: 5ch; display: flex; flex-direction: column; }
    .tt .title { flex: none; }
    .subt { font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    :host([hide-title]) .head .tt { visibility: hidden; }
    button { font: inherit; }
    .vid { position: relative; margin-top: 12px; border-radius: 10px; overflow: hidden; aspect-ratio: 16 / 9; width: 100%;
           background: #17152e; cursor: pointer; outline: none; }
    .vid[hidden] { display: none; }
    /* Its own width: what is over it answers to it, in fullscreen too */
    .vid { container-type: inline-size; }
    /* Edge to edge, as the compact view's picture: right under the banner, the card's padding cancelled */
    .vid:not(.full) { margin: 12px -12px 0; width: calc(100% + 24px); border-radius: 0; }
    .top:has(> .banner) + .vid:not(.full) { margin-top: 0; }
    .vs, .vs > * { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
    .vs > img { object-fit: cover; }
    :is(.vid.full, .vid:fullscreen) { aspect-ratio: auto; border-radius: 0; background: #000; cursor: default; }
    .vid.full .vs > img { object-fit: contain; }
    /* Zoomed: the picture alone is scaled, under the controls. One finger scrolls the page until then. */
    .vid { touch-action: pan-x pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    .vid[zoomed] { touch-action: none; cursor: grab; }
    .vid[zoomed]:active { cursor: grabbing; }
    .vid > .vs { transform-origin: 0 0; }
    .vid[zoom-ease] > .vs { transition: transform .2s ease-out; }
    @media (prefers-reduced-motion: reduce) { .vid[zoom-ease] > .vs { transition: none; } }
    .vs > bm-camera-stream > * { display: block; width: 100%; height: 100%; --video-max-height: 100%; }
    .vid.pseudo { position: fixed; inset: 0; z-index: 9999; margin: 0; }
    .vid.pseudo:popover-open { width: 100%; height: 100%; max-width: none; max-height: none; padding: 0; border: 0; color: inherit; }
    .vid.pseudo::backdrop { background: #000; }
    ha-card.pfs { container-type: normal; contain: none; overflow: visible; }
    .vctl { position: absolute; inset: 0; pointer-events: none; }
    .vctl > * { pointer-events: auto; }
    .fdown { position: absolute; left: 8px; bottom: 40px; max-width: calc(100% - 60px); box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px 3px 8px;
      border-radius: 999px; font-size: 12px; font-weight: 500; line-height: 18px; color: #fff; pointer-events: none; background: rgba(15,15,22,.55); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
    .fdown span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .fdown ha-icon { --mdc-icon-size: 14px; flex: none; color: #ffb74d; }
    .vid.full .fdown { font-size: 15px; left: max(16px, env(safe-area-inset-left)); bottom: calc(max(16px, env(safe-area-inset-bottom)) + 42px); }
    .vtl { position: absolute; left: 8px; bottom: 8px; display: flex; gap: 6px; pointer-events: none; }
    /* The picture's label, as ha-camera-card's */
    .lbl { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 3px 10px 3px 8px;
           border-radius: 999px; font-size: 12px; font-weight: 500; line-height: 18px; color: #fff; background: rgba(14,16,20,.46);
           -webkit-backdrop-filter: blur(10px) saturate(1.3); backdrop-filter: blur(10px) saturate(1.3); }
    .lbl .rec { animation: bm-live 2.4s ease-in-out infinite; }
    .lbl .lt { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .lbl .mot, .lbl .snd { display: inline-flex; flex: none; color: var(--warning-color, #ffa600); animation: bm-motion 1.2s ease-in-out infinite; }
    .lbl ha-icon { --mdc-icon-size: 14px; }
    .vid.full .lbl ha-icon { --mdc-icon-size: 18px; }
    button.lbl { cursor: pointer; pointer-events: auto; }
    button.lbl:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 1px; }
    @keyframes bm-live { 50% { opacity: .35; } }
    @keyframes bm-motion { 50% { opacity: .45; transform: scale(.82); } }
    @media (prefers-reduced-motion: reduce) { .lbl .rec, .lbl .mot, .lbl .snd { animation: none; } }
    .vtr { position: absolute; right: 8px; top: 8px; display: flex; gap: 6px; }
    .vbr { position: absolute; right: 8px; bottom: 8px; display: flex; gap: 6px; }
    .gl { all: unset; position: relative; box-sizing: border-box; display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: #fff;
          background: rgba(20,20,30,.38); box-shadow: inset 0 0 0 1px rgba(255,255,255,.25); backdrop-filter: blur(4px); border-radius: 999px; }
        .rec { width: 6px; height: 6px; border-radius: 50%; background: #e24b4a; }
    .vb { width: 30px; height: 30px; justify-content: center; cursor: pointer; }
    .seg { display: inline-flex; padding: 2px; gap: 2px; border-radius: 12px; background: rgba(15,15,22,.55); box-shadow: inset 0 0 0 1px rgba(255,255,255,.25);
           backdrop-filter: blur(4px); pointer-events: auto; }
    .opt { font-size: 11px; font-weight: 600; letter-spacing: .02em; line-height: 18px; padding: 0 8px; border-radius: 10px; cursor: pointer;
           color: rgba(255,255,255,.8); user-select: none; -webkit-user-select: none; }
    .opt.on { background: #fff; color: #1b1b22; box-shadow: 0 1px 2px rgba(0,0,0,.18); cursor: default; }
    .opt:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
    /* Under the title, before the subtitle (ha-camera-card's place and look for a single camera): the raised option in
       the accent colour */
    .srow { display: flex; align-items: center; gap: 8px; min-width: 0; margin-top: 3px; }
    .srow > .subt { flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .srow > .seg { flex: none; backdrop-filter: none; background: var(--secondary-background-color, rgba(128,128,128,.12)); box-shadow: none; }
    .srow > .seg .opt { color: var(--secondary-text-color); }
    .srow > .seg .opt.on { background: var(--card-background-color, #fff); color: var(--primary-color, #03a9f4); }
    .banner .srow > .seg { background: rgba(255,255,255,.6); box-shadow: inset 0 0 0 1px rgba(13,42,69,.1); }
    .banner .srow > .seg .opt { color: var(--bs); }
    .banner .srow > .seg .opt.on { background: #fff; }
    .banner.night .srow > .seg, .st-offline .banner .srow > .seg { background: rgba(255,255,255,.12); box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); }
    .banner.night .srow > .seg .opt.on { background: rgba(255,255,255,.92); color: #262262; }
    /* With the switch, a narrow header gives the nursery less room (its window goes first) so the title keeps its own */
    .banner:has(.srow > .seg) { --sw: clamp(84px, 100% - 250px, min(200px, 56%)); }
    /* Fullscreen: Live and the HD / SD switch at the bottom left, as ha-camera-card's fullscreen */
    .vid.full .vtl { top: auto; left: max(16px, env(safe-area-inset-left)); bottom: max(16px, env(safe-area-inset-bottom)); align-items: center; }
    /* The night light, tracking and the alarm: bottom right, above the pan / tilt pad when it shows */
    .vfb { position: absolute; right: max(16px, env(safe-area-inset-right)); bottom: max(16px, env(safe-area-inset-bottom)); display: flex; gap: 8px; }
    .vfb.op { bottom: calc(max(16px, env(safe-area-inset-bottom)) + 132px + 12px); }
    .vfb .fb { width: 40px; height: 40px; }
    .vfb .fb ha-icon { --mdc-icon-size: 20px; }
    .vfb .fb:not(.on) { color: rgba(255,255,255,.6); }
    .vfb .f-light.on { color: #fac775; }
    .vfb .f-track.on { color: var(--primary-color, #03a9f4); }
    .vfb .f-siren.on ha-icon { color: #ff5a52; animation: bm-siren .8s ease-in-out infinite; }
    .vfb .fb.dis { opacity: .45; cursor: default; }
    @keyframes bm-siren { 50% { opacity: .45; transform: scale(.82); } }
    @media (prefers-reduced-motion: reduce) { .vfb .f-siren.on ha-icon { animation: none; } }
    /* The alarm's question, at the top */
    .sask { position: absolute; top: max(16px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 3; display: flex; align-items: center; gap: 8px;
            max-width: calc(100% - 32px); box-sizing: border-box; padding: 6px 6px 6px 12px; border-radius: 20px; background: rgba(14,16,20,.82);
            box-shadow: inset 0 0 0 1px rgba(255,255,255,.25); color: #fff; font-size: 13px; backdrop-filter: blur(10px); }
    .sask ha-icon { --mdc-icon-size: 18px; color: #ff5a52; flex: none; }
    .sask span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sask .sb { all: unset; flex: none; padding: 4px 12px; border-radius: 14px; cursor: pointer; box-shadow: inset 0 0 0 1px rgba(255,255,255,.3); }
    .sask .sb.yes { color: #ff5a52; box-shadow: inset 0 0 0 1px rgba(255,90,82,.6); }
    .sask .sb:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
    /* …and the preset list goes up to the top left, out of their way (as in ha-camera-card's fullscreen) */
    .vid.full .presetsel { bottom: auto; top: max(16px, env(safe-area-inset-top)); left: max(16px, env(safe-area-inset-left)); }
    .gl ha-icon { --mdc-icon-size: 16px; }
    .vb[aria-pressed="true"] { color: #fac775; }
    .gl:focus-visible, .pa:focus-visible, .presetsel:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
    @media (hover: hover) { .vid:not(.full):not(:hover):not(:focus-within) .vtr, .vid:not(.full):not(:hover):not(:focus-within) .vbr { opacity: 0; } }
    .vtr, .vbr { transition: opacity .2s; }
    .vph { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
           color: #b4b2a9; font-size: 13px; cursor: default; }
    .vph ha-icon { --mdc-icon-size: 36px; }
    /* overlay_timeout: everything over the video fades out, but a motion or a sound heard; it cannot be pressed then */
    .lbl, .vtl .seg, .pad, .lens, .presetsel, .vfb, .lfold, .lpill { transition: opacity .3s; }
    .vid[idle] :is(.lbl:not(:has(.mot, .snd)), .vtl .seg, .vtr, .vbr, .pad, .lens, .presetsel, .vfb, .unzoom, .lfold, .lpill) { opacity: 0; }
    .vid[locked] :is(.lens2, .vtl .seg, .vtr, .vbr, .pad, .lens, .presetsel, .vfb, .unzoom) { pointer-events: none; }
    .vid.full[idle] { cursor: none; }
    .gl.ask { display: inline-flex; align-items: center; gap: 6px; } .vph .ask ha-icon { --mdc-icon-size: 20px; }
    .gl.show { padding: 5px 12px; font-size: 12px; cursor: pointer; }
    /* The zoom level, top left (under the preset list when it shows): a tap goes back to the whole picture */
    .unzoom { position: absolute; top: 8px; left: 8px; height: 30px; min-width: 46px; justify-content: center; padding: 0 8px; font-size: 13px; font-weight: 500;
              font-variant-numeric: tabular-nums; cursor: pointer; }
    .unzoom[hidden] { display: none; }
    .vctl:has(.presetsel) + .unzoom { top: 44px; }
    .vid.full .unzoom { top: max(16px, env(safe-area-inset-top)); left: max(16px, env(safe-area-inset-left)); height: 40px; font-size: 15px; }
    .vid.full .vctl:has(.presetsel) + .unzoom { top: calc(max(16px, env(safe-area-inset-top)) + 38px); }
    /* The second lens of a dual lens camera, top left: a still picture, the button that folds it, and the pill left then
       (alone too on a video without room for the picture: BM_LENS_ROOM) */
    .lens2 { --l2: min(190px, 36cqw); position: absolute; top: 8px; left: 8px; z-index: 1; }
    .lens2[hidden], .vid[zoomed]:not(.full) > .vctl:has(.pad) ~ .lens2 { display: none; }
    .inset { all: unset; position: relative; display: block; width: var(--l2); box-sizing: border-box; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 9px; cursor: pointer;
             color: rgba(255,255,255,.7); background: #1b1e23; border: 2px solid rgba(255,255,255,.9); box-shadow: 0 2px 10px rgba(0,0,0,.35); -webkit-tap-highlight-color: transparent; }
    .inset img { display: block; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
    .inset ha-icon { visibility: hidden; position: absolute; inset: 0; margin: auto; width: 20px; height: 20px; --mdc-icon-size: 20px; }
    .lens2:is(.off, .ko) .inset img { visibility: hidden; } .lens2:is(.off, .ko) .inset ha-icon { visibility: visible; }
    .lname { position: absolute; left: 4px; bottom: 4px; max-width: calc(100% - 8px); box-sizing: border-box; padding: 0 8px; border-radius: 999px; font-size: 11px; font-weight: 500; line-height: 17px; color: #fff;
             background: rgba(14,16,20,.6); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .gl.lfold { position: absolute; top: 4px; left: calc(var(--l2) - 34px); }
    .gl.lpill { display: none; gap: 6px; height: 30px; max-width: 45cqw; padding: 0 12px 0 9px; font-size: 12px; font-weight: 500; cursor: pointer; touch-action: manipulation;
                user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
    .lpill ha-icon { flex: none; } .lpill span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .inset:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
    .lens2.folded :is(.inset, .gl.lfold) { display: none; } .lens2.folded .gl.lpill { display: inline-flex; }
    @container (max-width: 339px) { .lens2 :is(.inset, .gl.lfold) { display: none; } .lens2 .gl.lpill { display: inline-flex; } }
    .vctl:has(.presetsel) ~ .lens2 { top: 44px; }
    .vid[zoomed] .lens2 { margin-top: 44px; }
    .vid.full .lens2 { --l2: clamp(140px, 26cqw, 320px); top: max(16px, env(safe-area-inset-top)); left: max(16px, env(safe-area-inset-left)); }
    .vid.full .vctl:has(.presetsel) ~ .lens2 { top: calc(max(16px, env(safe-area-inset-top)) + 38px); }
    .vid.full .gl.lfold { width: 40px; height: 40px; left: calc(var(--l2) - 44px); }
    .vid.full .gl.lpill { height: 40px; font-size: 14px; padding: 0 16px 0 12px; }
    .vid.full .lname { font-size: 13px; line-height: 20px; }
    /* Hold to talk: red once the camera hears, pulsing until then; larger in fullscreen */
    [data-v="talk"], [data-p="talk"] { touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    :is([data-v="talk"], [data-p="talk"]):is(.held, .on) { color: #ff5a52; box-shadow: inset 0 0 0 1px rgba(255,90,82,.8); }
    :is([data-v="talk"], [data-p="talk"]).held:not(.on) ha-icon { animation: bm-siren .8s ease-in-out infinite; }
    :is([data-v="talk"], [data-p="talk"]).dis { opacity: .45; cursor: default; }
    @media (prefers-reduced-motion: reduce) { :is([data-v="talk"], [data-p="talk"]) ha-icon { animation: none !important; } }
    .vfb { align-items: center; }
    .vfb [data-v="talk"] { width: 56px; height: 56px; } .vfb [data-v="talk"] ha-icon { --mdc-icon-size: 26px; }
    /* The round pan / tilt pad, bottom right, light enough to see through. */
    .pad { position: absolute; right: 8px; bottom: 44px; width: 108px; height: 108px; border-radius: 50%;
           background: rgba(20,20,30,.28); box-shadow: inset 0 0 0 1px rgba(255,255,255,.22); backdrop-filter: blur(3px); }
    .vid.full .pad { bottom: 16px; right: 16px; width: 132px; height: 132px; }
    .pa { all: unset; position: absolute; width: 36px; height: 36px; display: grid; place-items: center; border-radius: 50%; color: #fff; cursor: pointer;
          touch-action: none; user-select: none; -webkit-user-select: none; }
    .pa:active { background: rgba(255,255,255,.22); }
    .pa ha-icon { --mdc-icon-size: 26px; }
    .pa.dis { opacity: .35; cursor: default; }
    .p-up { top: 2px; left: calc(50% - 18px); } .p-down { bottom: 2px; left: calc(50% - 18px); }
    .p-left { left: 2px; top: calc(50% - 18px); } .p-right { right: 2px; top: calc(50% - 18px); }
    /* Its own look and chevron: WebKit may paint its native light control under the white text */
    .presetsel { position: absolute; left: 8px; top: 8px; max-width: calc(100% - 140px); height: 30px; padding: 0 28px 0 12px; border-radius: 15px;
                 -webkit-appearance: none; appearance: none; text-overflow: ellipsis;
                 border: 1px solid rgba(255,255,255,.3); color: #fff; font: inherit; font-size: 12px;
                 background: url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 10 6%22%3E%3Cpath d=%22M1 1l4 4 4-4%22 fill=%22none%22 stroke=%22%23fff%22 stroke-width=%221.6%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22/%3E%3C/svg%3E") no-repeat right 11px center / 10px 6px rgba(20,20,30,.5); }
    .presetsel option { color: #000; }
    /* Optical zoom: a bar at the bottom, the label above it; bottom centre in fullscreen, above the pad on a phone */
    .lens { position: absolute; left: 8px; bottom: 8px; width: min(220px, calc(100% - 62px)); height: 30px; box-sizing: border-box; display: flex; align-items: center;
            border-radius: 999px; color: #fff; background: rgba(20,20,30,.38); box-shadow: inset 0 0 0 1px rgba(255,255,255,.25); backdrop-filter: blur(4px); }
    .lens:not(:has(input)) { width: auto; }
    .vtl.up { bottom: 46px; }
    .lz { all: unset; flex: none; width: 34px; height: 100%; display: grid; place-items: center; border-radius: 999px; color: #fff; cursor: pointer;
          touch-action: none; user-select: none; -webkit-user-select: none; }
    .lz ha-icon { --mdc-icon-size: 18px; }
    .lz:active { background: rgba(255,255,255,.22); }
    .lz:focus-visible, .lens input:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; border-radius: 999px; }
    .lz.dis, .lens input:disabled { opacity: .35; cursor: default; }
    .lens input { -webkit-appearance: none; appearance: none; flex: 1; min-width: 0; width: 0; height: 100%; margin: 0; padding: 0; background: none; cursor: pointer; touch-action: none; }
    .lens input::-webkit-slider-runnable-track { height: 2px; border-radius: 2px; background: linear-gradient(to right, #fff var(--v, 0%), rgba(255,255,255,.35) var(--v, 0%)); }
    .lens input::-moz-range-track { height: 2px; border-radius: 2px; background: linear-gradient(to right, #fff var(--v, 0%), rgba(255,255,255,.35) var(--v, 0%)); }
    .lens input::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 12px; margin-top: -5px; border: 0; border-radius: 50%; background: #fff; }
    .lens input::-moz-range-thumb { width: 12px; height: 12px; border: 0; border-radius: 50%; background: #fff; }
    @media (pointer: coarse) { .lens { height: 36px; } .vtl.up { bottom: 52px; } }
    .vid.full .lens { left: 50%; bottom: max(16px, env(safe-area-inset-bottom)); height: 40px; transform: translateX(-50%); }
    .vid.full .lens:has(input) { width: 240px; }
    .vid.full .lz { width: 44px; }
    @media (max-width: 767px) {
      .vid.full .lens { left: auto; right: max(16px, env(safe-area-inset-right)); bottom: calc(max(16px, env(safe-area-inset-bottom)) + 48px); transform: none; }
      .vid.full .lens:has(input) { width: 200px; }
      .vid.full .pad + .lens { bottom: calc(max(16px, env(safe-area-inset-bottom)) + 132px + 12px); }
      .vid.full .lens ~ .vfb.op { bottom: calc(max(16px, env(safe-area-inset-bottom)) + 132px + 64px); }
    }
    .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
    .btile { all: unset; position: relative; box-sizing: border-box; min-width: 0; cursor: pointer; display: flex; flex-wrap: wrap; align-items: center;
            gap: 8px; padding: 8px 9px; border-radius: 10px; background: color-mix(in srgb, var(--t) 7%, var(--secondary-background-color, rgba(127,127,127,.08))); }
    .btile:focus-visible, .act:focus-visible, .fh:focus-visible, .ln:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
    .ti { flex: none; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; color: var(--t);
          background: color-mix(in srgb, var(--t) 16%, transparent); }
    .ti ha-icon { --mdc-icon-size: 16px; }
    .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .tn { font-size: 13px; font-weight: 500; color: var(--primary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tv { font-size: 11px; color: color-mix(in srgb, var(--v) 70%, var(--primary-text-color, #212121)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    ha-card.dk .tv { color: color-mix(in srgb, var(--v) 65%, #fff); }
    .dot { position: absolute; top: 7px; right: 7px; width: 7px; height: 7px; border-radius: 50%; background: var(--v); }
    .rg { position: relative; flex: 1 0 100%; height: 4px; border-radius: 2px; background: var(--divider-color, rgba(127,127,127,.25)); }
    .rg span { position: absolute; top: 0; bottom: 0; border-radius: 2px; background: color-mix(in srgb, var(--t) 55%, transparent); }
    .rg em { position: absolute; top: -3px; width: 2px; height: 10px; margin-left: -1px; border-radius: 1px; background: var(--primary-text-color); }
    .sec { display: flex; justify-content: space-between; gap: 8px; margin: 12px 0 5px; font-size: 11px; color: var(--secondary-text-color); }
    .sec span:last-child { text-align: right; }
    .rb { display: flex; align-items: flex-end; gap: 3px; height: 36px; }
    .rb span { flex: 1; border-radius: 3px; }
    .rb .r1 { background: #5dcaa5; } .rb .r2 { background: #ef9f27; } .rb .r3 { background: #e24b4a; }
    .rbx, .nx { display: flex; justify-content: space-between; margin-top: 3px; font-size: 11px; color: var(--secondary-text-color); }
    .acts { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; margin-top: 12px; }
    .act { all: unset; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 0;
           border-radius: 10px; background: transparent; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--primary-text-color, #212121) 18%, transparent);
           font-size: 11px; font-weight: 500; color: var(--secondary-text-color); touch-action: pan-y; user-select: none; -webkit-user-select: none; --a: #ba7517; }
    .act ha-icon { --mdc-icon-size: 18px; }
    .act span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 2px; box-sizing: border-box; }
    /* ha-* charter: no fill; the one on with an accent outline, its icon in the accent colour and its text 40 % accent. */
    .act.on { color: color-mix(in srgb, var(--a) 40%, var(--primary-text-color, #212121)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--a) 60%, transparent); }
    .act.on ha-icon { color: var(--a); }
    .act:hover { background: color-mix(in srgb, var(--a) 8%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--a) 40%, transparent); }
    .dets { display: flex; flex-wrap: wrap; gap: 6px; }
    .det { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px 3px 6px; border-radius: 999px;
           font-size: 11px; color: var(--secondary-text-color); background: var(--secondary-background-color, rgba(127,127,127,.08)); }
    .det ha-icon { --mdc-icon-size: 14px; }
    .det .dn { color: var(--primary-text-color); }
    .det.on ha-icon { color: #1d9e75; }
    .det:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
    .fold { margin-top: 12px; padding-top: 8px; border-top: 1px solid var(--divider-color, rgba(127,127,127,.2)); }
    .recs { margin-top: 12px; } .recs[hidden] { display: none; } .recs .fh { padding-top: 8px; border-top: 1px solid var(--divider-color, rgba(127,127,127,.2)); }
    .recs bm-recordings { margin-top: 10px; }
    .fh { all: unset; box-sizing: border-box; width: 100%; cursor: pointer; display: flex; align-items: center; gap: 6px; font-size: 13px; }
    .fh ha-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); }
    .fn { font-weight: 500; color: var(--primary-text-color); }
    .fs { margin-left: auto; font-size: 11px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ns { display: flex; gap: 2px; height: 12px; border-radius: 4px; overflow: hidden; margin-top: 3px; }
    .k-asleep, .k-calm { --k: #5dcaa5; } .k-awake { --k: #b4b2a9; } .k-noise { --k: #ef9f27; } .k-cry { --k: #e24b4a; }
    .ns span { background: var(--k); min-width: 2px; }
    .lg { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 6px 0 4px; font-size: 11px; color: var(--secondary-text-color); }
    .lg span { display: inline-flex; align-items: center; gap: 4px; }
    .lg i { width: 8px; height: 8px; border-radius: 2px; background: var(--k); }
    .ln { all: unset; box-sizing: border-box; width: 100%; cursor: pointer; display: flex; justify-content: space-between; gap: 8px; padding: 6px 0;
          border-top: 1px solid var(--divider-color, rgba(127,127,127,.2)); font-size: 12px; color: var(--secondary-text-color); }
    .ln span { display: inline-flex; align-items: center; gap: 6px; }
    .ln ha-icon { --mdc-icon-size: 16px; }
    .ln b { font-weight: 500; color: var(--primary-text-color); }
    /* Illustrated header (banner): 90 px edge to edge, the nursery at the right, a 10 px floor strip. */
    .banner { position: relative; display: flex; height: 90px; margin: -12px -12px 0; overflow: hidden;
              background: #e4f1e7;
              --bt: #042c53; --bs: #185fa5; --ic: color-mix(in srgb, var(--c) 80%, #10283f); --sw: min(200px, 56%); }
    .banner.night { background: #1f2b27; --bt: #fff; --bs: #cfc8f2; --ic: color-mix(in srgb, var(--c) 60%, #fff); }
    .st-offline .banner { --bt: #d3d1c7; --bs: #b4b2a9; --ic: #b4b2a9; }
    .banner .head { position: relative; z-index: 1; flex: 1; min-width: 0; height: 80px; box-sizing: border-box;
                    padding: 0 calc(var(--sw) + 4px) 0 14px; flex-wrap: nowrap; }
    .banner .head::after { content: none; }
    .banner .badge { position: relative; color: var(--ic); background: rgba(255,255,255,.7); box-shadow: inset 0 0 0 1px rgba(13,42,69,.12); }
    .banner.night .badge, .st-offline .banner .badge { background: rgba(255,255,255,.12); box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); }
    .banner .title { color: var(--bt); }
    .banner .subt { color: var(--bs); font-size: 13px; }
    .banner .ground { position: absolute; left: 0; right: 0; bottom: 0; height: 10px; display: flex; gap: 1px; }
    .banner .ground.rib span { flex: 1; }
    .st-offline .banner .ground.rib span { background: #5f5e5a !important; }
    .banner .zoom { position: absolute; z-index: 2; inset: var(--fold-corner, 5px 5px auto auto); width: var(--fold-wide, 24px); height: var(--fold-wide, 24px); box-sizing: border-box; margin: 0;
                    padding: var(--fold-padding, 0); place-items: var(--fold-place, center); color: #0c447c;
                    background: var(--fold-plate, rgba(255,255,255,.55)); box-shadow: var(--fold-plate, inset 0 0 0 1px rgba(255,255,255,.7)); backdrop-filter: var(--fold-plate, blur(4px)); }
    .banner .zoom svg { box-sizing: border-box; width: 28px; height: 28px; padding: 5px; border-radius: 50%; background: rgba(255,255,255,.6); }
    .banner.night .zoom svg, .st-offline .banner .zoom svg { background: rgba(20,26,38,.45); }
    .banner.night .zoom, .st-offline .banner .zoom { color: #fff; background: var(--fold-plate, rgba(255,255,255,.12)); box-shadow: var(--fold-plate, inset 0 0 0 1px rgba(255,255,255,.2)); }
    .banner .zoom:hover { background: var(--fold-plate, rgba(255,255,255,.75)); color: #0c447c; }
    .banner.night .zoom:hover { background: var(--fold-plate, rgba(255,255,255,.22)); color: #fff; }
    .banner .tt { min-width: 0; flex: 1 1 auto; }
    /* The privacy switch, as ha-camera-card's: round, at the header's right, over the nursery (clear of the zoom) */
    .ptg { flex: none; width: 40px; height: 40px; margin: 0 0 0 auto; padding: 0; border: none; border-radius: 50%; cursor: pointer;
           display: flex; align-items: center; justify-content: center; color: var(--primary-text-color);
           background: var(--secondary-background-color, rgba(128,128,128,.12)); }
    .ptg ha-icon { --mdc-icon-size: 22px; }
    .ptg .pdot { width: 12px; height: 12px; border-radius: 50%; background: #e24b4a; }
    .ptg.private { color: color-mix(in srgb, var(--success-color, #43a047) 60%, var(--primary-text-color, #212121));
                   background: color-mix(in srgb, var(--success-color, #43a047) 16%, transparent); }
    .ptg.dis { opacity: .5; cursor: not-allowed; }
    .ptg:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 1px; }
    .banner .ptg { position: absolute; z-index: 2; right: 12px; top: 20px; color: #0c447c; background: rgba(255,255,255,.7);
                   box-shadow: inset 0 0 0 1px rgba(13,42,69,.12); backdrop-filter: blur(4px); }
    .banner .ptg.private { color: #27500a; background: color-mix(in srgb, #97c459 45%, rgba(255,255,255,.8)); }
    .banner.night .ptg, .st-offline .banner .ptg { color: #fff; background: rgba(255,255,255,.14); box-shadow: inset 0 0 0 1px rgba(255,255,255,.2); }
    .banner.night .ptg.private, .st-offline .banner .ptg.private { color: #c0dd97; background: color-mix(in srgb, #639922 35%, rgba(255,255,255,.1)); }
    .banner:has(.zoom) .ptg { right: 36px; }
    /* The picture stands left of the switch; with the zoom button too, the picture moves left of both. */
    .banner:has(.ptg):has(.zoom) .scene { right: 34px; }
    .banner:has(.ptg):has(.zoom) .head { padding-right: calc(var(--sw) + 8px); }
    .trow { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .trow > .title { flex: 0 1 auto; min-width: 0; }
    .trow > .bpill, .trow > .pill { flex: none; max-width: none; }
    :host([hide-title]) .trow .title { visibility: hidden; }
    .head:has(.trow) { flex-wrap: nowrap; }
    .head:has(.trow)::after { content: none; }
    .bpill { display: inline-flex; align-items: center; gap: 4px; min-width: 0; box-sizing: border-box; overflow: hidden;
             white-space: nowrap; padding: 1px 8px; border-radius: 12px; font-size: 11px; font-weight: 500; line-height: 16px;
             background: color-mix(in srgb, var(--c) 18%, rgba(255,255,255,.78)); color: color-mix(in srgb, var(--c) 45%, #0d2a45); }
    .bpill ha-icon { --mdc-icon-size: 12px; flex: none; }
    .banner.night .bpill, .st-offline .banner .bpill { background: color-mix(in srgb, var(--c) 30%, rgba(8,18,38,.55)); color: color-mix(in srgb, var(--c) 35%, #ffffff); }
    .bpt { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    [data-wrap] .trow { display: contents; }
    [data-wrap] .trow > .bpill, [data-wrap] .trow > .pill { order: 9; align-self: flex-start; max-width: 100%; margin-top: 3px; }
    .banner[data-wrap] .trow > .bpill { max-width: calc(100cqw - 80px); }
    [data-wrap] .subt { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    [data-dot] .bpill { padding: 0; background: none; }
    [data-dot] .bpill ha-icon, [data-dot] .bpt, [data-dot] .trow > .pill .pt { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    [data-dot] .bpill::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--c); }
    [data-dot] .trow > .pill { padding: 0; width: 18px; height: 18px; justify-content: center; background: none; }
    [data-dot] .trow > .pill::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--c); }
    @container (max-width: 200px) {
      .bpill { padding: 0; background: none; }
      .bpill::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--c); }
      .bpill ha-icon, .bpt, .trow > .pill .pt { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
      .trow > .pill { padding: 0; width: 18px; height: 18px; justify-content: center; background: none; }
      .trow > .pill::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--c); }
    }
    ha-card.bn { padding: 0; }
    ha-card.bn > .banner { margin: 0; }
    @container (max-width: 420px) { .banner { --sw: 150px; --sk: .84; } .banner:has(.ptg):has(.zoom) { --sk: .7; } }
    @container (max-width: 340px) { .banner, .banner:has(.ptg):has(.zoom) { --sw: 112px; --sk: .7; } .tiles { grid-template-columns: minmax(0, 1fr); }
      /* Too narrow for the text, the switch and a picture between them. */
      .banner:has(.ptg) .scene { display: none; } .banner:has(.ptg):not(:has(.zoom)) { --sw: 48px; } .banner:has(.ptg):has(.zoom) { --sw: 72px; } }
    @container (max-width: 260px) { .banner { --sw: 70px; --sk: .5; } }
    /* The mini card's text stays clear of the zoom button. */
    ha-card.bn > .banner .head { padding-right: calc(var(--sw) + 34px); }
  `;
}

// The entity of a role (the tiles' details).
const bmRoleOf = (m, role) => m.roles[role] ?? "";

// ── Editor ───────────────────────────────────────────────────────────────────
const bmEditsFrigate = (hass, config) => {
  const roles = hass && config && config.controls_from !== false ? bmRoles(hass, config) : {};
  return bmIsFrigate(hass, roles.frigate ?? roles.camera);
};
const bmSchema = (booleans) => (lang, hass, config) => [
  { name: "device", selector: { device: {} } },
  { name: "title", selector: { text: {} } },
  { name: "navigation_path", selector: { navigation: {} } },
  ...rcBooleans(...booleans),
  {
    name: "illustration_style",
    selector: { select: { mode: "dropdown", options: BM_PICTURES.map((value) => ({ value, label: rcT(BM_I18N, lang, `ed_style_${value}`) })) } },
  },
  {
    name: "illustration_theme",
    selector: { select: { mode: "dropdown", options: ["auto", "day", "night"].map((value) => ({ value, label: rcT(BM_I18N, lang, `ed_theme_${value}`) })) } },
  },
  {
    name: "fullscreen_quality",
    selector: {
      select: {
        mode: "dropdown",
        options: [
          { value: "hd", label: "HD" },
          { value: "sd", label: "SD" },
          { value: "same", label: rcT(BM_I18N, lang, "ed_fullscreen_same") },
        ],
      },
    },
  },
  { name: "overlay_timeout", selector: { number: { min: 0, max: 300, step: 1, unit_of_measurement: "s", mode: "box" } } },
  // With its formats (YAML, an object): not a text to edit here
  ...(typeof config?.recordings === "object" || config?.recordings === false ? [] : [{ name: "recordings", selector: { text: {} } }]),
  ...(config?.recordings === false ? [] : rcBooleans("recordings_admin_only")),
  { name: "live_permission", selector: { entity: {} } },
  ...rcBooleans("live_ask_again"),
  { name: "night_start", selector: { time: {} } },
  { name: "noise_threshold", selector: { number: { min: 20, max: 120, step: 1, unit_of_measurement: "dB", mode: "box" } } },
  // A Frigate camera: the native one it reads, found by itself unless set
  ...(bmEditsFrigate(hass, config) ? [{ name: "controls_from", selector: { entity: { filter: [{ domain: "camera" }] } } }] : []),
  // The other lens of a dual lens camera, found by itself with some (false, in YAML: none)
  ...(config?.second_lens === false ? [] : [{ name: "second_lens", selector: { entity: { filter: [{ domain: "camera" }] } } }]),
  // Frigate cameras: the player and the SD sub-stream (`instance` in YAML)
  {
    type: "expandable",
    name: "frigate",
    icon: "mdi:cctv",
    schema: [
      { name: "player", selector: { select: { mode: "dropdown", options: BM_PLAYERS.map((value) => ({ value, label: rcT(BM_I18N, lang, `ed_player_${value}`) })) } } },
      { name: "sd_stream", selector: { text: {} } },
    ],
  },
  ...rcAdvanced(BM_I18N, lang, "entities", "ideal_temperature", "ideal_humidity", "language"),
];

const BM_HELPERS = ["player", "sd_stream", "device", "title", "live", "fullscreen_quality", "overlay_timeout", "recordings", "recordings_admin_only", "night_start", "noise_threshold", "zoom", "entities", "ideal_temperature", "ideal_humidity", "language"];

const BabyMonitorCardEditor = rcEditor({
  card: BabyMonitorCard,
  helpers: BM_HELPERS,
  nested: { frigate: BM_FRIGATE_DEFAULTS },
  schema: bmSchema(["show_title", "show_subtitle", "show_video", "live", "ptz", "show_tonight", "illustration", "animations"]),
});

rcRegister(BabyMonitorCard, BabyMonitorCardEditor, "Baby Monitor Card", "A baby monitor on one card: the nursery, the live video, the room's climate, the sound of the last hour, the night light, the lullaby and the night so far");

// ── Mini card ────────────────────────────────────────────────────────────────
// The compact view's picture, lines and buttons.
const BM_MINI_STYLES = `
    /* illustration: false — the full card's plain header, 12 px from the edges of the borderless mini card */
    ha-card.bn > .head { padding: 12px; }
    /* The sound of the last hour, the floor of the banner, stays under the plain header */
    ha-card.bn > .ground { display: flex; gap: 1px; height: 10px; }
    ha-card.bn > .ground span { flex: 1; }
    .mvid { position: relative; aspect-ratio: 16 / 10; background: #262626; overflow: hidden; }
    .mvid img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; cursor: pointer; display: block; }
    .mls { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; min-width: 0; }
    .mvid .mls { position: absolute; left: 10px; top: 10px; right: 10px; pointer-events: none; }
    .gl.ml { padding: 3px 9px; max-width: 100%; background: rgba(15,15,22,.55); }
    .gl.ml span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .gl.ml ha-icon { --mdc-icon-size: 14px; flex: none; }
    .k-calm ha-icon { color: #5dcaa5; } .k-noise ha-icon { color: #ef9f27; } .k-cry ha-icon { color: #f09595; } .k-night ha-icon { color: #afa9ec; }
    /* The buttons in the picture's bottom right corner, as the video's corner buttons (they wrap on a narrow card) */
    /* ha-camera-card's picture buttons: 30 px (36 px on a touch screen), 6 px apart, 8 px from the edges */
    .mvid .vfb { left: auto; right: 8px; bottom: 8px; gap: 6px; flex-wrap: wrap; justify-content: flex-end; max-width: calc(100% - 110px); }
    .mvid .mls { right: 84px; }
    .mvid .vtl { pointer-events: auto; max-width: 96px; }
    .mvid .vfb .fb { width: 30px; height: 30px; }
    .mvid .vfb .fb ha-icon { --mdc-icon-size: 17px; }
    @media (pointer: coarse) { .mvid .vfb .fb { width: 36px; height: 36px; } .mvid .vfb .fb ha-icon { --mdc-icon-size: 20px; } }
    .mvid .vfb .fb.on { color: #fac775; }
    .mvid .vfb .f-track.on { color: var(--primary-color, #03a9f4); }
    /* Without a picture: the full card's tiles under the lines */
    .mfoot { padding: 8px 12px 12px; }
    .mfoot .acts { margin-top: 0; }
    /* Without a camera: the lines under the banner, then the buttons. */
    .mbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; }
    .mbar .gl.ml { background: var(--secondary-background-color, rgba(127,127,127,.12)); color: var(--primary-text-color); box-shadow: none; }
    .mvid .vph { position: absolute; inset: 0; }
    /* Crying, face covered, out of the crib: a red outline seen from across the room, drawn inside the card's edge
       (over its content, never cut by the dashboard's grid). */
    ha-card.bn.lvl-alert { outline: 2px solid var(--rc-alert); outline-offset: -2px; }
    /* The live player on demand: a popup at the top of the card, over the picture (dimmed under it), as ha-camera's
       mini card. */
    :host { position: relative; }
    :host([playing]) ha-card { filter: blur(1.5px); opacity: .5; pointer-events: none; }
    .pop { position: absolute; left: 8px; right: 8px; top: 8px; z-index: 5; box-sizing: border-box; padding: 8px; border-radius: 12px;
           background: var(--ha-card-background, var(--card-background-color, #fff)); color: var(--primary-text-color);
           border: 1px solid var(--divider-color, rgba(127,127,127,.25)); box-shadow: 0 8px 28px rgba(0,0,0,.28); }
    .pop:focus { outline: none; }
    .phead { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; min-width: 0; }
    .pname { flex: 1; min-width: 0; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pstate { display: inline-flex; align-items: center; gap: 5px; flex: none; padding: 2px 10px; border-radius: 999px; font-size: 12px;
              background: var(--secondary-background-color, rgba(127,127,127,.12)); color: var(--secondary-text-color); }
    .pstate ha-icon { --mdc-icon-size: 14px; }
    .pstate .rec { width: 8px; height: 8px; border-radius: 50%; background: var(--rc-alert, #db4437); animation: bm-rec 1.6s ease-in-out infinite; }
    @keyframes bm-rec { 50% { opacity: .35; } }
    .pop.live .pstate { color: var(--rc-alert, #db4437); background: color-mix(in srgb, var(--rc-alert, #db4437) 12%, transparent); }
    .pop.off .pstate { color: var(--warning-color, #ffa600); background: color-mix(in srgb, var(--warning-color, #ffa600) 14%, transparent); }
    .pbtn { all: unset; box-sizing: border-box; width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; color: #fff; cursor: pointer;
            background: rgba(14,16,20,.46); box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
    .pbtn ha-icon { --mdc-icon-size: 18px; }
    .phead .pbtn { color: var(--secondary-text-color); background: none; box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; }
    .pbtn:focus-visible, .pretry:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
    .pvid { position: relative; aspect-ratio: 16 / 9; border-radius: 10px; overflow: hidden; background: #0d0f12; }
    .pvid > .pplay, .pvid > .ppost { position: absolute; inset: 0; width: 100%; height: 100%; }
    .pvid > .pplay > *, .pvid > .pplay > bm-camera-stream > * { display: block; width: 100%; height: 100%; --video-max-height: 100%; }
    .pvid > .ppost { object-fit: cover; filter: blur(6px) brightness(.6); transform: scale(1.06); }
    .pop.live .ppost, .pop.connecting .pplay, .pop.off .pplay { visibility: hidden; }
    .pover { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: #fff;
             font-size: 13px; pointer-events: none; }
    .pover:empty { display: none; }
    .pover ha-icon { --mdc-icon-size: 26px; color: #fac775; }
    .pop.off .pover > span:not(.pretry) { color: #fac775; }
    .pspin { width: 26px; height: 26px; border-radius: 50%; border: 2px solid rgba(255,255,255,.25); border-top-color: #fff; animation: bm-spin .8s linear infinite; }
    @keyframes bm-spin { to { transform: rotate(360deg); } }
    .pretry { all: unset; pointer-events: auto; cursor: pointer; padding: 3px 14px; border-radius: 999px; box-shadow: inset 0 0 0 1px rgba(255,255,255,.55); color: #fff !important; }
    .ptools { position: absolute; right: 6px; bottom: 6px; display: flex; gap: 6px; }
    .pbtn[hidden], .pop:not(.live) .ptools [data-p="talk"]:not(.held), .pop:not(.live) .ptools [data-p="sound"], .pop:not(.live) .ptools [data-p="full"] { display: none; }
    .pvid:fullscreen { border-radius: 0; }
    @media (prefers-reduced-motion: reduce) { .pstate .rec, .pspin { animation: none; } }
`;
// The live player waits this long for its first frame (ms) before saying the camera is unavailable: no retry of its own,
// so a camera on battery is not woken again and again.
const BM_CONNECT_MS = 20000;

// m:ss (h:mm:ss past an hour) of the time a stream has been watched
const bmClock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

// The banner alone: the title and the status, the climate under it, the nursery, and the sound of the last hour as the
// floor strip; the zoom button opens the full card in place.
class BabyMonitorMiniCard extends rcMini(BabyMonitorCard, "baby-monitor-mini-card", BM_MINI_STYLES) {
  getCardSize() {
    if (this._zoomed) return super.getCardSize();
    return this._items?.s?.("camera") && this._config?.show_video !== false ? 6 : 4;
  }

  _swapsLenses() {
    return !!this._zoomed;
  }

  // The compact view holds no stream: its picture stays, only the live player needs the permission
  _holds() {
    return !!this._zoomed && super._holds();
  }

  // The compact view: the banner, then the camera's picture edge to edge (refreshed every 10 s, no live session
  // held), the sound and the night written on it, and round buttons along its foot (night light, lullaby, microphone,
  // Live). Without a camera, the same lines and buttons under the banner.
  _drawMini(m) {
    const night = this._night();
    const dark = this._dark();
    const states = Object.values(m.roles).map((id) => [id, this._hass.states[id]?.state, this._hass.states[id]?.last_changed]);
    if (!this._changed(["mini", states, m.status, m.ribbon, m.night?.cries, m.night?.asleep, this._hist?.at, night, dark, this._allowed()])) return;
    // The compact view takes the whole card: the full card's parts (and its stream) are rebuilt when zoomed in again.
    this._dropTap();
    this._asked = false;
    this._skel = null;
    this._dropStream();
    const c = this._config;
    const sub = c.show_subtitle !== false ? this._subText(m) : "";
    // Privacy in the header, as ha-camera-card's; `illustration: false`: the full card's plain header.
    const subHtml = sub ? `<div class="subt">${rcEsc(sub)}</div>` : "";
    const banner = c.illustration !== false ? this._banner(m, subHtml, this._ground(m.ribbon), this._privacyToggle(m)) : `${this._plainHead(m, subHtml)}${m.ribbon ? this._ground(m.ribbon) : ""}`;
    const cls = `lvl-${BM_LEVEL[m.status]} st-${m.status} bn${dark ? " dk" : ""}`;
    const inside = `${banner}${this._miniBody(m)}`;
    // The same content again (a sensor's last decimals): left as it is, with its listeners.
    const html = `${cls}\n${inside}`;
    if (html === this._miniHtml) return this._popSync();
    this._miniHtml = html;
    // The same <ha-card> from one draw to the next: a new one stays empty until its own first render, a moment later,
    // and the status pill would be measured without it. The live player beside it stays too (its stream goes on).
    const card = this.shadowRoot.querySelector("ha-card");
    if (card) {
      card.className = cls;
      rcMorph(card, inside);
    } else this.shadowRoot.innerHTML = `<style>${RC_BASE_STYLES}${this.constructor.styles}</style><ha-card class="${cls}">${inside}</ha-card>`;
    const root = this.shadowRoot;
    if (c.navigation_path) rcBindNav(root.querySelector(".head"), c.navigation_path);
    this._still = root.querySelector(".mvid img");
    this._bindAfter(root);
    // A tap on the picture: fullscreen, as on the full card (Live opens the live player)
    rcOn(root.querySelector(".mvid img"), "click", () => this._fullFromFolded());
    // The zoom button first: it takes its room on the title's line, where the pill is measured.
    this._addZoom?.();
    this._fitPill();
    this._popSync();
  }

  // The sound line ("Quiet · Last cry 48 min. ago", "Crying for 3 min") and the night line ("4 h 50 min asleep ·
  // Cries: 2").
  _miniLines(m) {
    const lines = [];
    if ((m.roles.cry || m.roles.sound) && this._deaf(m)) lines.push(["mdi:volume-off", "deaf", this._t("unavailable")]);
    else if (m.roles.cry || m.roles.sound) {
      const crying = bmIsOn(m.s("cry"));
      const loud = bmLoud(m.s("sound"), this._config);
      const cry = m.s("cry");
      const text = crying
        ? (cry?.last_changed ? this._t("crying_for", { d: this._duration(Date.now() - Date.parse(cry.last_changed)) }) : this._t("v_crying"))
        : [this._t(loud ? "v_noise" : "v_quiet"), this._lastCry(m)].filter(Boolean).join(" · ");
      lines.push(["mdi:volume-high", crying ? "cry" : loud ? "noise" : "calm", text]);
    }
    const n = m.night;
    if (n) {
      const text = [n.asleep != null ? this._t("asleep_for", { d: this._duration(n.asleep) }) : "", this._t("cries", { n: n.cries })].filter(Boolean).join(" · ");
      lines.push(["mdi:weather-night", "night", text]);
    }
    return lines.map(([icon, k, text]) => `<span class="gl ml k-${k}"><ha-icon icon="${icon}"></ha-icon><span>${rcEsc(text)}</span></span>`).join("");
  }

  // The compact view's picture as ha-camera-card's: details and fullscreen top right (30 px glass buttons, always
  // shown), the label bottom left (Live, motion and sound; a tap opens the live player), the full card's
  // buttons bottom right (privacy is in the header). The icon of a button takes its colour when on.
  _cornerButtons(m) {
    return this._toggles(m, ["light", "lullaby", "mute", "track"])
      .map(([k, icon, on]) => {
        const label = rcEsc(this._t(`a_${k}`));
        return `<button class="gl vb fb f-${k}${on ? " on" : ""}" data-k="${k}" aria-pressed="${on}" title="${label}" aria-label="${label}"><ha-icon icon="${icon}"></ha-icon></button>`;
      })
      .join("");
  }

  _miniTools() {
    const btn = (k, icon, label) => `<button class="gl vb" data-k="${k}" title="${rcEsc(label)}" aria-label="${rcEsc(label)}"><ha-icon icon="${icon}"></ha-icon></button>`;
    return `<div class="vtr">${btn("details", "mdi:information-outline", this._t("details"))}${btn("full", "mdi:fullscreen", this._t("fullscreen"))}</div>`;
  }

  _miniBody(m) {
    const lines = this._miniLines(m);
    const cam = m.s("camera");
    if (!cam || this._config.show_video === false) {
      const acts = this._actions(m, false);
      return lines || acts ? `${lines ? `<div class="mbar"><div class="mls">${lines}</div></div>` : ""}${acts ? `<div class="mfoot">${acts}</div>` : ""}` : "";
    }
    const corner = this._cornerButtons(m);
    const mode = this._videoMode(m);
    const pic = cam.attributes?.entity_picture;
    const picture =
      mode === "none" || !pic
        ? `<div class="vph"><ha-icon icon="${m.status === "privacy" ? "mdi:eye-off" : "mdi:cctv-off"}"></ha-icon><span>${rcEsc(this._t(m.status === "privacy" ? "privacy_on" : this._offWord(m)))}</span></div>`
        : `<img src="${rcEsc(pic)}" alt="">`;
    const shown = mode !== "none" && pic;
    const tools = shown ? this._miniTools() : "";
    const label = shown && !bmGone(cam) ? `<div class="vtl">${this._liveLabel(m, "button")}</div>` : "";
    return `<div class="mvid">${picture}<div class="mls">${lines}</div>${tools}${label}${shown ? this._downMark(m) : ""}${corner ? `<div class="vfb">${corner}</div>` : ""}</div>`;
  }

  // Live: the card's own player, in a popup at the top of the card (as ha-camera's mini card); the camera's details
  // when the card shows no video.
  _act(k) {
    if (k === "details") return rcMoreInfo(this, this._items.roles.camera);
    if (k === "full") return this._fullFromFolded();
    if (k !== "live") return super._act(k);
    if (this._videoMode(this._items) === "none") return super._act(k);
    if (this._allowed()) this._openPlayer();
  }

  // Fullscreen from the compact view: the full card's video fullscreen, with all its controls (pan / tilt, night light,
  // tracking, alarm, HD / SD), in the same tap (which the browser asks for); out of it, back to the compact view.
  _fullFromFolded() {
    if (this._videoMode(this._items) === "none" || !this._allowed()) return;
    this._asked = true;
    this._fromFolded = true;
    this._zoomed = true;
    this._sig = null;
    this._render();
    super._act("live");
  }

  async _toggleFull(on) {
    await super._toggleFull(on);
    if (this._full || !this._fromFolded) return;
    this._fromFolded = false;
    this._zoomed = false;
    this._sig = null;
    this._render();
  }

  connectedCallback() {
    super.connectedCallback?.();
    // A click outside the card, Escape: the live player closes (its stream stops)
    this._popOut ??= watchOutside(this, (ev) => {
      if (rcOutside(this, ev)) this._closePlayer();
    });
    this._popOut.on();
    this._popKey ??= (ev) => {
      if (ev.key === "Escape" && this._pop) this._closePlayer(true);
    };
    window.addEventListener("keydown", this._popKey);
  }

  disconnectedCallback() {
    // Left while fullscreen from the compact view: compact again when it comes back
    if (this._fromFolded) this._zoomed = false;
    this._fromFolded = false;
    this._popOut?.off();
    window.removeEventListener("keydown", this._popKey);
    this._closePlayer();
    super.disconnectedCallback?.();
  }

  // Zoomed in to the full card: the live player closes (the full card has its own video)
  _draw(items) {
    if (this._zoomed) this._closePlayer();
    super._draw(items);
  }

  // Off screen or the page hidden: the live player closes, its stream stops
  _setVisible() {
    super._setVisible();
    this._popSync();
  }

  _openPlayer() {
    const cam = this._items?.s?.("camera");
    if (!cam) return;
    this._closePlayer();
    const name = this._config.title || cam.attributes?.friendly_name || this._t("title");
    const btn = (p, icon, label) =>
      `<button class="pbtn" data-p="${p}" title="${rcEsc(label)}" aria-label="${rcEsc(label)}"><ha-icon icon="${icon}"></ha-icon></button>`;
    const post = this.shadowRoot.querySelector(".mvid img")?.getAttribute("src");
    const el = document.createElement("div");
    el.className = "pop";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", name);
    el.tabIndex = -1;
    el.innerHTML =
      `<div class="phead"><span class="pname">${rcEsc(name)}</span><span class="pstate"></span>${btn("close", "mdi:close", this._t("close"))}</div>` +
      `<div class="pvid">${post ? `<img class="ppost" alt="" src="${rcEsc(post)}">` : ""}<div class="pplay"></div><div class="pover"></div>` +
      `<div class="ptools">${this._bare.has("talk") ? "" : btn("talk", "mdi:microphone", this._t("hold_talk"))}${btn("sound", "mdi:volume-off", this._t("sound_on"))}` +
      `${document.fullscreenEnabled ? btn("full", "mdi:fullscreen", this._t("fullscreen")) : ""}` +
      `${btn("details", "mdi:information-outline", this._t("details"))}</div></div>`;
    rcOn(el, "click", (ev) => this._popClick(ev));
    const talkButton = el.querySelector('[data-p="talk"]');
    if (talkButton) talkButton.hidden = true;
    const talk = (ev) => {
      if (!talkButton?.contains(ev.composedPath()[0]) || ev.button > 0 || (ev.type === "keydown" && ev.key !== "Enter" && ev.key !== " ")) return;
      ev.preventDefault();
      if (!ev.repeat) this._pop?.talk?.start(ev);
    };
    rcOn(el, "pointerdown", talk);
    rcOn(el, "keydown", talk);
    rcOn(el, "contextmenu", (ev) => talkButton?.contains(ev.composedPath()[0]) && ev.preventDefault());
    // The player's first frame (a load event coming up from it; not the blurred picture behind it)
    rcOn(el, "load", (ev) => ev.target !== el.querySelector(".ppost") && this._popLive(), true);
    this.shadowRoot.appendChild(el);
    this._pop = { el, entity: cam.entity_id, player: null, state: "", since: 0, muted: true, wait: null, tick: null, look: null, resize: null };
    this.setAttribute("playing", "");
    this._popConnect();
    // The card grows to hold the popup, and follows its height when the card's width changes
    this._popFit();
    if (typeof ResizeObserver === "function") {
      this._pop.resize = new ResizeObserver(() => this._popFit());
      this._pop.resize.observe(el);
    }
    el.focus({ preventScroll: true });
  }

  // (Again) asks the camera for its stream: Connecting… until its first frame, Unavailable past BM_CONNECT_MS
  _popConnect() {
    const pop = this._pop;
    if (!pop) return;
    this._popStop();
    // Retry: the camera there is now (the native one, while Frigate is unavailable)
    pop.entity = this._items?.roles.camera ?? pop.entity;
    const cam = this._hass?.states[pop.entity];
    if (!cam || bmGone(cam)) {
      this._popState("off");
      return;
    }
    this._popState("connecting");
    pop.wait = setTimeout(() => this._popOff(), BM_CONNECT_MS);
    // Not every player says when its first frame is in (an MJPEG picture never does): a frame seen is Live too
    pop.look = setInterval(() => {
      const video = pop.player && bmFindMedia(pop.player, "video");
      const img = pop.player && bmFindMedia(pop.player, "img");
      if ((video && video.readyState >= 2) || (img?.complete && img.naturalWidth > 0)) this._popLive();
    }, 500);
    const start = () => {
      if (this._pop !== pop || pop.state !== "connecting") return;
      const player = document.createElement("bm-camera-stream");
      player.hass = this._hass;
      player.frigate = bmFrigateSource(bmFrigate(this._hass, pop.entity, this._config), this._sdOn());
      player.stateObj = this._hass.states[pop.entity];
      player.muted = pop.muted;
      player.controls = false;
      pop.player = player;
      const button = pop.el.querySelector('[data-p="talk"]');
      if (button) {
        pop.talk = new BmTalk(player, { button: () => button, hear: () => pop.muted && this._popSound() });
        rcOn(player, "bm-player", () => (button.hidden = !player.canTalk));
      }
      bmWatchPlay(player, () => bmMedia(player), (on) => pop.player === player && this._pop === pop && (on ? this._popLive() : this._popLost()));
      pop.el.querySelector(".pplay").appendChild(player);
    };
    if (customElements.get("ha-camera-stream")) start();
    else bmLoadStream(pop.entity).then(start, () => this._popOff());
  }

  _popLive() {
    const pop = this._pop;
    if (!pop || pop.state !== "connecting") return;
    clearTimeout(pop.wait);
    clearInterval(pop.look);
    pop.since = Date.now();
    pop.tick = setInterval(() => this._popState("live"), 1000);
    this._popState("live");
  }

  // The stream dropped: Connecting… again while the player starts it over, Unavailable past BM_CONNECT_MS
  _popLost() {
    const pop = this._pop;
    if (pop?.state !== "live") return;
    clearInterval(pop.tick);
    this._popState("connecting");
    pop.wait = setTimeout(() => this._popOff(), BM_CONNECT_MS);
  }

  // Unavailable: the stream stops, the last picture stays behind, and Retry asks again
  _popOff() {
    if (!this._pop) return;
    this._popStop();
    this._popState("off");
  }

  // The stream and the timers stop (the player leaves the page: Home Assistant closes its session)
  _popStop() {
    const pop = this._pop;
    clearTimeout(pop.wait);
    clearInterval(pop.tick);
    clearInterval(pop.look);
    pop.talk?.stop();
    pop.talk = null;
    pop.player?.remove();
    pop.player = null;
  }

  _popState(state) {
    const pop = this._pop;
    const changed = state !== pop.state;
    pop.state = state;
    pop.el.className = `pop ${state}`;
    const label = state === "live" ? `${this._t("live")} · ${bmClock(Date.now() - pop.since)}` : this._t(state === "connecting" ? "connecting" : "unavailable");
    const icon = state === "live" ? '<span class="rec"></span>' : state === "off" ? '<ha-icon icon="mdi:lan-disconnect"></ha-icon>' : "";
    const html = `${icon}<span>${rcEsc(label)}</span>`;
    const pill = pop.el.querySelector(".pstate");
    if (pill._html !== html) {
      pill._html = html;
      pill.innerHTML = html;
    }
    if (!changed) return;
    pop.el.setAttribute("aria-busy", String(state === "connecting"));
    pop.el.querySelector(".pover").innerHTML =
      state === "connecting"
        ? `<span class="pspin"></span><span>${rcEsc(this._t("connecting"))}</span>`
        : state === "off"
          ? `<ha-icon icon="mdi:lan-disconnect"></ha-icon><span>${rcEsc(this._t("unavailable"))}</span><button class="pretry" data-p="retry">${rcEsc(this._t("retry"))}</button>`
          : "";
  }

  _popFit() {
    this.style.minHeight = this._pop ? `${this._pop.el.offsetHeight + 16}px` : "";
  }

  // `restore`: closed from the popup itself (✕, Escape), the focus goes back to the Live button
  _closePlayer(restore = false) {
    if (!this._pop) return;
    this._popStop();
    this._pop.resize?.disconnect();
    const el = this._pop.el;
    this._pop = null;
    if (document.fullscreenElement && el.contains(document.fullscreenElement)) document.exitFullscreen?.().catch(() => {});
    el.remove();
    this.removeAttribute("playing");
    this._popFit();
    if (restore) this.shadowRoot.querySelector('[data-k="live"]')?.focus({ preventScroll: true });
  }

  // The sound of the live player, on or off
  _popSound() {
    const pop = this._pop;
    pop.muted = !pop.muted;
    if (pop.player) pop.player.muted = pop.muted;
    const b = pop.el.querySelector('[data-p="sound"]');
    b.firstElementChild.setAttribute("icon", pop.muted ? "mdi:volume-off" : "mdi:volume-high");
    const label = this._t(pop.muted ? "sound_on" : "sound_off");
    b.title = label;
    b.setAttribute("aria-label", label);
  }

  _popClick(ev) {
    ev.stopPropagation();
    const b = ev.composedPath().find((n) => n.dataset?.p);
    const pop = this._pop;
    if (!b || !pop) return;
    const p = b.dataset.p;
    if (p === "close") this._closePlayer(true);
    else if (p === "retry") this._popConnect();
    else if (p === "details") rcMoreInfo(this, pop.entity);
    else if (p === "sound") this._popSound();
    else if (p === "full") {
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      else pop.el.querySelector(".pvid").requestFullscreen?.().catch(() => {});
    }
  }

  // Each update: off screen, the page hidden, zoomed in, or privacy turned on (the camera's privacy switch): closed,
  // its stream stopped. The camera gone while watched: Unavailable.
  _popSync() {
    const pop = this._pop;
    if (!pop) return;
    // (The privacy switch itself, not the status: crying outranks privacy in the status, the camera is private all the same)
    if (this._visible === false || this._zoomed || !this.isConnected || !this._allowed() || bmIsOn(this._items?.s?.("privacy"))) {
      this._closePlayer();
      return;
    }
    const cam = this._hass?.states[pop.entity];
    if (pop.state !== "off" && (!cam || bmGone(cam))) this._popOff();
    else if (pop.player) pop.player.hass = this._hass;
  }
}

const BabyMonitorMiniCardEditor = rcEditor({
  card: BabyMonitorMiniCard,
  helpers: BM_HELPERS,
  nested: { frigate: BM_FRIGATE_DEFAULTS },
  schema: bmSchema(["show_title", "show_subtitle", "show_video", "live", "ptz", "show_tonight", "illustration", "animations", "zoom"]),
});

rcRegister(BabyMonitorMiniCard, BabyMonitorMiniCardEditor, "Baby Monitor Mini Card", "The baby monitor on two lines: the status, the room's climate, the nursery and the sound of the last hour, with a zoom to the full card");
