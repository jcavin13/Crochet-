# Watch it grow: notes (branch `time-lapse`)

Code: `app/src/features/film/`. `pace.ts` (how far it is made at each moment), `apart.ts` (where the parts lie), `stage.ts` (one picture for
any moment), `mp4.ts` (the file), `record.ts` (the film), `poster.ts` (ground, line, name), `Grow.tsx` (the view), `GrowButton.tsx` (the button).

## How it works

- The finished shape is solved once (`counter/along/shape.ts`, now also taking over what a 3D view or a designer has solved already). Playing
  solves nothing and builds nothing: a moment is the number of yarn segments drawn. The yarn lies in working order in one buffer per group.
- The same moment always gives the same picture. So a film is made picture by picture with the browser's own video encoder (WebCodecs), 30 a
  second, H.264 in an MP4 file written by 60 lines of our own (`mp4.ts`); where only VP9 can be made, VP9 in MP4. A slow phone takes longer, but
  the film runs evenly. Without WebCodecs the canvas is filmed while it plays (MediaRecorder). Without that: a picture.
- No sound. Nothing leaves the device.

## Matters of taste, decided

- 8 to 24 seconds of making (by the logarithm of the stitch count), then 3 seconds of the finished piece; animals also 2.6 s of putting together.
- Single stitches at first, then faster and faster, the last tenth slower. Equal stitches in a row and rounds like the one before pass quicker.
- A hook in brass and madder, true to scale (14 cm long); the working yarn; a ball that gets smaller and takes the colour in use. Where two
  colours change many times a second the ball changes at most about twice a second, because it would flicker.
- Unravel: no hook, the freed yarn keeps the waves of its stitches, the ball gets larger, a quarter faster.
- Balls and forms are shown without balloon and form: nobody crochets over them.
- A film of growing begins with the finished piece for 0.8 s: that is the picture a messenger or an album shows of it.
- The far side of open lace balls and bells is drawn paler, or front and back would be one tangle.
- Reduced motion: nothing starts by itself, the finished piece is shown.
- Films: square 1080 x 1080 or upright 1080 x 1920, at most about 11 MB. Line and name can be switched off.

## Limits

- The piece grows in its finished shape, and the page says so. How it would hang or curl while it is being made is not shown.
- Motifs of a blanket grow in their places; only the parts of animals lie apart and come together.
- Speed on a real phone is not measured: only a computer without a graphics card was at hand. The page's own work per picture was there about
  1 ms in the middle, 21 ms at worst.

## Within a phone's means

A growing piece never draws more than the 0.9 million triangles meant for phones (1.5 million elsewhere), however large it is
(`stage.test.ts`: 8,000, 25,000 and 40,000 stitches). Far away a strand is a flat band that faces the viewer, 2 triangles a segment
where the standing 3D view has 8; from some 26,000 stitches on, strands also get fewer bends. Films use the same drawing. Close-up detail
that is out of use is given back above 16 MB; everything together stayed under 60 MB. The standing 3D view itself still draws 2.6 million at
25,000 stitches: its coarsest drawing is the tube. The band could be switched on there too; that is not done here.

## Leaving it

`node scripts/grow-check.mjs` (after a build) leaves the view in nine ways and looks for anything left behind. Opened by a link
(`?grow=1`), closing takes the `grow` out of the address; this used to happen also when the person had already gone to another address, and threw
them back. Now only while the browser still stands at that link (`film/link.ts`). The graphics context is given back at once on closing.
