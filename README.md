# Evangelion Military Clock

A zero-dependency HTML/CSS/SVG recreation of the NERV **Active Time Remaining** panel showing live **24-hour military time**, complete with both **3D** and full-bleed **2D** views, **Amber** and **Red** themes, and an Appliya *Evangelion vol.2: Clock*-style **EMERGENCY** countdown timer.

## Features

- **Pixel-locked Evangelion geometry:** Custom beveled 7-segment SVG digits (`HH:MM:SS` / `MM:SS:CC`), chamfered header tab, diagonal support leg, procedural rivets, and diagonal hazard stripes — zero external fonts required for the digits.
- **3D & 2D views:** Toggle between the exact homography-matched 3D perspective panel and a full-bleed edge-to-edge 2D layout (`P` key or dock button).
- **Amber & Red themes:** Switch between the iridescent **Amber** panel, alert **Red** panel, or **Auto** day/night mode (`T` key). Clicking **`RACING / レース`** switches to Red with seamless animated hazard stripes.
- **Emergency Countdown Timer:** Switch to **Timer** mode (`E` key) with presets (`5M`, `1M`, `15S`), custom `MM:SS` / `HH:MM:SS` duration, centisecond readout, power-profile speeds (`STOP`, `SLOW 0.5×`, `NORMAL 1×`, `RACING 5×`), synthesized Web Audio NERV alert beeps, and an automatic final-10-second flashing **`EMERGENCY / 非常事態`** stage with top/bottom hazard tape.
- **Discreet HUD:** Move your mouse or tap to reveal the floating control dock; it fades away automatically when idle.

## Running Locally

Open `index.html` directly in any modern browser, or serve the folder over HTTP:

```powershell
# Example with any static server, then visit http://127.0.0.1:8765/
npx serve .
```

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `T` | Cycle theme (`AMBER` / `RED` / `AUTO`) |
| `P` | Toggle `3D` / `2D` view |
| `L` | Toggle `EVA` / `24H` label (with date badge) |
| `C` | Toggle blinking / solid colons |
| `E` | Toggle Clock / Emergency Countdown Timer |
| `Space` | Hold/Resume (Clock) or Start/Pause (Timer) |
| `R` | Reset countdown (Timer) |
| `M` | Mute/Unmute timer alert SFX |
| `1`–`4` | `STOP` / `SLOW` / `NORMAL` / `RACING` |
| `F` | Toggle fullscreen |
| `H` | Hide/show HUD dock |

## URL Parameters

| Parameter | Values | Example |
| --- | --- | --- |
| `theme` | `amber`, `red`, `auto` | `?theme=red` |
| `view` | `3d`, `2d` | `?view=2d` |
| `label` | `eva`, `military` | `?label=military` |
| `blink` | `1`, `0` | `?blink=1` |
| `hud` | `0` | `?hud=0` |
| `mode` | `timer` | `?mode=timer&duration=300` |
| `duration` | seconds | `?mode=timer&duration=12&autostart=1` |
| `sample` | `HH:MM:SS` | `?sample=23:48:23` |

## Disclaimer

Unofficial fan recreation inspired by *Neon Genesis Evangelion* / *Rebuild of Evangelion*. All rights to *Evangelion* belong to their respective owners.
