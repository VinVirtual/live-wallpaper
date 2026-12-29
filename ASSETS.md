# Assets

| File | What | Source | Licence |
|---|---|---|---|
| all scenery, in `src/phone/` | mountains, sea, lighthouse, cabin, trees, sky, weather | drawn in code for this repository, no pictures used | MIT |
| `examples/` | renders of the two example themes, made with `examples/make-demo.mjs` | this repository | MIT |
| notes in `templates/` and `examples/` | short lines of text | written for this repository, not quotes | MIT |
| `assets/fonts/gelasio-*.ttf` | Gelasio, used only by the simulator in place of Georgia | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/gelasio), Copyright 2022 The Gelasio Project Authors | SIL OFL 1.1, `gelasio-OFL.txt` |
| `assets/fonts/inter-Inter.ttf` | Inter, used only by the simulator in place of the iPhone system font | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/inter), Copyright 2020 The Inter Project Authors | SIL OFL 1.1, `inter-OFL.txt` |
| numbers in `tests/sun.test.mjs` | sunrise, sunset, twilight and moon phases | [US Naval Observatory](https://aa.usno.navy.mil/data/api) | US government work, public domain |

The phones in the pictures are plain drawn shapes. There are no logos and no pictures of real products.

At run time the script asks [Open-Meteo](https://open-meteo.com) for weather. Its data is licensed under CC BY 4.0 and the free service is for non-commercial use.
