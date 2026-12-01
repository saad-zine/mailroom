# Mailroom hero loop

Remotion project for the 15 s loop under the landing hero buttons. It recreates the Review
screen from React components (`src/components/`) using the app's design tokens
(`src/styles/tokens.css`) — no screenshots.

Composition `Hero`: 1920×1200, 30 fps, 450 frames. The camera zooms and pans over the app while
a cursor edits the draft and approves the reply; the last frame is identical to the first so the
loop is seamless.

## Commands

```console
npm i
npm run dev                 # Remotion Studio
```

Render the three files the landing page loads:

```console
npx remotion render Hero out/master.mp4 --codec=h264 --crf=16 --pixel-format=yuv420p
npx remotion still Hero ../frontend/public/hero-poster.jpg --frame=360 --image-format=jpeg --jpeg-quality=84
```

Then encode the web files from `out/master.mp4` (VP8, not VP9 — VP9 fails to decode in some
Chromium builds):

```console
ffmpeg -i out/master.mp4 -c:v libx264 -preset slow -crf 26 -pix_fmt yuv420p \
  -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -movflags +faststart -an ../frontend/public/hero.mp4
ffmpeg -i out/master.mp4 -vf scale=1600:1000:flags=lanczos -c:v libvpx -b:v 900k \
  -pix_fmt yuv420p -row-mt 1 -an ../frontend/public/hero.webm
```

`ffmpeg.exe` ships with Remotion at
`node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe`.

## Layout

- `src/Video.tsx` — timeline, camera, pane states, reset crossfade.
- `src/timing.ts` — camera keyframes, easing, cursor curves, click helpers.
- `src/data.ts` — the three demo emails and the draft edit.
- `src/theme.ts` — 1.4× scale and layout constants for the 1920×1200 screen.
