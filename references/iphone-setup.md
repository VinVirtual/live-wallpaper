# Setting it up on the iPhone

About ten steps, once. Scriptable needs iOS 17 or later (its App Store page, December 2026).

Names of buttons change between iOS versions. The differences known on 29 December 2026 are noted. Steps marked * come from users' reports, not from Apple's guide.

## 1. A photo wallpaper to replace

1. Settings > Wallpaper > Add New Wallpaper > Photos.
2. Pick any photo. A picture from `live-wallpaper render` is ideal. Do not zoom or crop.
3. Tap Add. Add the widgets you want.

The Shortcuts action can only change a wallpaper that is already a photo*. A colour, emoji, weather or astronomy wallpaper will not work.

## 2. The script

1. Install Scriptable (free) from the App Store and open it once.
2. Put `live-wallpaper.js` in the **Scriptable** folder of iCloud Drive. Or tap + in Scriptable and paste the text of the file.
3. Tap the script. It shows the picture for this moment. Allow network access if iOS asks. Check that the words are where you want them.

## 3. The shortcut

In Shortcuts, make a new shortcut called "Live wallpaper" with three actions:

1. **Run Script** (Scriptable). Choose the script. Leave "Run In App" off, so it can run while the phone is locked.
2. **Base64 Encode**, switched to **Decode**. Its input is the result of Run Script.
3. **Set Wallpaper**. Choose the wallpaper from step 1, and the Lock Screen only. Open the action's details and turn **off**:
   - **Show Preview***. With it on, the shortcut waits for a tap and the automation never finishes.
   - **Crop to Subject***. With it on, iOS zooms and the words slide under the clock.

Run it once by hand and allow what it asks. The lock screen should change.

With `"output": "file"` in the theme, leave out action 2. This needs iCloud Drive to be on for Scriptable.

## 4. The automations

iOS never runs the shortcut by itself. Make **one automation for each time of day**. `live-wallpaper times <theme.json>` prints the list for your place, for example:

- Sunrise, 45 minutes before
- Sunrise
- Sunrise, 1 hour after
- Time of Day at 12:00
- Sunset, 1 hour before
- Sunset
- Sunset, 1 hour after

Sunrise and sunset are choices inside the Time of Day trigger, and they follow the seasons. Apple offers steps of 15, 30 and 45 minutes and 1, 2, 3 and 4 hours, before or after. iOS uses your present location for them, while the script uses the place in the theme. For weather that keeps up, add a few fixed times, such as 9:00, 15:00 and 18:00.

**iOS 26 and earlier:** Automation tab > + > Time of Day > Daily. Then choose to run the existing shortcut "Live wallpaper". Choose **Run Immediately***, or in the wording of Apple's guide, turn off **Ask Before Running**. Repeat for each time.

**iOS 27:** automations are part of a shortcut. Open the shortcut, tap Edit, then Automation, and choose the trigger. For running without a tap, Apple's guide says: Edit > details > Privacy > **Allow Running When Locked**. If one shortcut does not take several times, duplicate it for each time.

## 5. Check it the next day

Take a screenshot in the morning and one in the evening. If a time was missed, see the troubleshooting table in `SKILL.md`.

## Good to know

- If a run is missed, for example because the phone was off, the older picture stays until the next automation. A Focus with its own lock screen shows that lock screen instead.
- Shortcuts may show a small notification at each run, depending on the version and the setting.
- Notifications cover the lower part of the screen, so they can cover the words.
