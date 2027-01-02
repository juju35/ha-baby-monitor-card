# ha-baby-monitor-card

<!-- ha-marketplace:exclude-start -->
[![Marketplace](https://img.shields.io/badge/Marketplace-Custom-41BDF5.svg)](https://www.home-assistant.io/integrations/marketplace/)
[![HACS Validation](https://github.com/juju35/ha-baby-monitor-card/actions/workflows/hacs.yml/badge.svg)](https://github.com/juju35/ha-baby-monitor-card/actions/workflows/hacs.yml)
[![Validate](https://github.com/juju35/ha-baby-monitor-card/actions/workflows/validate.yml/badge.svg)](https://github.com/juju35/ha-baby-monitor-card/actions/workflows/validate.yml)
[![Lint](https://github.com/juju35/ha-baby-monitor-card/actions/workflows/lint.yml/badge.svg)](https://github.com/juju35/ha-baby-monitor-card/actions/workflows/lint.yml)
[![Release](https://img.shields.io/github/v/release/juju35/ha-baby-monitor-card)](https://github.com/juju35/ha-baby-monitor-card/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/juju35/ha-baby-monitor-card/blob/main/LICENSE)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/julienstep9)
<!-- ha-marketplace:exclude-end -->

<p align="center"><img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/icon.svg" alt="Baby Monitor Card" width="120"></p>

<p align="center">💛 <b>Free and open source.</b> Support my work with a coffee or a <a href="https://github.com/juju35/ha-baby-monitor-card">star on GitHub ⭐</a><br>
<a href="https://buymeacoffee.com/julienstep9"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="36"></a></p>

<p align="center">
  <a href="https://www.tapo.com/"><img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/tapo.png" alt="Tapo" height="40"></a>&nbsp;&nbsp;
  <a href="https://reolink.com/"><img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/reolink.png" alt="Reolink" height="40"></a>&nbsp;&nbsp;
  <a href="https://www.philips.com/avent"><img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/philips_avent.png" alt="Philips Avent" height="40"></a>&nbsp;&nbsp;
  <a href="https://getcubo.com/"><img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/cuboai.png" alt="CuboAI" height="40"></a>&nbsp;&nbsp;
  <a href="https://www.harborsleep.com/"><img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/harbor.png" alt="Harbor" height="40"></a>&nbsp;&nbsp;
  <a href="https://www.hatch.co/"><img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/hatch.png" alt="Hatch" height="40"></a>&nbsp;&nbsp;
  <a href="https://github.com/babybuddy/babybuddy"><img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/babybuddy.png" alt="Baby Buddy" height="40"></a>&nbsp;&nbsp;
  <a href="https://frigate.video/"><img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/frigate.png" alt="Frigate" height="40"></a>&nbsp;&nbsp;
  <a href="https://ffmpeg.org/"><img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/ffmpeg.png" alt="FFmpeg" height="40"></a>
</p>

A Lovelace card for **baby monitors**: the baby drawn large in the header (asleep, crying with sound waves, its face covered, out of its bed; the night light glows), in the picture of your choice, the live video, the room's climate against its ideal range, the sound of the last hour, the night light, the lullaby and the night so far — for any baby monitor integration, and for the **Tapo C840** with [ha-tapo](https://github.com/juju35/ha-tapo).

[![Open your Home Assistant instance and open a repository inside the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=juju35&repository=ha-baby-monitor-card&category=plugin)

| Card | Type | What it shows |
|---|---|---|
| [Baby monitor](#screenshots) | `custom:baby-monitor-card` | The nursery, the live video, the climate, the sound of the last hour, the actions, the detections and the night so far. |
| [Baby monitor mini](#baby-monitor-mini) | `custom:baby-monitor-mini-card` | The nursery banner with the sound of the last hour as its floor, the camera's picture with the sound and the night on it, quick buttons, and a zoom to the full card. |

| Calm | Crying |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-calm.png" alt="Calm" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-crying.png" alt="Crying" width="400"> |

## Features

- **Status at a glance**: *Calm*, *Noise*, *Crying*, *Face covered*, *Out of the crib*, *Fence crossed*, *Privacy* or *Offline*, in the pill of the header and the colour of the card; under the title, how long the baby has been crying, since when the monitor is offline, or the room's climate
- **Illustrated nursery**, four pictures to choose from (`illustration_style`): the **monitor** and the baby on its screen, its lights following the sound; the **crib** seen from above; the **bassinet**; the baby **close up**. The baby sleeps under floating *z*, cries with red sound waves, amber ones for a noise; a covered face, an empty bed and a crossed fence have their own drawing; the night light glows when it is on; grey when the monitor is offline; the dark theme brings the night
- **Live video** in the card, edge to edge under the banner, with Home Assistant's own player (WebRTC through go2rtc, HLS or MJPEG, whichever the camera offers): a *Live* label bottom left (*Connecting…* until the stream shows, and when it drops), as ha-camera-card's, with a pulsing amber icon for a motion and for a sound (a baby face while crying); **sound** button (the stream starts muted, as browsers ask), an **HD | SD switch** under the title, before the subtitle (as in ha-camera-card's header for a single camera; in the mini card too) with ha-tapo's *Stream quality* select, **picture in picture**, the camera's **details**; **tap the picture for fullscreen** (*Live* and the HD | SD switch at the bottom left, the preset list at the top left, the night light, tracking and **alarm** buttons at the bottom right — the alarm sounds only once confirmed; the screen stays awake; on iPhone the card covers the screen), tap again or press Escape to come back; the stream stops while the card is off screen or the page hidden; `live: false` shows the camera's picture refreshed every 10 s
- **Zoom in on the picture** (as on ha-camera), in the card as in fullscreen: pinch with two fingers (or on a trackpad), or **double-tap** a point for 2.5×; up to 5×. One finger, or the mouse, then moves the picture; in the card, a finger past its top or bottom scrolls the page. A second double tap, or a tap on the zoom level at the top left, shows the whole picture again, as does going fullscreen or leaving it. In fullscreen, the mouse wheel zooms too. The zoom is digital: HD shows more detail
- **Pan and tilt** (as on ha-camera): a button shows a round pad of four arrows in the corner of the picture (always in fullscreen); hold an arrow to keep moving, or use the arrow keys; step buttons (Tapo `move_*`, EZVIZ) repeat while held, continuous ones (Reolink `ptz_*` with `ptz_stop`) move from the press to the release; the camera's **preset positions** in a list beside the pad (ha-tapo's *Preset*, Reolink's `ptz_preset`, `move_to_preset`)
- **Optical zoom** (as on ha-camera): with the arrows, or alone for a camera that does not turn, a bar moves the camera's own lens: − and +, held to keep zooming, and a slider between them when the camera tells its zoom (the lens then moves once you let go). The device's zoom `number` first (Reolink's `number.*_zoom`, UniFi Protect's zoom level), else its zoom buttons (Reolink's `ptz_zoom_in` and `ptz_zoom_out`, which Home Assistant leaves disabled until you enable them)
- **Dual lens cameras** (as on ha-camera; Tapo C840, Reolink): one lens is large and live, the other a small **still picture** over it, taken again every 10 seconds, so that the camera plays **one stream** in the browser. Tap the small picture to swap the lenses; its − button folds it into a button that brings it back (held, it swaps the lenses at once). On a video narrower than 340 px there is only that button, and a tap swaps the lenses. This browser remembers your choice
- **Hold to talk** (as on ha-camera): a microphone button speaks through the camera while it is held — with the mouse, a finger, Enter or Space — and is red once the camera hears you; the camera's sound comes on for the answer. On the video, in fullscreen and in the mini card's live player. It is Home Assistant's own two-way audio, still a preview there: the button shows only for a camera whose integration supports it (Tapo Cameras, Reolink, Ring), played over WebRTC, when Home Assistant is opened over **HTTPS**
- **Privacy**: a round button at the header's right, as in ha-camera-card — the red live dot while the camera films, a green lock while it is hidden (tap to toggle, hold for its details); while the privacy switch is on, the video gives way to a panel with a *Show the camera* button
- **Climate tiles**: temperature and humidity against their ideal range (18–22 °C, 40–60 %, configurable), with a marker on the range; sound, night light (with its brightness), heart rate and oxygen (Owlet, Miku…), motion
- **Sound of the last hour**: 12 bars of 5 minutes — calm, noise, crying — and when the baby last cried; *Unavailable*, not *Quiet*, while the sensors that listen do not answer
- **Actions**: night light (hold for its brightness), lullaby (a media player, a switch or a script), microphone mute, tracking (baby tracking, else auto track), live video (privacy is in the header)
- **Tapo C840** (with [ha-tapo](https://github.com/juju35/ha-tapo) 1.4.0+): night light with brightness, crying and motion, microphone mute, privacy, tracking (its auto track: the C840 refuses changes to baby tracking), HD | SD, and its detection settings as chips — crying, face cover, sleep, leaving, safe fence
- **Tonight** (folded): the night strip from `night_start` — asleep, awake, noise, crying — the time asleep, the cries, and Baby Buddy's last feed and diaper change
- **Entities found by themselves** from the monitor's device (or an area); any of them can be set by hand
- **Mini card**: the banner with the sound of the last hour as its floor strip, then the camera's picture edge to edge (refreshed every 10 s), the sound and the night written on it, laid out as ha-camera-card's picture: privacy in the header, details and fullscreen top right, the *Live* label bottom left (motion and sound on it; a tap opens the live player), the night light, lullaby, microphone and tracking as round glass buttons bottom right (in colour when on); a tap on the picture puts the video fullscreen with all its controls, and out of it the card is compact again; a red outline while the baby cries; its zoom button opens the full card in place
- **Live player on demand** (mini card): **Live** opens the card's own player in a popup at the top of the card — *Connecting…* over the blurred last picture, then **Live** with the time watched, or **Unavailable** with **Retry** when no picture comes within 20 seconds (never retried by itself); sound, fullscreen and details buttons. ✕, Escape, a click outside the card, the card leaving the screen, the page hidden, privacy turned on or the zoom to the full card close it, and its stream stops at once — the same player as ha-camera's mini card. **Live** always plays the live stream, even with `live: false` (which only keeps the full card's video to the camera's picture)
- Visual editor for both cards, light and dark themes, 22 languages, no external dependency

## Supported integrations

The card sorts the entities of the monitor's device into roles by their domain, device class and name; `entities:` sets any of them by hand. Among the integrations it works with:

| | Integration | What the cards show |
|:---:|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-tapo/main/custom_components/tapo_cameras/brand/icon.png" alt="Tapo" width="20" height="20"> | [Tapo Cameras (ha-tapo)](https://github.com/juju35/ha-tapo) (Marketplace) | Tapo C840 and other Tapo cameras: video, crying, motion, night light, mute, privacy, tracking (auto track), pan and tilt, presets, HD / SD, detection settings |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/reolink.png" alt="Reolink" width="20" height="20"> | [Reolink](https://www.home-assistant.io/integrations/reolink/) (built in) | Reolink cameras, whatever the language of their entity ids: video, both lenses, crying, motion, privacy, auto tracking, siren, pan and tilt, presets, optical zoom |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/philips_avent.png" alt="Philips Avent" width="20" height="20"> | [Philips Avent Baby Monitor](https://github.com/thekoma/aventproxy) (Marketplace) | SCD973 / SCD923: video, temperature, night light, lullabies, sound and motion |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/cuboai.png" alt="CuboAI" width="20" height="20"> | [CuboAI](https://github.com/niruse/cuboai) (Marketplace) | Alerts, night light, camera status |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/home_assistant.png" alt="" width="20" height="20"> | [Nanit](https://github.com/indiefan/home_assistant_nanit) (add-on + MQTT) | Video, temperature, humidity |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/home_assistant.png" alt="" width="20" height="20"> | [Owlet](https://github.com/idomp/owlet) (Marketplace) | Heart rate and oxygen |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/harbor.png" alt="Harbor" width="20" height="20"> | [Harbor Sleep](https://www.home-assistant.io/integrations/harbor/) (built in) | Harbor baby monitor |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/hatch.png" alt="Hatch" width="20" height="20"> | [Hatch Rest](https://github.com/dahlb/ha_hatch) (Marketplace) | Night light and sound machine, as `night_light` and `lullaby` in `entities` |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/babybuddy.png" alt="Baby Buddy" width="20" height="20"> | [Baby Buddy](https://github.com/jcgoette/baby_buddy_homeassistant) (Marketplace) | Last feed and last diaper change |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/frigate.png" alt="Frigate" width="20" height="20"> | [Frigate](https://github.com/blakeblackshear/frigate-hass-integration) (Marketplace) | Crying (audio detection) and motion from any camera; live video, with its sub-stream in SD |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/images/ffmpeg.png" alt="FFmpeg" width="20" height="20"> | [FFmpeg noise](https://www.home-assistant.io/integrations/ffmpeg_noise/) (built in) | Sound from any camera (Reolink, Tapo C2xx…) |

<!-- ha-marketplace:exclude-start -->
## Installation

### Via the Marketplace (recommended)

Click the button below to add the repository directly:

[![Add to the Marketplace](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=juju35&repository=ha-baby-monitor-card&category=plugin)

Or manually:

1. Open **Settings → Marketplace → Add from link** (top right; this needs a GitHub account connected)
2. Add `https://github.com/juju35/ha-baby-monitor-card` — Type: **Dashboard**
3. Open **Baby Monitor Card** and click **Install**
4. Clear your browser cache and refresh

The Marketplace registers the dashboard resource for you: `/local/community/ha-baby-monitor-card/ha-baby-monitor-card.js`.

### Manual

1. Download `ha-baby-monitor-card.js` and the `ha-baby-monitor-card.i18n.*.js` translation files from the [latest release](https://github.com/juju35/ha-baby-monitor-card/releases/latest)
2. Copy them all to `/config/www/` (without the translation files, the cards show in English)
3. Go to **Settings → Dashboards → Resources** → Add resource:
   - URL: `/local/ha-baby-monitor-card.js`
   - Type: **JavaScript Module**
4. Clear your browser cache and refresh
<!-- ha-marketplace:exclude-end -->

## Configuration

Every option is in the visual editor but `entities`, `ideal_temperature` and `ideal_humidity` (YAML, in its advanced section). In YAML:

```yaml
type: custom:baby-monitor-card
device: 0123456789abcdef0123456789abcdef   # the baby monitor's device: its entities are found by themselves

# Or any role by hand (an empty one leaves it out)
type: custom:baby-monitor-card
area: nursery
entities:
  camera: camera.nursery
  cry: binary_sensor.nursery_crying
  temperature: sensor.nursery_temperature
  humidity: sensor.nursery_humidity
  night_light: light.nursery_night_light
  lullaby: media_player.nursery_speaker
  last_feed: sensor.baby_last_feeding
ideal_temperature: [19, 21]
```

| Option | Type | Default | Description |
|---|---|---|---|
| `device` | string | — | Both: the baby monitor's device (`device`, `area` or `entities` is needed) |
| `area` | string | — | Both: an area whose entities are used when there is no `device` |
| `entities` | map | — | Advanced (YAML only): role → entity, to set or replace a role: `camera`, `cry`, `sound`, `motion`, `temperature`, `humidity`, `night_light`, `lullaby`, `mute`, `privacy`, `track`, `siren`, `ptz_up`, `ptz_down`, `ptz_left`, `ptz_right`, `ptz_stop`, `zoom`, `zoom_in`, `zoom_out`, `preset`, `quality`, `heart_rate`, `oxygen`, `sleep`, `face_cover`, `leave`, `fence`, `det_cry`, `det_face`, `det_sleep`, `det_leave`, `det_fence`, `last_feed`, `last_diaper` |
| `title` | string | `Nursery` | Both: card title |
| `navigation_path` | string | — | Both: a dashboard to open from the header |
| `show_title` | boolean | `true` | Both: the title |
| `show_subtitle` | boolean | `true` | Both: the line under the title (climate, crying for, offline since) |
| `show_video` | boolean | `true` | Both: the video |
| `live` | boolean | `true` | Both: the live stream in the full card's video (`false`: the camera's picture, refreshed every 10 s); the mini card's **Live** button always plays the live stream |
| `ptz` | boolean | `true` | Both: the pan / tilt pad, the optical zoom and the preset positions |
| `fullscreen_quality` | string | `hd` | Both: the stream quality in fullscreen (`same`: unchanged). `hd` or `sd` sets the camera's own **Stream quality** select (Tapo Cameras) for the time of the fullscreen, so for every viewer, then puts it back; for a Frigate camera, it plays its sub-stream or not, in this browser alone. The HD / SD switch in fullscreen works the same way: the quality from before comes back on the way out; the header's switch sets it for good |
| `overlay_timeout` | number | `0` | Both: seconds without a touch, a mouse move or a key before the label and the buttons over the video fade out, in the card as in fullscreen (`0`: never). The next touch brings them back, and does nothing else; a motion or a sound heard stays shown. The compact view keeps its own |
| `live_permission` | string | — | Both: the entity that allows the live view (a `binary_sensor`, an `input_boolean`…). `on` offers **See live**, which starts the stream with a press; off, missing, unknown or unavailable, *Live view not allowed* and no stream is asked. Lost while it plays, the player closes, and a new press is needed once it is back. The mini card's picture and the recordings stay. A choice of display, not an access right |
| `live_ask_again` | boolean | `false` | Both: the page hidden (phone locked, another app or tab) closes the live view, which waits for a press (**See live**) when the page comes back; an answer that comes meanwhile is ignored. Scrolling changes nothing. With `live_permission` or without it |
| `second_lens` | string \| boolean | — | Both: the other lens of a dual lens camera, a camera entity; found by itself with Tapo Cameras and Reolink, `false` (YAML) for none |
| `hide_overlay` | list | — | Both, YAML only: what to leave out of the video — `live`, `quality` (HD / SD in fullscreen), `sound`, `pip`, `details`, `full`, `ptz` (the pad and the optical zoom), `optical_zoom`, `preset`, `talk`, `light`, `track`, `siren`. The compact view keeps its own buttons |
| `frigate` | map | — | Both: for a [Frigate](https://github.com/blakeblackshear/frigate-hass-integration) camera. `player`: `auto` (Home Assistant's player, Frigate's sub-stream in SD), `frigate` (every stream straight from Frigate's go2rtc) or `home_assistant` (never, and no HD / SD switch of Frigate). `sd_stream`: the go2rtc stream of Frigate played in SD (`{camera}_sub`, `{camera}` being the name of the camera in Frigate). `instance` (YAML only): the client id of the Frigate server, the camera's own by default. The HD / SD choice is kept in the browser |
| `controls_from` | string | found by itself | Both: for a Frigate camera, the native camera it reads (Tapo…): the only one of its area that does not come from Frigate, else the one with its name. The card takes from its device what the Frigate one has not (privacy, pan and tilt, night light, crying…) and its recordings, and plays it while Frigate is unavailable, with *Frigate unavailable* on the picture. A role set in `entities` wins; `false` (YAML) for none |
| `recordings` | string or map | found with Tapo Cameras and Reolink | Both: where the camera's [recordings](#recordings) are — a folder of Home Assistant's media (`/media/nursery`), or (YAML only) `{ path, day_format, file_format, autoplay, thumbnails }`; `false` for none |
| `recordings_admin_only` | boolean | `false` | Both: the recordings for the administrators only. It hides them from the card, it is not an access right: Home Assistant's media browser still lists them for every user, unless the camera's own integration refuses them (an option of ha-tapo) |
| `show_tonight` | boolean | `true` | Both: the night strip in the Tonight section |
| `illustration` | boolean | `true` | Both: the illustrated header (a plain header otherwise) |
| `illustration_style` | string | `monitor` | Both: the picture of the header: `monitor` (the baby on the parent's unit), `crib` (the bed seen from above), `bassinet` or `portrait` (the baby close up) |
| `illustration_theme` | string | `auto` | Both: `auto` (the Home Assistant theme: dark is night), `day` or `night` |
| `animations` | boolean | `true` | Both: the *z*, the lights and the waves of the header (still when the system asks for reduced motion). `false` stops everything that moves in this card, its transitions too |
| `night_start` | string | `19:00` | Both: when the night of the Tonight strip begins |
| `noise_threshold` | number | `50` | Both: the level (dB) above which a sound level sensor counts as noise |
| `ideal_temperature` | list | `[18, 22]` | Advanced (YAML only): `[min, max]` in the sensor's unit (64–72 in °F) |
| `ideal_humidity` | list | `[40, 60]` | Advanced (YAML only): `[min, max]` |
| `zoom` | boolean | `true` | Mini card: the zoom button |
| `fold` | boolean / `auto` | — | Mini card, YAML only, for a page of cards that fold on their header (House Card sets it): only its button goes from the compact view to the full card and back, a click elsewhere does not. `false`: the full card comes first |
| `language` | string | Home Assistant's | Advanced: one of the [languages](#translations) |

### Recordings

A **Recordings** section, folded at the foot of the card, plays the camera's recordings on a timeline, as [ha-camera](https://github.com/juju35/ha-camera) does: the day, its 24 hours with a block per recording (a tap plays that moment), and the recordings side by side; play / pause, position, speed, zoom, sound, a picture of the moment, download, fullscreen, **Live** to go back to the camera, and favourites kept with your Home Assistant user. Nothing is asked before it is unfolded, and no video is loaded before it is chosen. The buttons beside play go to the previous and the next recording, and one that follows within 5 seconds plays by itself; keys: Space to play, ← and → for 10 seconds, M for the sound, F for fullscreen.

With **Tapo Cameras** ([ha-tapo](https://github.com/juju35/ha-tapo), 1.6.0 or newer) and an SD card in the camera, it is found by itself. With ha-tapo 1.8.0 or newer, a recording plays while it is copied from the camera.

With **Reolink**, there is nothing to set either: the recordings of its SD card, Home Hub or NVR play as a stream, in SD until you ask for HD, with a filter by what was detected (person, vehicle, animal, package, alert) and how full the storage is; they have no download.

Otherwise, give the folder where your recordings are written:

```yaml
type: custom:baby-monitor-card
device: 0123456789abcdef0123456789abcdef
recordings:
  path: /media/nursery             # or a media-source://… address
  day_format: DD-MM-YYYY           # only when the days are not read right
  file_format: HH-mm-ss_HH-mm-ss   # the start, then the end
  autoplay: true                   # play a recording as soon as it is chosen
  thumbnails: false                # the first picture of each one, read from the videos on screen
```

The days and the hours are read from the names: folders like `2026-12-23` or `2026/12/23`, files like `10-15-00_10-16-02.mp4` or `2026-12-23_10-15-00.mp4`. A picture with the same start next to a recording is its thumbnail.

## Screenshots

| Calm (night) | Crying |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-calm.png" alt="Calm" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-crying.png" alt="Crying" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-calm-dark.png" alt="Calm, dark" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-crying-dark.png" alt="Crying, dark" width="400"> |

| Noise (nap) | Offline |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-noise.png" alt="Noise" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-offline.png" alt="Offline" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-noise-dark.png" alt="Noise, dark" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-offline-dark.png" alt="Offline, dark" width="400"> |

| Tonight unfolded | Pan and tilt | Narrow |
|---|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-tonight.png" alt="Tonight" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-ptz.png" alt="Pan and tilt" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-narrow.png" alt="Narrow" width="300"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-tonight-dark.png" alt="Tonight, dark" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-ptz-dark.png" alt="Pan and tilt, dark" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-narrow-dark.png" alt="Narrow, dark" width="300"> |

| Recordings | Recordings, dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-recordings.png" alt="The recordings on a timeline" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-recordings-dark.png" alt="The recordings on a timeline, dark" width="400"> |

| Dual lens camera | Its second lens folded |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-lens.png" alt="The telephoto lens over the wide one" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-lens-folded.png" alt="The second lens folded into a button" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-lens-dark.png" alt="The telephoto lens over the wide one, dark" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-lens-folded-dark.png" alt="The second lens folded into a button, dark" width="400"> |

| Zoomed in | Zoomed in, dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-zoom.png" alt="Zoomed in on the picture" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-zoom-dark.png" alt="Zoomed in on the picture, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-permission.png" alt="The live view waiting for a press" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-permission-dark.png" alt="The live view waiting for a press, dark" width="400"> |

**Calm animation**: *z* float up and the screen's red dot pulses (still with `animations: false`, or when the system asks for reduced motion).

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-calm-anim.gif" alt="Calm animation" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-calm-anim-dark.gif" alt="Calm animation, dark" width="400"> |

**Crying animation**: red waves leave the monitor and its lights flash up to the red.

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-crying-anim.gif" alt="Crying animation" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-crying-anim-dark.gif" alt="Crying animation, dark" width="400"> |

**Noise animation**: amber waves leave the monitor.

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-noise-anim.gif" alt="Noise animation" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-noise-anim-dark.gif" alt="Noise animation, dark" width="400"> |

### Baby monitor mini

| Calm | Crying | Zoomed in | Live player |
|---|---|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-calm.png" alt="Mini, calm" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-crying.png" alt="Mini, crying" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-zoom.png" alt="Mini, zoomed in" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-player.png" alt="Mini, its live player open: Live and the time watched, the stream and its buttons" width="320"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-calm-dark.png" alt="Mini, calm, dark" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-crying-dark.png" alt="Mini, crying, dark" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-zoom-dark.png" alt="Mini, zoomed in, dark" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-player-dark.png" alt="Mini, its live player open, dark" width="320"> |

### Pictures of the header

The default one, `monitor`, is on the captures above; the others, calm then crying:

| `illustration_style: crib` | `illustration_style: bassinet` | `illustration_style: portrait` |
|---|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-crib.png" alt="Mini, crib" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-bassinet.png" alt="Mini, bassinet" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-portrait.png" alt="Mini, portrait" width="320"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-crib-dark.png" alt="Mini, crib, dark" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-bassinet-dark.png" alt="Mini, bassinet, dark" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-portrait-dark.png" alt="Mini, portrait, dark" width="320"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-crib-crying.png" alt="Mini, crib, crying" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-bassinet-crying.png" alt="Mini, bassinet, crying" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-portrait-crying.png" alt="Mini, portrait, crying" width="320"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-crib-crying-dark.png" alt="Mini, crib, crying, dark" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-bassinet-crying-dark.png" alt="Mini, bassinet, crying, dark" width="320"> | <img src="https://raw.githubusercontent.com/juju35/ha-baby-monitor-card/main/screenshots/bm-mini-portrait-crying-dark.png" alt="Mini, portrait, crying, dark" width="320"> |

## How it works

- **Roles**: the entities of `device` (else of `area`) are sorted by domain, device class and name (entity id and translation key): a `camera`; a crying `binary_sensor`; a sound sensor (binary, or a level in dB); `temperature` and `humidity` sensors; a `light` for the night light; a `media_player`, switch or script for the lullaby; `mute` and `privacy` switches; a tracking switch (baby tracking, else auto track); a `siren` for the alarm; heart rate and oxygen sensors; sleep, face cover, leaving and safe fence sensors; the detection settings (selects or switches named `…_detection`). Baby Buddy's last feed and diaper change sensors are found anywhere. `entities:` wins
- **Status**: offline (the camera, else the main sensor, unavailable), then face covered, out of the crib, fence crossed, crying, privacy, noise, calm
- **Sound of the last hour and Tonight**: the history of the crying, sound and sleep sensors since `night_start` (at least the last hour), from the recorder, fetched again every minute and at each change of them; a bar is red with crying in its 5 minutes, amber with noise
- **Actions**: night light `light.toggle`; lullaby `media_player.media_play_pause`, `script.turn_on` or a toggle; mute, tracking and privacy `switch.toggle`; hold an action for its details
- **Live video**: Home Assistant's own player (`ha-camera-stream`, loaded with the picture cards when needed), kept across the card's redraws so that the stream never restarts; a new player only when the camera, the mode or the HD / SD stream changes; stopped off screen, in a hidden page and when the card leaves the page
- **Pan and tilt**: `button.press` on the arrow's button, again every 350 ms after 500 ms while held; with a stop button, one press at the start and the stop at the release; a preset is `select.select_option`, the optical zoom's slider `number.set_value`
- **Tonight** folds back at a click elsewhere

## Development

```bash
npm install
npm run build        # stamps the version of package.json into dist/ha-baby-monitor-card.js
npm run check        # builds and checks the bundle (run in CI)
npm test             # unit tests
npm run screenshots  # renders the cards in a mock nursery into screenshots/ (and the GIFs, needs ffmpeg)
```

The source is split into ES modules under `src/shared/` (entry `src/shared/index.js`); `npm run build` assembles them (`scripts/bundle.mjs`) into the single file the Marketplace serves.

`dist/` is not committed: `npm run build` creates it locally, CI builds it on every push, and the release workflow attaches the built files to the release, which is where the Marketplace installs them from.

### Releasing

1. Bump `version` in `package.json`
2. Add a `## <version>` section at the top of [CHANGELOG.md](https://github.com/juju35/ha-baby-monitor-card/blob/main/CHANGELOG.md)
3. Merge to `main`, then run the **Release** workflow by hand (`gh workflow run release.yml`): it builds the card, creates the tag and the GitHub release with the changelog section as notes, and attaches `ha-baby-monitor-card.js` and its translation files

## Translations

The card auto-detects the language from your Home Assistant settings. Currently supported:

| Language | Code |
|---|---|
| English | `en` |
| Français | `fr` |
| Deutsch | `de` |
| Español | `es` |
| Српски | `sr` |
| Srpski (latinica) | `sr-Latn` |
| Italiano | `it` |
| Nederlands | `nl` |
| Português (Portugal) | `pt` |
| Polski | `pl` |
| Română | `ro` |
| Dansk | `da` |
| Svenska | `sv` |
| Български | `bg` |
| Русский | `ru` |
| Українська | `uk` |
| Magyar | `hu` |
| Slovenčina | `sk` |
| Čeština | `cs` |
| Slovenščina | `sl` |
| Latviešu | `lv` |
| Ελληνικά | `el` |

Contributions for additional languages are welcome!

## License

[MIT](https://github.com/juju35/ha-baby-monitor-card/blob/main/LICENSE)

## Support

If you find this project useful, you can support its development:

<a href="https://buymeacoffee.com/julienstep9"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>
