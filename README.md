# live-wallpaper

[![test](https://github.com/VinVirtual/live-wallpaper/actions/workflows/test.yml/badge.svg)](https://github.com/VinVirtual/live-wallpaper/actions/workflows/test.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A phone lock screen that follows the time of day, the weather and the date, drawn on the phone itself.

![Seven phones side by side: the same mountain lake and lighthouse coast at dawn, on a cloudy morning, at sunset, in rain, in snow, at dusk and under a full moon](examples/hero.jpg)

You write a small theme file: a scene, your city, a few lines of text. live-wallpaper turns it into **one script for the free [Scriptable](https://scriptable.app) app** on iPhone. A Shortcuts automation runs the script and sets the picture as the lock screen.

<img src="examples/lake/day.webp" width="300" height="534" align="right" alt="One day on the lock screen in 14 seconds: night, dawn, a cloudy morning, rain, a clear afternoon, sunset and moonlight">

- **The sun decides, not the clock.** Sunrise and sunset are computed on the phone from latitude and longitude. Seven phases, from night to dusk, with colours that blend at every minute. Polar day, polar night and daylight saving are handled.
- **Real weather.** Clear, cloudy, overcast, fog, rain, snow and storm from Open-Meteo, with no key and no account. Offline, it uses the last answer for up to 3 hours, then leaves the weather out.
- **Nothing under the clock.** Each iPhone size has a map of the clock, widgets, torch, camera and swipe bar. The words stay clear of all of them.
- **Always readable.** The ground under the words is adjusted until the contrast is high enough, and the real pixels are measured before you build.
- **Seasons and special days.** Snow on the pines in winter, blossom in spring, amber trees in autumn, and your own dates with petals, leaves, fireflies or fireworks.
- **No debugging on the phone.** A simulator runs the very same script on your computer and draws every phase, weather and phone size.

It is packaged as a [Claude Code](https://claude.com/claude-code) skill: `SKILL.md` tells the assistant how to make a theme with you and set it up. It works the same by hand.

<br clear="right">

**What it is not:** a moving wallpaper. The picture changes when an automation runs the script, because iOS never refreshes a lock screen by itself. And it was **not yet tested on a real phone**: see [what was verified](references/verified.md).

## Install

Needs Node.js 20 or newer. The `film` command also needs ffmpeg.

```bash
git clone https://github.com/VinVirtual/live-wallpaper ~/.claude/skills/live-wallpaper
cd ~/.claude/skills/live-wallpaper && npm ci
./check_env.sh
```

`npm ci` installs one package, [@napi-rs/canvas](https://www.npmjs.com/package/@napi-rs/canvas) (MIT), which draws the previews. The script for the phone does not contain it.

## Quick start

```bash
L=~/.claude/skills/live-wallpaper/live-wallpaper
$L new my-wallpaper --scene lake        # or coast. Then edit my-wallpaper/theme.json
$L lint my-wallpaper/theme.json         # runs the script for the phases, weathers and phone sizes
$L sheet my-wallpaper/theme.json        # two contact sheets in my-wallpaper/out. Look at them
$L build my-wallpaper/theme.json        # my-wallpaper/live-wallpaper.js, for Scriptable
$L times my-wallpaper/theme.json        # which automations to make for your city
```

Then follow [the iPhone steps](references/iphone-setup.md). The parts people miss: the lock screen must already be a photo, "Show Preview" and "Crop to Subject" must be off, automations must run without asking, and you need one automation for each time of day.

| Command | Makes |
|---|---|
| `render theme.json --at 2026-06-21T21:30 --weather rain --phone 402x874 --frame` | one picture, with or without the phone around it |
| `render theme.json --at now --weather live` | the picture for this moment, with the real weather |
| `sheet theme.json` | [every phase and weather](examples/lake/sheet-weather.jpg), and [every phone size with its zones](examples/lake/sheet-phones.jpg) |
| `film theme.json --weather "clear, rain@8, clear@12"` | [one day as an MP4](examples/lake/day.mp4) |
| `phones` | the 11 screen sizes in the map, from iPhone SE to 18 Pro Max |

All theme fields, with palettes, notes for a phase or a weather, eleven languages and your own art, are in [references/theme.md](references/theme.md).

## How it works

1. **Check.** The theme is read as untrusted input. All mistakes are listed at once. Pictures must be real PNG or JPEG files inside the theme's folder, up to 400 KB each.
2. **Build.** The drawing code in `src/phone/` and the theme are joined into one file of about 80 KB with no imports. The theme goes in as escaped JSON, so text can not become code.
3. **Simulate.** `src/sim/shim.mjs` stands in for Scriptable: `DrawContext`, `Path`, `Font`, `Request`, `FileManager` and so on. It throws on any member that is not in Scriptable's documentation. The recorded drawing steps are painted with Skia.
4. **Measure.** `lint` checks where every line of text lands, whether it fits, and its contrast against the pixels behind it. For the two example themes the lowest contrast is 7.5 to 1, where 4.5 is the usual minimum.
5. **Run on the phone.** The script finds the sun's height, asks for the weather, draws, and hands a JPEG to Shortcuts.

Sun times match the US Naval Observatory within 2 minutes for the seven places and dates in the tests.

## Limits

- **Not tested on a real iPhone.** The code uses only documented Scriptable features, but running time and memory on a phone are unknown. If memory runs out, use `"quality": "light"`.
- **The zones are estimates.** Apple does not publish where the clock and buttons sit. The folding iPhone Duo has not been worked out.
- **Preview fonts are stand-ins.** Gelasio for Georgia (same widths) and Inter for the system font (close).
- **Weather is as old as the last run.** The free Open-Meteo service is for non-commercial use.
- **Languages** other than English were not proofread by native speakers. `strings` replaces any word.
- Lines are broken at spaces, and between characters for Chinese and Japanese. Thai and other scripts without spaces may break in odd places.
- The moon has its true phase, but its place in the sky is chosen for the picture.
- **Android** has no Scriptable. [references/android.md](references/android.md) describes a Termux route that nobody has tested yet.

## Privacy

The script sends one request, to `api.open-meteo.com`, with the coordinates of your theme rounded to two decimals (about a kilometre). It does not use your location, and there is no tracking. `"weather": false` turns even that off. The coordinates and notes are readable inside the script, so take them out before you share it.

## Tests

```bash
npm test
```

80 tests: sun and moon against published values, phase choice at the boundaries, polar regions, clock changes, theme mistakes, paths that leave the folder, text wrapping in several scripts, contrast in every phase, cache and offline behaviour, hostile text, and size limits. They need no network.

## Layout

```
src/phone/     the code that runs on the phone: sun, phases, weather, text, safe areas, scenes
src/sim/       the simulator: Scriptable stand-in, painter, phone frame, sheets, film
src/*.mjs      command line, theme checks, build, lint
templates/     the two starting themes: lake (Bergen) and coast (Hobart)
examples/      both themes with their script and pictures, and make-demo.mjs that made them
references/    theme fields, iPhone steps, Android, what was verified
```

## Licence

MIT. See `LICENSE`. The two preview fonts are under the SIL Open Font License, see [ASSETS.md](ASSETS.md). Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).

This project is not connected with Apple, Scriptable or Open-Meteo.
