# Lace on a ball: a try-out (2026-12-24)

Lace balls are two doily-like halves joined in the last round (or one piece from pole to pole), stiffened over a balloon.
So the ball is a blocking form: the lace is blocked on a sphere instead of a board.

- `ball.ts`: an original design in no. 10 cotton, 2276 stitches, two halves of 11 rounds, the second joined to the first as it
  is worked (`sl st in next ch-7 sp of Rnd 11 of First half`). It compiles without a warning: the notation can say it today.
- `solve.ts`: every stitch stays on a sphere of a given size and the usual springs settle. 0.4 to 1.3 s a size.

| balloon | mean stretch | most stretched link |
|---|---|---|
| up to 7.2 cm | 0.0 % | 3 to 4 % (loose) |
| 7.6 cm | 0.1 % | 4 % |
| 8.0 cm | 1.5 % | 10 % |
| 8.2 cm (shown) | 2.2 % | 12 % |
| 8.4 cm | 3.1 % | 14 % |

So the solve also says which balloon to use. Stitch sizes are nominal and no real ball was compared.

Open: the second half is worked with the wrong sides together, so its joins run the other way round the first half; "next" goes
forwards, which draws one half inside out (it does not show in a symmetric design). The view is not in the app: the picture was
made in a try-out branch that handed these positions to the yarn view.

![The try-out on two balloons, and without one](lace-ball.jpg)

## One unbroken spiral

`spiral.cro`: a net of 14 loops a turn, 23 turns, 2604 stitches, no join and no slip stitch, from pole to pole; taut at about 10 cm. It
compiles without a warning when the stitch comes first and the chain after it (`*sc in next ch-4 sp, ch 5* x14`). In 3D a slit opens from
pole to pole, because the springs do not tie a turn's last chain to the first stitch of the next turn (picture: `spiral.jpg`). To be closed in the ball view.
