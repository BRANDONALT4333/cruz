# Contributors

Main contributors, as credited for this source reconstruction and release:

- Alex (VagueRuler)
- Cruz.exe contributors
- EclipseGMD
- Ryan
- MonroeKernelWorks

## Reconstruction notes

This repository was reconstructed from the compiled Electron package
(`Cruz-win-x64.zip`, containing `resources/app.asar`). The original archive
shipped compiled JavaScript only (`main.js`, `preload.cjs`, a minified Vite
renderer bundle, `index.html`, one PNG asset, and the monorepo root
`package.json`). TypeScript types, file/module boundaries under `src/` and
`electron/`, build scripts, and tests were reconstructed from that output; see
[`docs/REVERSE_ENGINEERING.md`](docs/REVERSE_ENGINEERING.md) for exact symbol
mappings and provenance hashes.
