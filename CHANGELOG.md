# Changelog

## 1.18.0 - 2027-01-02

### Features
- **`live_ask_again`**: the page hidden (phone locked, another app) closes the live view, which waits for a new press when the page comes back. Scrolling changes nothing (juju35/ha-camera#203).

## 1.17.0 - 2027-01-02

### Features
- **Live view on permission**: `live_permission` names the entity that allows the live view. `on` offers **See live**, which starts with a press; off, missing, unknown or unavailable, no stream is asked. The permission lost while it plays closes the player. On both cards, in the visual editor too (juju35/ha-camera#200).

## 1.16.2 - 2027-01-01

### Fixes
- **`animations: false`** stops everything that moves in the card: its transitions too, and what still moved outside the illustrated header. Its states and its buttons stay.

### Performance
- The JavaScript files of the release are minified: they are about a quarter smaller, so dashboards download and read them faster. Nothing else changes.

## 1.16.1 - 2026-12-30

### Fixes
- **Home Assistant's app for the Mac**, whose pages have no fullscreen of their own: the video over the whole window is black around and as tall as the window, as elsewhere.

## 1.16.0 - 2026-12-30

### Features
- **The mini card among other cards**: its zoom button can be the chevron of a page that shows several cards one under the other, on the whole header, as in the rooms of House Card: from the compact view to the full card, and back. With `fold` (YAML only), a click elsewhere leaves it as it is; `false` shows the full card first.
- **Mini card without its picture** (`illustration: false`): the sound of the last hour stays, under the header.

### Fixes
- **Mini card, the page no longer moves up** when its full card opens or closes.

## 1.15.0 - 2026-12-30

### Features
- **Tapo recordings start sooner** (as on ha-camera): with [ha-tapo](https://github.com/juju35/ha-tapo) 1.8.0 or newer, a recording plays while it is copied from the camera, under the live video. A moment not copied yet plays as soon as the copy reaches it. Where that is not possible, it plays once it is whole, as before.

### Fixes
- **Reolink recordings**: one that Home Assistant's player can't play now says so, instead of loading for ever.
- **Recordings, the page no longer goes up** when another day or another camera is chosen.
- **Recordings, a moment past what is copied**: chosen while the recording is still on its way, or with the arrow keys, it plays there, not earlier.
- **Recordings, back on the page** after it was hidden: the video goes on where it was, and stays paused if it was.
- **Recordings, an address that no longer plays** is asked for again at the next try.

### Performance
- **Recordings**: choosing one, or a new one that comes, no longer draws the whole list again: the pictures, the focus and the scroll stay. Nothing is written to the page while nothing changes.
- **Tapo recordings**: `thumbnails: true` no longer has each recording on screen copied whole from the camera.

## 1.14.0 - 2026-12-30

### Features
- **Reolink recordings**, found by themselves (SD card, Home Hub, NVR): a filter by what was detected, a mark on each recording, an SD / HD switch and how full the storage is.
- **Recordings**: previous and next buttons, a recording that follows within 5 seconds plays by itself, the hour under the pointer on the 24 hours, and the keyboard (Space, arrows, M, F).
- Contributed by @damien51 (juju35/ha-camera#181, juju35/ha-camera#183): thank you!

## 1.13.1 - 2026-12-29

### Fixes
- **Reolink** in any language: the two lenses of a camera are told by their translation keys, no longer by the English words of their entity ids, and a snapshot camera is never taken for the video.
- A camera made private is said *Privacy*, with its *Show the camera* button, no longer *Offline* when it stops answering meanwhile, as Reolink's do.
- The **Sound** tile, and the mini card's sound line, say *Unavailable* while the sensors that listen are, no longer *Quiet*.

## 1.13.0 - 2026-12-27

### Features
- **Optical zoom** (as on ha-camera): with the pan and tilt arrows, a bar moves the camera's own lens: − and + (hold to keep zooming), with a slider between them when the camera tells its zoom. Found by itself on the device: a zoom `number` (Reolink, UniFi Protect), else the zoom buttons (Reolink's *PTZ zoom in* and *PTZ zoom out*, to enable in Home Assistant). `hide_overlay` takes `optical_zoom`; `ptz: false` leaves it out with the arrows.
- **Dual lens cameras** (Tapo C840, Reolink): one lens large and live, the other a small still picture over it (one stream only), on the card and in fullscreen. A tap on it swaps the lenses, its − button folds it. Found by itself; `second_lens` sets it for other cameras, or `false` leaves it out.
- **Hold to talk**: a microphone button speaks through the camera while it is held, red once the camera hears you; the camera's sound comes on for the answer. On the video, in fullscreen and in the mini card's live player. It is Home Assistant's own two-way audio: the button shows for the cameras whose integration supports it (Tapo Cameras, Reolink, Ring), over WebRTC, when Home Assistant is opened over HTTPS. `hide_overlay: [talk]` leaves it out.

### Fixes
- **Pan and tilt**: an arrow whose button was never pressed before can be pressed. It was greyed out until pressed elsewhere in Home Assistant.
- **Preset positions**: the list keeps its dark look in Safari and other WebKit browsers, whatever the system draws.
- An arrow pressed with Enter or Space stops the camera after its step, on cameras that move until told to stop (Reolink).
- Near the end of a page, leaving fullscreen no longer scrolls the page up: a camera and the recordings.

## 1.12.4 - 2026-12-27

### Fixes
- With the classic header (`illustration: false`), a page scrolled to its end no longer moves up when the card is drawn again.
- On the mini card, the status pill keeps its place when the card is drawn again.
- When a value changes, the card is updated in place instead of being written again: hover, focus, scroll and animations are kept.

## 1.12.3 - 2026-12-27

### Performance
- The card is no longer written again when an update changes nothing it shows, such as a sensor's last decimals.

## 1.12.2 - 2026-12-26

### Fixes
- **Live** is said once the stream plays. Before its first frame, and whenever it drops, the picture and the mini card's live player say *Connecting…* (juju35/ha-camera#127).
- **Mini card**: the button on its still picture has a play mark instead of the red dot, as that picture is not live.

## 1.12.1 - 2026-12-26

### Fixes

- **Recordings**: four texts were missing. A folder without recordings said *rec_no_days*, the favourites without any *rec_no_favs*, and the day and the position had no name for screen readers.
- **Fullscreen**: a double click on its button left the browser in fullscreen with the card's small buttons. It now opens once.
- The live video no longer stops in fullscreen when the page under it closes up and scrolls the card out.

## 1.12.0 - 2026-12-26

### Features

- **Frigate cameras**, as on ha-camera: an HD | SD switch that plays Frigate's sub-stream (`{camera}_sub`) in SD, straight from Frigate's go2rtc through its integration, for this browser alone; `fullscreen_quality` goes with it. A stream that brings no picture gives way to Home Assistant's player (juju35/ha-security-panel#39).
- **The native camera of a Frigate one** (Tapo…), as on ha-camera: the only one of its area, or the one with its name, or `controls_from`. Its privacy, pan and tilt, night light, crying and other sensors, and its recordings complete the card. While Frigate is unavailable, it plays in its place with *Frigate unavailable* on the picture, and its sensors take over from Frigate's, crying first; if nothing hears the baby then, the card says *Offline*, not *Calm*; without one, the video says it instead of *Offline*. `controls_from: false` leaves it out.
- `frigate` option (also in the visual editor): `player` (`auto`, `frigate` for every stream straight from Frigate, or `home_assistant`), `sd_stream` for another name of the sub-stream, `instance` (YAML) with several Frigate servers.

## 1.11.2 - 2026-12-25

### Fixes

- **A camera whose WebRTC fails** plays HLS alone. Home Assistant's player took over before, and opened HLS and WebRTC side by side: two sessions, which cameras that allow few of them (Tapo…) answer by dropping one. WebRTC is tried again behind the picture, after 1, 5, then every 15 minutes, and takes over once it plays; if HLS stops meanwhile, the camera stays on one session and is not tried again behind (juju35/ha-security-panel#33).

## 1.11.1 - 2026-12-25

### Features

- `recordings_admin_only` (also in the visual editor, off by default): the card's recordings for the administrators only.

### Fixes

- **Recordings of Tapo Cameras** (ha-tapo) that could never start in some browsers: the player is given a recording once it is copied from the camera, which takes 25 s or so for 1:40, instead of waiting on a silent address. *Copying from the camera…* says so meanwhile, and a copy cut by a time limit on the way is asked for again.

## 1.11.0 - 2026-12-24

### Features

- The header shows a real nursery behind the picture, with its cot, the same as in the other ha-* cards, instead of a kids' room with bunk beds.

## 1.10.0 - 2026-12-24

### Features

- The header puts the baby first, large, in front of a quiet nursery: asleep, or in tears with sound waves. It was a small crib under
  a mobile.
- `illustration_style` (YAML and visual editor) picks its picture: `monitor` (default), the parent's unit with the baby on its screen
  and the level of the sound in its lights; `crib`, the bed seen from above; `bassinet`; `portrait`, the baby close up.
- Each alert has its own picture, whatever the style: a covered face, an empty bed, the baby awake at the fence. Privacy and
  offline: a dark screen, or the picture barely visible, with their sign.

### Fixes

- The picture fades where the text begins, so that a long title or status stays readable over it.

## 1.9.0 - 2026-12-23

### Features
- **Recordings on a timeline**, in a section at the foot of the card: the 24 hours of the day with a block per recording, a tap playing that moment, and the recordings side by side; previous and next day, play / pause, position, speed, zoom, sound, picture, download, fullscreen, back to live, and favourites kept with the Home Assistant user (juju35/ha-camera#151).
- `recordings` (YAML and visual editor): the folder of the camera's recordings in Home Assistant's media, with `day_format`, `file_format`, `autoplay` and `thumbnails` in YAML; `false` for none. The SD card of a Tapo Cameras (ha-tapo) camera is found by itself (juju35/ha-camera#151).

## 1.8.0 - 2026-12-23

### Features
- The live video now goes fullscreen in **HD**: the camera's **Stream quality** is set to it, and back to what it was on the way out. It is the camera's own stream, so every viewer gets it. `fullscreen_quality` (YAML and visual editor) changes it: `hd` (default), `sd`, or `same` to change nothing, as before (juju35/ha-camera#148).
- The quality picked with the HD / SD switch in fullscreen now lasts until fullscreen is left, as on ha-camera: the one from before comes back. The switch in the header still sets it for good (juju35/ha-camera#148).
- `overlay_timeout` (YAML and visual editor): the label and the buttons over the video fade out after that many seconds, in the card as in fullscreen, and come back with a touch, a mouse move or a key. Faded, they cannot be pressed: the first tap only brings them back. A motion or a sound heard stays on screen. `0` (default) never hides them (juju35/ha-camera#149).
- `hide_overlay` (YAML): the list of what to leave out of the video: `live`, `quality`, `sound`, `pip`, `details`, `full`, `ptz`, `preset`, `light`, `track`, `siren` (juju35/ha-camera#149).

## 1.7.0 - 2026-12-23

### Features
- Zoom in on the picture, as on ha-camera, in the card, the unfolded mini card and fullscreen: pinch with two fingers or on a trackpad, or double-tap a point for 2.5×, up to 5×. One finger or the mouse moves the picture (past its top or bottom, the finger scrolls the page), the mouse wheel zooms in fullscreen, and the zoom level at the top left goes back to the whole picture, as does going fullscreen or leaving it (juju35/ha-camera#145).
- A single tap still opens and leaves fullscreen, after a short wait (0.28 s) for a second tap.

## 1.6.6 - 2026-12-19

### Fixes
- Live video, as in ha-camera-card: a camera that offers WebRTC (a Tapo through go2rtc) plays it alone, with its last still as the picture while the session starts. Home Assistant's player started HLS and WebRTC side by side and kept the one that loaded — two sessions on the camera, a black frame, then the picture changing size as each player took over, most visible when opening fullscreen. Home Assistant's player stays the fallback for the other cameras and a WebRTC session that brings no video.

## 1.6.5 - 2026-12-19

### Fixes
- Fullscreen: the picture no longer jumps in size while the live stream connects. Home Assistant's player is told to show the whole picture, letterboxed, from its first image to the live stream, instead of a cropped poster first.

## 1.6.4 - 2026-12-19

### Fixes
- Fullscreen in a dashboard of the Home Assistant app: a tap on the video now covers the whole screen again. Where the app does not offer the browser's fullscreen, the card's own one was held inside the card by the dashboard around it (sections, a theme's effects); the video is now raised above the page.

## 1.6.3 - 2026-12-13

### Fixes
- Mini card: `illustration: false` now applies to the folded view too. Only the expanded view honoured it: the folded card kept the illustrated nursery. It now shows the full card's plain header — the badge, the title, the status pill, the HD / SD switch and the privacy toggle — above the picture, and the zoom button works as before.

## 1.6.2 - 2026-12-10

### Fixes
- Translations: a card built before its language had loaded — masonry view, a view kept in cache, a cold start of the mobile app — is now redrawn in that language once it is in, attached to the page or not; a language file that fails to load is fetched again (after 1, 2, 4, 8 then 16 s); the language picked in Home Assistant is fetched at start-up as well as the page's. The visual editor's labels and options follow too.
- Action buttons follow the ha-* charter: outlined on a see-through face, the ones that are on (night light, tracking) with an amber outline, icon and text, no fill.

## 1.6.1 - 2026-12-10

### Fixes
- Status pill: placed again whenever the card's width changes, even by a fraction of a pixel. The width was rounded, so a card crossing a CSS breakpoint by a quarter of a pixel kept the old placement, the title cut beside the label.
- Status pill: a title or a label cut by less than a pixel is now seen — their whole widths are measured from their text (fractional), not from the whole-pixel scroll and client widths.

## 1.6.0 - 2026-12-09

### Features
- **Mini card, compact view: the picture as ha-camera-card's**: **privacy in the header** (the round button, red live dot or green lock, as in the full card), **details and fullscreen** as glass buttons in the picture's top right corner, the **label** bottom left — the red dot and *Live*, a tap opens the live player — and the night light, lullaby, microphone and tracking bottom right.
- **Picture label, as ha-camera-card's** (full and mini cards): *Live* moves to the bottom left, and a **motion** shows there as a pulsing amber motion icon (the *Movement* badge is gone), a **sound** as a pulsing amber icon — a baby face while crying, a waveform for a noise. The preset list moves to the top left.

### Fixes
- **Mini card, compact view: the buttons on the picture are the size of ha-camera-card's**: 30 px (36 px on a touch screen), 6 px apart and 8 px from the edges, instead of the fullscreen buttons' 40 px.

## 1.5.0 - 2026-12-09

### Features
- **Mini card, compact view: the full card's buttons, on the picture**: the night light, lullaby, microphone, tracking, **Privacy** (which the compact view lacked) and **Live** as round smoked-glass buttons in the picture's bottom right corner, as the fullscreen corner buttons and ha-camera's mini card — the same set and order as the full card's tiles, the icon in colour when on; tap to toggle, hold for the details.
- **Privacy in the header**, as in ha-camera-card: a round button at the header's right — the red live dot while the camera films, a green lock while it is hidden; tap to toggle, hold for the details. It leaves the buttons under the video (the compact view keeps it on the picture).
- **Video edge to edge**: in the full card (and the mini card unfolded), the camera's picture now takes the card's whole width, right under the banner, as in the compact view.

### Fixes
- **Mini card, compact view: a tap on the picture goes fullscreen again** (1.4.0 had it open the live player): the video fullscreen with all its controls (pan / tilt, night light, tracking, alarm, HD / SD); out of fullscreen, the card is compact again. **Live** still opens the live player.

## 1.4.0 - 2026-12-09

### Features
- **Mini card: live player on demand**: **Live**, or a tap on the picture, now opens the card's own player in a popup at the top of the card instead of the full card in fullscreen — the same player as ha-camera's mini card. It says what it is doing: *Connecting…* over the blurred last picture, **Live** with the time watched, **Unavailable** with **Retry** when no picture comes within 20 seconds (no retry of its own, so a camera on battery is not woken again and again). Sound, fullscreen and details buttons; ✕, Escape, a click outside the card, the card leaving the screen, the page hidden or the zoom to the full card close it, and its stream stops at once. The player stays in place, its stream going on, while the card under it is drawn again; turning privacy on closes it at once; closing it gives the focus back to **Live**. **Live** now always plays the live stream, even with `live: false`, which only keeps the full card's video to the camera's picture.

## 1.3.0 - 2026-12-08

### Features
- **Fullscreen buttons**: the night light, tracking and the camera's **alarm** (a `siren`, ha-tapo's *Alarm*) in the bottom right corner, above the pan / tilt pad, as ha-camera-card's corner buttons. The alarm sounds only once confirmed at the top of the picture (the question closes by itself after 6 s) and stops at once; red and pulsing while it sounds. New `siren` role.

### Fixes
- **Tracking in the folded mini card**: a round button next to the microphone toggles the camera's tracking (ha-tapo's *Auto track* on the C840, now that ha-tapo 1.4.1 no longer creates its baby tracking switch), as the full card's Tracking button does; it lights up while on.
- **HD | SD switch in the folded mini card** too, under the title as in the full card.

## 1.2.2 - 2026-12-08

### Fixes
- **HD | SD switch** under the title, before the subtitle, where ha-camera-card's header has it for a single camera; the status pill stays beside the title.
- **Fullscreen**: *Live* and the HD | SD switch at the bottom left, as in ha-camera-card's fullscreen; the preset list moves to the top left, out of their way.

## 1.2.1 - 2026-12-08

### Fixes
- **HD | SD switch** moved to where ha-camera-card has it: in the header, right of the title, on the title's line (the status pill goes under the title when they do not fit together). The folded mini card leaves it to its full view, as ha-camera's mini card does. In a narrow header the nursery drawing gives up its window so that the title keeps its room.

## 1.2.0 - 2026-12-08

### Features
- **HD | SD switch**, as in ha-camera-card: both options shown, the current one raised, on the camera's picture of the full card (always shown, no longer a button hidden until hover) and of the mini card; the arrow keys pick the other option. It drives ha-tapo's *Stream quality* select.

### Fixes
- **Tracking button on the Tapo C840**: the camera refuses changes to baby tracking (ha-tapo 1.4.1 drops that switch), so the button now drives its auto track.

## 1.1.0 - 2026-12-08

### Features
- **Mini card, folded**: the camera's picture edge to edge under the banner (refreshed every 10 s, no live session held), the sound (quiet, noise, crying for…, last cry) and the night (time asleep, cries) written on it, and round buttons along its foot — night light, lullaby, microphone, and **Live**, which opens the full card with its video fullscreen. Without a camera, the lines and buttons sit under the banner. A red outline while the baby cries.

## 1.0.0 - 2026-12-08

### Features
- **Baby monitor card** (`custom:baby-monitor-card`): the illustrated nursery (window, night light, crib, mobile, sound waves, day and night), the status pill (calm, noise, crying, face covered, out of the crib, fence crossed, privacy, offline), the live video in the card (sound, HD / SD, picture in picture, details, fullscreen with the screen kept awake, stopped off screen), pan and tilt with a round pad and the preset positions, the climate tiles against their ideal range, sound, night light, heart rate, oxygen and motion tiles, the sound of the last hour in 12 bars, the actions (night light, lullaby, mute, baby tracking, privacy, live), the detection settings as chips, and the Tonight section (night strip, time asleep, cries, Baby Buddy's last feed and diaper change).
- **Baby monitor mini card** (`custom:baby-monitor-mini-card`): the banner on two lines with the sound of the last hour as its floor strip, and a zoom to the full card.
- **Entities found by themselves** from the monitor's device or an area, for ha-tapo (Tapo C840), Philips Avent, CuboAI, Nanit, Owlet, Harbor, Baby Buddy, Frigate and others; `entities:` sets any role by hand.
- Visual editor, light and dark themes, 22 languages.
