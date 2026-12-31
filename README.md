# Cruz (source reconstruction)

Reconstruction of the Windows Electron app shipped as
`Cruz-win-x64.zip` (`Cruz.exe` + `resources/app.asar`, Electron 45.7.0).

Licensed under the **MIT License** (see [`LICENSE`](LICENSE)). Third-party
components (Electron, Chromium, React) remain under their respective licenses;
see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Source

The original file was found from a YouTube video uploaded on one Cruz's 
channel titled, "I Made My OWN VIRUS..." (https://www.youtube.com/watch?v=Htj7uD1_xn8).

Alex, also known as VagueRuler shown the Mega link that goes to the file (Timestamp ~1:34)

With the original source found, EclipseGMD and Ryan worked together to reveal
the source code of the project, successfully, pulling its Electron comp's out.

Instructions to run and build locally is located at `Requirements` and below...

## Main contributors

- Alex (VagueRuler)/Cruz.exe contributors = Original programmer of Cruz.exe
- EclipseGMD/MonroeKernelWorks = Decompiler
- Ryan = Helper in decompilation

## What this app actually is (and isn't)

It is a **local prank / scareware demo**, not malware:

1. Opens a 420×360 window titled `💰 FREE ROBUX` with message
   `Enter your username to get FREE ROBUX!`, a `Username` text field, and a `Submit` button.
2. On submit, runs a fake ~15-second loading bar with randomized step/plateau pacing and labels like
   `Hacking {Username}'s account` and `Downloading all your Robux`.
3. Replaces the screen with `💀 YOU HAVE BEEN HACKED!` —
   `Your account is compromised, {Username}. All your Robux are mine now.` — and asks
   the main process to open **99 additional windows** at 100 ms intervals (100 windows total,
   including the original), cascading diagonally and shown without stealing focus (`showInactive()`).

**It does not** access the network, contact servers, touch Roblox files or tokens,
run shell commands, write files, read passwords/cookies, or install persistence.
The typed username stays in memory on the page and only fills local text placeholders.

### Closing it if you run it

- **Easy way:** close the windows with the title-bar **X** or **Alt+F4**. Once all windows are closed, the app quits (`window-all-closed` -> `app.quit()`).
- **Note:** with the shipped config (`buttons: []`), the completion screen renders **no button**, so its built-in `alert-dismissed` close path is never triggered by clicking. Closing via window chrome works fine.
- **Force-kill fallback:**
  - Windows (PowerShell/CMD): `taskkill /F /IM Cruz.exe` (from source via `electron .`: end `electron.exe` in Task Manager, or run `taskkill /F /IM electron.exe` only if no other Electron apps are running).
  - Linux/macOS: `pkill -f electron` (or close all windows; app exits when the last one closes).

## Source tree

```text
.
├── LICENSE                          # MIT license for this source release
├── THIRD_PARTY_NOTICES.md           # Electron / Chromium / React / tooling licenses
├── CONTRIBUTORS.md                  # Main contributor credits
├── package.json                     # Monorepo root manifest (keeps original fields) + scripts
├── pnpm-workspace.yaml              # pnpm 11 workspace + build allowlist (electron, esbuild)
├── tsconfig.base.json               # Shared TypeScript config
├── assets-src/                      # Base64 parts for checkmark.png (decoded + SHA-256 checked on build)
├── scripts/
│   ├── prepare-assets.mjs           # Restores src/alert-icons/checkmark.png from assets-src
│   ├── package.mjs                  # Builds Cruz-<win|linux>-<arch>/ and a flat .zip matching original layout
│   └── compare-main-behavior.mjs    # Runs original vs rebuilt main.js in mocked Electron, diffs traces
├── reference/                       # Verbatim text files extracted from original app.asar + hash manifest
│   ├── original-package.json        # Exact root package.json from asar (291 bytes)
│   ├── main.js                      # Original main-process bundle
│   ├── preload.cjs                  # Original preload bundle
│   ├── index.html                   # Original built HTML (exact CSS/CSP)
│   └── manifest.json                # SHA-256 hashes, sizes, fuse states, PE version metadata
└── packages/frontend/alert/         # Reconstructed alert package
    ├── package.json                 # (@cruz/alert)
    ├── tsconfig.json
    ├── vite.config.ts               # Renderer build (Vite 7 + React, base './')
    ├── index.html                   # Source HTML with original inline CSS + CSP
    ├── config/alertFlow.ts          # Shared typed flow config + main/renderer projections
    ├── electron/
    │   ├── main.ts                  # Main process (windows, IPC, repeat spawning, quit logic)
    │   ├── mainConfig.ts            # Main-process config slice
    │   ├── preload.ts               # contextBridge (`window.alertPreview`) + submit handler
    │   └── scheduleCopies.ts        # Validated timer loop spawning repeat copies
    ├── scripts/
    │   ├── build-electron.mjs       # esbuild build for dist/main.js (ESM) and dist/preload.cjs (CJS)
    │   └── dev.mjs                  # Watch main/preload/renderer and relaunch Electron
    ├── tests/flow.test.ts           # Unit tests + component render/escaping tests
    └── src/                         # Renderer (React 19 + TypeScript)
        ├── main.tsx                 # Entry: normal flow vs #completion copy windows
        ├── App.tsx                  # Prompt -> loading -> completion state machine
        ├── config.ts                # Renderer config slice
        ├── alertIcons.ts            # Eager icon glob (`src/alert-icons/*`) lookup
        ├── vite-env.d.ts            # Types for window.alertPreview + Vite client types
        ├── components/
        │   ├── AlertHeader.tsx      # <title> (React 19 hoists to <head>) + <h1> icon/title
        │   ├── LoadingView.tsx      # requestAnimationFrame progress bar + status labels
        │   └── CompletionView.tsx   # Completion message + buttons (`#completion` form)
        └── lib/
            ├── template.ts          # `{Field}` interpolation, completion/loading builders, label picker
            └── progress.ts          # Jittered piecewise-linear progress curve
```

## Requirements

- **Node.js** `>= 22.22.2` (use a current Node 22 LTS; verified on `22.24.0`)
- **pnpm** `11.7.0` (or `>= 11.0.0`; install via `corepack enable` or `npm install -g pnpm@11.7.0`)

## Run from source

```sh
# 1. Install dependencies
pnpm install

# 2. Build main.js, preload.cjs, and the React renderer into packages/frontend/alert/dist/
pnpm build

# 3. Launch Electron using the root package.json `main` field (same entry path as original asar)
pnpm start
```

### ChromeOS / Crostini (penguin terminal)

Crostini usually lacks `pnpm` (and often has Debian's older Node.js, which pnpm 11 rejects).
Install a user-local Node 22 LTS in `~/.local/node22` (no `sudo` needed) plus pnpm, then run with
`start:linux` (`electron . --no-sandbox`, needed because Electron's SUID sandbox helper cannot
run with root `4755` permissions inside Crostini's user namespace):

```sh
cd ~/cruz
git pull

# 1. User-local Node 22 LTS (auto-detects x86_64 vs ARM Chromebooks)
ARCH=$(uname -m)
case "$ARCH" in
  x86_64)        NODE_ARCH="linux-x64" ;;
  aarch64|arm64) NODE_ARCH="linux-arm64" ;;
  *) echo "Unsupported arch: $ARCH"; exit 1 ;;
esac
mkdir -p ~/.local/node22
curl -fsSL "https://nodejs.org/dist/v22.24.0/node-v22.24.0-${NODE_ARCH}.tar.gz" | tar -xz -C ~/.local/node22 --strip-components=1
grep -q '.local/node22/bin' ~/.bashrc || echo 'export PATH="$HOME/.local/node22/bin:$PATH"' >> ~/.bashrc
export PATH="$HOME/.local/node22/bin:$PATH"
node -v   # should print v22.24.0

# 2. Install pnpm 11.7.0 into the user-local Node prefix (no sudo)
npm install -g pnpm@11.7.0
pnpm --version

# 3. Install and build (Electron 45 downloads its own binary lazily on first run,
#    so node_modules/electron/install.js is what actually fetches dist/ + path.txt)
pnpm install
pnpm build
node node_modules/electron/install.js

# 4. Launch
pnpm start:linux
```

If `node node_modules/electron/install.js` fails (or `pnpm start:linux` prints the generic
`Electron failed to install correctly` message, which hides the underlying error), run the
installer with stderr captured to a file so Node cannot drop buffered error output on exit:

```sh
node node_modules/electron/install.js > /tmp/el-install.log 2>&1; echo "exit=$?"; cat /tmp/el-install.log
```

If Electron fails to launch due to missing shared libraries (e.g. `libnss3.so` or `libgtk-3.so`),
install the desktop libraries with apt (Crostini allows `sudo`):

```sh
sudo apt-get update
sudo apt-get install -y libgtk-3-0 libnss3 libgbm1 libasound2 libxss1 libxtst6
# On Debian 13/trixie, use libasound2t64 instead of libasound2 if apt says libasound2 is not found.
```

If the window opens but is blank on Crostini's Wayland/X11 bridge, try:
`pnpm exec electron . --no-sandbox --disable-gpu`.

### Other useful commands

| Command | What it does |
| --- | --- |
| `pnpm start:linux` | Launch Electron with `--no-sandbox` (needed for Crostini / restricted Linux user namespaces) |
| `pnpm dev` | Watch main, preload, and renderer; relaunch Electron when a rebuild finishes |
| `pnpm typecheck` | Run `tsc --noEmit` across main, preload, renderer, config, and tests |
| `pnpm test` | Run Vitest unit tests (config, templates, progress curve, timers, icon lookup, SSR output & escaping) |
| `node scripts/compare-main-behavior.mjs` | After `pnpm build`, execute `reference/main.js` and rebuilt `dist/main.js` in a mocked Electron runtime and verify their event traces are identical |
| `pnpm package:win` | Build and package `release/Cruz-win-x64/` and flat `release/Cruz-win-x64.zip` |
| `pnpm package:linux` | Build and package `release/Cruz-linux-x64/` and `release/Cruz-linux-x64.zip` for Linux |

Custom target example: `node scripts/package.mjs --platform darwin --arch arm64`
(after `pnpm build`; macOS `.app` bundles are unsigned unless you configure signing in `scripts/package.mjs`).

### Running on Windows without rebuilding (optional)

Because the shipped `Cruz.exe` is stock Electron with `OnlyLoadAppFromAsar` disabled, you can also run
the source next to Electron's `node_modules` and run `electron .` from this repo root. Rebuilding with
`pnpm build` + `pnpm start` (above) is simpler and works identically on Windows, Linux, and macOS — the
code has no native dependencies.

## Notes on the reconstruction

- The binary `app.asar` only contained compiled output (`main.js`, `preload.cjs`, a minified Vite bundle,
  `index.html`, `checkmark.png`, and root `package.json`). Original TypeScript source files and the
  `"Ghost"` build-time monorepo tooling named in `package.json` were **not** shipped.
- `main.js` and `preload.cjs` identifiers were already unminified; they are restored nearly verbatim
  (with TypeScript types added). The renderer was minified; its React components and helpers are
  reconstructed cleanly and mapped 1:1 in [`docs/REVERSE_ENGINEERING.md`](docs/REVERSE_ENGINEERING.md).
- Runtime behavior is preserved, including original quirks (e.g. `buttons: []`, shared `lastDismissed`,
  99 extra windows for `numberOfTimes: 100`). Nothing was silently "fixed" in behavior; findings are
  documented so you can decide what to change.
- `pnpm-lock.yaml` is intentionally not committed; direct dependency versions are pinned exactly in
  `package.json` files. Run `pnpm install` to generate your own lockfile.
