# Binary asset storage (`checkmark.png`)

`checkmark.png` (960×960 PNG, 59,766 bytes) is stored here as base64 text parts:

- `checkmark.png.b64.part1` … `checkmark.png.b64.part6`

Why text parts instead of a committed binary blob? This repository's files were
uploaded through a text-only GitHub API channel; storing exact base64 chunks
avoids any UTF-8 mangling of binary bytes and keeps each upload chunk small.

`scripts/prepare-assets.mjs`:

1. Reads all `checkmark.png.b64.part*` files in numeric order.
2. Concatenates and base64-decodes them.
3. Verifies the SHA-256 digest equals:
   `fd47555adba90dbd9f2c581453562bebb319736d08d71443ff12bd9b9c59d69e`
4. Writes the exact bytes to `packages/frontend/alert/src/alert-icons/checkmark.png`
   (skipped if the existing file already matches, so watch builds do not loop).

It runs automatically in root `pnpm build`, `pnpm dev`, `pnpm test`, and
`pnpm typecheck`, or manually via:

```sh
pnpm prepare:assets
```

The decoded `checkmark.png` is gitignored because it is reproducibly derived
from these tracked parts. With these exact bytes, Vite emits it as
`dist/assets/checkmark-Dg0b2O-p.png` — the exact asset filename and hash in the
original archive.
