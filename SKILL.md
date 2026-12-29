---
name: live-wallpaper
description: Make a phone lock screen that changes with the time of day, the weather and the date, drawn on the phone itself. On iPhone it writes one self-contained script for the free Scriptable app, run by a Shortcuts automation that sets the picture as the lock screen. A small JSON theme picks the scene, colours per phase, notes or quotes, place, units and language, with optional own art. Sunrise and sunset are computed on the phone, weather comes from a keyless service, text keeps clear of the clock, widgets and camera button, and a simulator renders every phase, weather and phone size on this computer first. Use when the user wants a live, dynamic, animated or changing wallpaper or lock screen, a weather or sunset wallpaper, a daily quote on the lock screen, a Scriptable wallpaper script, or help with the Shortcuts "Set Wallpaper" automation. On Android it can only make the pictures, with an untested Termux route.
---

# live-wallpaper

Pipeline: **theme.json** -> checked and joined with the drawing code -> **one Scriptable script** -> run in a simulator here -> run by **Shortcuts** on the phone.

Skill folder (`$L` below): this folder. Every command is `$L/live-wallpaper <command>`; `help` lists them.

The picture does not move and iOS does not refresh it. It changes when an automation runs the script. Say this early if the user says "live" or "animated".

## Workflow

1. `$L/check_env.sh`. Fix what it names (usually `npm ci` in the skill folder).
2. Ask for: the city, celsius or fahrenheit, 12 or 24 hour clock, language, the iPhone model, and a few lines of text they would like to see. Offer the two scenes: `lake` (mountains, cabin) and `coast` (lighthouse, sea). Show `examples/hero.jpg` if they are unsure.
3. `$L/live-wallpaper new <folder> --scene lake`, then edit `<folder>/theme.json`. Fields: `references/theme.md`.
   - City centre coordinates are enough. Do not put a home address in the theme.
   - Set `place.timezone`.
   - Keep notes short: under 90 characters looks best, 220 is the limit. Do not attribute a quote to a real person unless the user gave you the source.
4. `$L/live-wallpaper lint <folder>/theme.json`. It runs the finished script for the phases, weathers and phone sizes, and checks that the words are clear of the clock and buttons, are not cut, and have a contrast of at least 4.5 to 1. Fix every ERROR.
5. `$L/live-wallpaper sheet <folder>/theme.json` and **Read both pictures** in `<folder>/out/`. Then render the user's own phone at full size and Read it:
   `$L/live-wallpaper render <folder>/theme.json --at 2026-06-21T21:30 --weather clear --phone 402x874 --frame`
   Do not say it looks right without having looked.
6. Show the user a picture. Change colours, notes or scene until they like it. This is much easier here than on the phone.
7. `$L/live-wallpaper build <folder>/theme.json` writes `live-wallpaper.js`.
8. `$L/live-wallpaper times <folder>/theme.json` prints which automations to make for that place.
9. Walk the user through `references/iphone-setup.md`, one step at a time. Give them the exact list from step 8.

## The pitfalls that waste the most time

Tell the user these before they start, not after it fails:

- **The lock screen must already be a photo wallpaper.** Colour, emoji, weather and astronomy wallpapers cannot take a picture. Make one with any photo first.
- In the Set Wallpaper action, turn **off "Show Preview"**. With it on, the automation waits for a tap.
- Turn **off "Crop to Subject"**. With it on, iOS zooms into the picture and the words move under the clock.
- Every automation must be allowed to run **without asking**.
- **One automation for each time of day.** There is no "every hour" trigger, and iOS never refreshes the picture by itself.
- If "Run Script" stops with a memory error, set `"quality": "light"` in the theme and build again.

## Options

| Want | Do |
|---|---|
| Text from Shortcuts (a reminder, next event) | Pass text as the Parameter of the Run Script action. It replaces the note for that run |
| Widgets at the bottom of the lock screen | `"layout": { "widgets": "bottom" }` |
| Own pictures in the scene | `art` in the theme: PNG or JPEG beside the theme file |
| Special days | `dates`: a note, falling petals, leaves, snow, fireflies or fireworks |
| No weather and no network at all | `"weather": false` |
| A short film of one day | `film <theme.json> --weather "clear, rain@8, clear@12"` (needs ffmpeg) |
| Shareable phone mock-up | `render ... --frame` |

## Android

Scriptable and Shortcuts do not exist there. `references/android.md` has a route with Termux that uses the same drawing code. Its parts are documented, but nobody has tested the whole on a phone. Say so before the user spends time on it.

## Honest reporting

- The simulator runs the very same script, but it is not iOS. Fonts are stand-ins (Gelasio for Georgia, Inter for the system font), and the zones for clock and buttons are careful estimates, because Apple does not publish them.
- `references/verified.md` lists what was checked against official documentation and what was never tested on a real phone. Do not claim more than it does.
- After the first real run, ask the user for a screenshot and compare it with the render.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| The wallpaper does not change | Run the shortcut by hand. If that works, the automation is asking first or has "Show Preview" on |
| The picture is zoomed in or shifted | "Crop to Subject" is on, or the first photo was zoomed when it was set. Set that wallpaper again without zooming |
| Words under the widgets | Widgets are at the bottom: set `layout.widgets`. Or raise the words with `layout.lift` (points) |
| No weather in the caption | The phone was offline or the service did not answer in time. Weather up to 3 hours old is still shown, then it is left out |
| Set Wallpaper gives an error every second time | Users report this for some iOS 18 versions. Run the action again or update iOS. It is not something the script can fix |
| Old picture after a theme change | Build again and replace the script in Scriptable |
| Wrong hour | `place.timezone` is missing or wrong |
