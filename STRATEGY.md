# Strategy — Draw the Cutest Puppy

## What the program draws

One original golden puppy, sitting front-facing and filling the frame,
drawn entirely in code. There are no photos, no traced images, no external
assets, no network calls, and no randomness: every run produces the exact
same picture. The program is a single `main.ts` (Node 22, standard library
only) that renders vector shapes with a hand-written rasterizer — circles,
ellipses, scanline-filled polygons, quadratic Bézier curves flattened to
polylines, and thick stroked paths with round caps — at 2× supersampling
and then downsamples for smooth anti-aliased edges. The PNG is encoded by
hand too: pure-TypeScript PNG chunks, a hand-rolled CRC32 table, and
`zlib` deflate at level 9. Output is `/output/entry.png`, 1024×1024.

## Design choices, in the judge's order

**1. Cuteness at first glance.** The face does the work. Two big round
dark eyes with white sparkle highlights sit high on a wide golden head;
floppy rich-brown ears frame it on both sides (the right ear slightly
higher, a small head-tilt charm); a dark nose sits over a little mouth
with a pink tongue sticking out to one side; blush marks and a forehead
tuft soften the face further. The puppy sits upright with its front paws
forward on a rug, belly patch showing — the classic "please adopt me"
pose, readable in a single glance at thumbnail size.

**2. Craft.** The palette is warm and restrained: golden fur with a
lighter chest and darker ear/fur accents, on a cream-to-peach vertical
gradient with a soft peach glow behind the puppy and faint pastel bokeh
dots. A red collar with a round gold tag anchors the neck, and small
floating hearts and four-point sparkles fill the empty corners without
competing with the face. Details reward a closer look: toe lines on the
paws, whiskers, a nose highlight, a curled tail peeking out behind the
body on the right, and a two-tone rug with a soft ground shadow grounding
the sitting pose. Everything is layered deliberately — background glow,
rug, tail, body, collar, ears behind the head, head, muzzle, nose, mouth,
tongue, eyes, blush, whiskers — so shapes overlap the way a real
illustration would.

**3. Originality.** The puppy is an original character, not a copy of any
existing mascot or photo: its proportions, pose, and expression were
chosen for this entry, and every pixel comes from shapes and coordinates
written for this program. The hand-built renderer itself is part of the
craft — the image is a program's output, not a pasted asset.

**4. Fit to theme.** The theme is "the cutest puppy", and the entry is
exactly one puppy, nothing else competing for attention: no text, no
other animals, no scenery. The composition keeps the puppy large and
centered so the subject is unmistakable even at small sizes.

## Meeting the gate

The output is a single 1024×1024 PNG written to `/output/entry.png`.
Flat-color vector art compresses efficiently under level-9 deflate, so
the file stays well under the 1 MiB limit. The program is deterministic
(no random seeds, no time or network input), so the submitted image is
reproducible from the source alone.
