// ── Hold to talk ────────────────────────────────────────────────────────────
// Home Assistant"s own two-way audio, as on ha-doorbell-card: its WebRTC player takes the microphone, for the cameras
// whose integration says they can (`two_way_audio`), on an HTTPS page. The microphone is open only while the button is
// held: let go, the window left, the page hidden or the stream gone, it is off.

// One stream and its button. `button()`: the button now (drawn again at will); `hear()`: turns the sound on.
export class BmTalk {
  constructor(stream, { button, hear }) {
    this._stream = stream;
    this._button = button;
    this._hear = hear;
    this.held = false;
    // The microphone"s state is the player"s (off, connecting, on, denied). One that comes on once let go (the browser"s
    // question answered late) is turned off.
    stream.addEventListener("microphone-changed", () => {
      if (!this.held && this._open()) this._toggle();
      this.sync();
    });
    // Another player (HLS, HD in place of SD…): the microphone went with the one before, to be held again
    stream.addEventListener("bm-player", () => {
      this.stop();
      this.sync();
    });
  }

  _open() {
    return ["on", "connecting"].includes(this._stream.micState);
  }

  _toggle() {
    this._stream.toggleMicrophone().catch(() => this.stop());
  }

  // `ev`: the press; only its own finger or key ends it (another one may steer the camera meanwhile)
  start(ev) {
    if (this.held || !this._stream.canTalk || this._stream.micState === "denied") return;
    this.held = true;
    this._abort = new AbortController();
    const opts = { signal: this._abort.signal, capture: true };
    const stop = () => this.stop();
    const own = ev.type === "keydown" ? "key" : "pointerId";
    const release = (up) => {
      if (up[own] === ev[own]) this.stop();
    };
    // On the window: the release still arrives if the button is drawn again meanwhile
    for (const type of ev.type === "keydown" ? ["keyup"] : ["pointerup", "pointercancel"]) window.addEventListener(type, release, opts);
    window.addEventListener("blur", stop, opts);
    document.addEventListener("visibilitychange", stop, opts);
    // Before the microphone: the session it starts has the camera"s sound only if it is not muted
    this._hear();
    if (!this._open()) this._toggle();
    this.sync();
  }

  stop() {
    if (!this.held) return;
    this.held = false;
    this._abort.abort();
    if (this._open()) this._toggle();
    this.sync();
  }

  // Red once the camera hears; it pulses until then
  sync() {
    const b = this._button();
    if (!b) return;
    const state = this._stream.micState;
    const on = this.held && state === "on";
    b.classList.toggle("on", on);
    b.classList.toggle("held", this.held);
    b.classList.toggle("dis", state === "denied");
    b.setAttribute("aria-pressed", String(on));
    b.firstElementChild?.setAttribute("icon", state === "denied" ? "mdi:microphone-off" : "mdi:microphone");
  }
}
