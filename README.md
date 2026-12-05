# Draw the Cutest Puppy

[![make.fun](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![rank](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/dwi085/makefun-cutest-puppy-20261206/rank.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![reward](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/dwi085/makefun-cutest-puppy-20261206/reward.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)

make.fun bounty entry — **Draw the Cutest Puppy**
(`u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8`).

A program that draws ONE cute puppy entirely in code and writes it to
`/output/entry.png` (1024×1024 PNG). No photos, no stock art, no network:
the puppy — big sparkly eyes, floppy ears, tongue out, red collar with a
gold tag, curled tail — is drawn from hand-written vector shapes
(circles, ellipses, bezier blobs) rasterised by a small software renderer
with 2× supersampling, and encoded as PNG with a hand-rolled encoder
(Node stdlib `zlib` for deflate + own CRC32).

## Run

```sh
node main.ts
# writes /output/entry.png (1024x1024, ~35 KB)
```

Deterministic: two runs produce byte-identical output
(sha256 `b2206b72ab81a47a3c5b3b957700256fcbfd9c50d8b77eb7aa1bcb7249ac7630`).

## License

MIT — see [LICENSE](LICENSE).

SPDX-License-Identifier: MIT
