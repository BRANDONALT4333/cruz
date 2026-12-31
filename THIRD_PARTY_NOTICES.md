# Third-party notices

The reconstructed application code is released under the MIT license in
[`LICENSE`](LICENSE), with contributors listed in [`CONTRIBUTORS.md`](CONTRIBUTORS.md).

Bundled and build-time third-party components remain under their own licenses:

## Runtime components

- **Electron 45.7.0** (includes Chromium 156.0.8078.129 and Node.js)
  - Electron is licensed under the MIT license (`Copyright (c) Electron contributors`, `Copyright (c) 2013-2020 GitHub LLC` — shipped in the binary distribution as `LICENSE.electron.txt`, MIT).
  - Chromium and bundled native libraries are distributed under the BSD license and other third-party open-source licenses, listed in full in the binary distribution's `LICENSES.chromium.html` and Electron's `LICENSE.electron.txt`. Redistributors packaging binaries should retain `LICENSE.electron.txt` and `LICENSES.chromium.html` (the packaging script in `scripts/package.mjs` does this).
- **React and React DOM 19.3.1**
  - License: MIT, `Copyright (c) Meta Platforms, Inc. and affiliates.`
  - Bundled into the renderer JavaScript bundle (`dist/assets/index-*.js`), which retains React's `@license` banners.

## Build-time and test-only devDependencies (not shipped in `app.asar`)

- `vite` (MIT)
- `@vitejs/plugin-react` (MIT)
- `esbuild` (MIT)
- `typescript` (Apache-2.0)
- `vitest` (MIT)
- `@electron/packager` (MIT)
- `@electron/asar` (MIT)
- `yazl` (MIT)
- `@types/node`, `@types/react`, `@types/react-dom` (MIT)

APACHE 2.0 LICENSE: https://opensource.org/license/apache-2.0

MIT LICENSE: https://opensource.org/license/mit

## Original archive license provenance

The shipped `app.asar` contained **no application-level `LICENSE` file** (only
`package.json`, compiled JS/HTML, and `checkmark.png`); the outer archive
contained Electron's `LICENSE.electron.txt` and Chromium's `LICENSES.chromium.html`.
The top-level MIT `LICENSE` here was added at the repository owner's direction
and attributes copyright to the listed contributors above. It does not replace
Electron/Chromium/React third-party license notices.
