# The theme file

One JSON file. Only `name` and `place` are required. `lint` lists every mistake at once and names misspelled fields.

```json
{
  "name": "Mountain lake",
  "scene": "lake",
  "place": { "name": "Bergen", "lat": 60.39, "lon": 5.32, "timezone": "Europe/Oslo" },
  "units": "celsius",
  "clock": "24h",
  "language": "en",
  "notes": [
    "Small steps still climb the mountain.",
    { "text": "Rain on the lake is a kind of applause.", "weather": ["rain"] },
    { "text": "Enough for today.", "phases": ["night"] }
  ],
  "dates": [ { "from": "12-31", "to": "01-01", "note": "A clean page.", "effect": "fireworks" } ]
}
```

| Field | Values | Default |
|---|---|---|
| `name` | up to 60 characters. It also seeds the scenery, so a new name moves the trees and clouds | required |
| `scene` | `lake`, `coast` | `lake` |
| `place` | `lat`, `lon`, `timezone` (such as `Europe/Oslo`), `name` (not used in the picture) | `lat` and `lon` required |
| `units` | `celsius`, `fahrenheit` | `celsius` |
| `clock` | `24h`, `12h` | `24h` |
| `language` | `en es fr de pt it nl id ms ja zh`, for the weather and sun words | `en` |
| `strings` | your own words: `clear cloudy overcast fog rain snow storm sunrise sunset polarDay polarNight` | |
| `weather` | `false` turns the network off | `true` |
| `sunTimes` | `false` hides the next sunrise or sunset | `true` |
| `notes` | up to 400. Text, or `{ text, phases, weather }` | none |
| `dates` | up to 100. `from`, `to` as `MM-DD`, with a `note`, an `effect` or both | none |
| `palettes` | colours per phase, see below | built in |
| `art` | up to 8 pictures, see below | none |
| `layout` | `widgets`: `top` or `bottom`. `lift`: raise the words by 0 to 200 points | `top`, 0 |
| `font` | `serif-italic`, `serif` (Georgia), `system` | `serif-italic` |
| `seed` | a whole number, to move the scenery without changing the name | from `name` |
| `output` | `base64`, or `file` for one picture in iCloud Drive | `base64` |
| `quality` | `light` 1.3, `normal` 2.2, `full` up to 3.8 million pixels | `normal` |

## Phases

The height of the sun decides, not the clock. That is why the same theme works in June and in December.

| Phase | Sun |
|---|---|
| `night` | more than 9 degrees below the horizon |
| `dawn`, `dusk` | from 9 degrees below up to sunrise, and after sunset |
| `sunrise`, `golden` | from the horizon to 7 degrees above, rising or sinking |
| `morning` | above 7 degrees, until 2 hours before the sun is highest |
| `day` | from then on, while the sun is above 7 degrees |

Colours blend between phases all the time, so a run at any minute looks right. In polar summer there is no `night`, in polar winter no `day`, and the caption says that the sun stays up or down.

## Notes

- A note with `phases` or `weather` wins over plain notes when it fits. Among equals, one is picked by date, so it stays the same all day.
- A `dates` note wins over all notes. The first entry that matches is used. A range may cross New Year.
- Notes take four lines at most. The text shrinks first and is cut with an ellipsis only as a last resort. `lint` reports a note that would be cut.

## Palettes

```json
"palettes": { "dusk": { "sky": ["#12193f", "#5a4080", "#ee8070"], "glow": "#ff8f68" } }
```

`sky` is top, middle and horizon. `glow` is the light around the sun, `haze` the far hills, `land` the ground, `cloud` the lit side of clouds, `light` the lamps and windows. Leave out what you do not want to change. The ground under the words is darkened by the script until the contrast is at least 7 to 1, whatever `land` is. Keep the top of the sky dark enough for the white iOS clock.

## Art

```json
"art": [ { "file": "art/heron.png", "x": 0.3, "y": 0.68, "width": 0.18, "z": "front", "phases": ["dawn"] } ]
```

- PNG or JPEG in the theme's folder. Paths and links that lead outside are refused.
- `x` is the middle and `y` the bottom edge of the picture, `width` its width, all as a share of the screen.
- `z`: `back` is behind the land, `front` is before it. With front art the words get a dark plate, so they stay readable on anything.
- Limits: 400 KB a file, 1200 KB together, 2000 pixels on the longest side. The pictures are stored inside the script.
- Use only pictures you may use. Transparent PNGs work best.
