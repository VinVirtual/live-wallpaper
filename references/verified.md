# What was checked, and what was not

Checked on 29 December 2026. **Nothing here was run on a real phone.** The simulator is strict about Scriptable's documented members, but it is not Scriptable.

## Confirmed in official documentation

| Claim | Source |
|---|---|
| Every Scriptable class and method the script uses, their arguments and their behaviour (`DrawContext`, `Path`, `Font`, `Request.timeoutInterval` counting idle time, `Device.screenResolution` in pixels, `FileManager`, `Timer`, `QuickLook`) | scriptable.app/docs |
| A script may hand text or the path of a file in iCloud to Shortcuts. Pictures are not on that list, which is why base64 text is the default | scriptable.app/docs, Script.setShortcutOutput |
| Text can be passed in as `args.shortcutParameter` | scriptable.app/docs, args |
| DrawContext has no gradient, blur, clipping or text measuring. The script draws gradients as thin strips and carries its own letter widths | scriptable.app/docs, DrawContext |
| Scriptable is free and needs iOS 17 or later | App Store page |
| Time of Day can use sunrise and sunset, with steps of 15 minutes to 4 hours before or after | Shortcuts User Guide, Event triggers (iOS 26) |
| Time of Day automations may run without asking. In the iOS 26 guide this is "Ask Before Running" off, in the iOS 27 guide "Allow Running When Locked" | Shortcuts User Guide, Automations |
| In iOS 27 an automation is added inside a shortcut | Shortcuts User Guide, Add automations |
| Screen pixels of iPhone 18 Pro, 18 Pro Max, 17, 17e, Air | apple.com specifications |
| Weather codes, no key, free for non-commercial use, under 10,000 calls a day, data under CC BY 4.0 | open-meteo.com |

## From users or the developer, not from official guides

| Claim | Basis |
|---|---|
| "Show Preview" and "Crop to Subject" in Set Wallpaper, and that only a photo wallpaper can be replaced | how-to articles and users' reports. Apple's guide does not describe these switches |
| A script run from Shortcuts gets little memory, and a large picture can end it | Scriptable's developer on the Automators forum, 2018. No official number exists. The `normal` picture needs about 8.4 MB for its canvas, `light` 5 MB, `full` 11.5 to 14.4 MB |
| Set Wallpaper sometimes fails on every second run on iOS 18 | threads in Apple's community |

## Not verified

- The whole chain on a phone: running time, memory, the switch of the picture while locked.
- The exact positions of clock, widgets, torch and camera. Apple does not publish them. `src/phone/safe.js` holds estimates with room to spare.
- The width of the system font. It is estimated from Inter with 6% added. Georgia's widths come from Gelasio, a font made to have the same widths.
- Older screen sizes in points come from general knowledge of those models, not from a page checked that day.
- The folding iPhone Duo. Its two screens (1398 x 2034 and 1878 x 2670 pixels on Apple's page) have not been worked out.
- Android with Termux.
- The words in languages other than English were not proofread by native speakers. Use `strings` to correct them.
