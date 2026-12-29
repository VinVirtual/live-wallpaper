# Android

**Not supported in the way iPhone is.** There is no Scriptable and no Shortcuts on Android, and this skill has no Android app. Two honest options:

## 1. Pictures by hand

`render` makes a picture for any size:

```bash
live-wallpaper render theme.json --pixels 1080x2400 --scale 2.625 --at now --weather live --out now.png
```

`--scale` is the density of the screen (dpi divided by 160). Set the picture in the usual way. The zones for clock and buttons were planned for iPhones. On Android the clock differs by maker, so check that the words are clear.

## 2. Termux, untested

[Termux](https://termux.dev) runs Node.js on the phone, so the same code can draw there. The parts are documented, but **the whole chain was never run on a phone** for this skill:

- `termux-wallpaper -l -f file` sets the lock screen from a file (Android 7 or newer, from the script in the termux-api-package repository). It needs the Termux:API app as well as the `termux-api` package, both from the same source.
- `termux-job-scheduler --period-ms` repeats a script. Since Android 7 the shortest period is 15 minutes, and the system decides the exact moment.
- `@napi-rs/canvas` publishes a build for Android on arm64.

```bash
pkg install nodejs git termux-api
git clone https://github.com/VinVirtual/live-wallpaper && cd live-wallpaper && npm ci
cat > ~/wallpaper.sh <<'EOF'
#!/data/data/com.termux/files/usr/bin/sh
cd ~/live-wallpaper || exit 1
./live-wallpaper render theme.json --pixels 1080x2400 --scale 2.625 --at now --weather live --out ~/now.png &&
  termux-wallpaper -l -f ~/now.png
EOF
chmod +x ~/wallpaper.sh && ~/wallpaper.sh
termux-job-scheduler --script ~/wallpaper.sh --period-ms 3600000
```

Some makers ignore or limit lock screen wallpapers set by apps, and battery savers stop background jobs. Try the script by hand before you schedule it.
