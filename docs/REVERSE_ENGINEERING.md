# Reverse engineering & code analysis: Cruz (`Cruz-win-x64.zip`)

Analysis method: **100% static** extraction and reading. Neither `Cruz.exe` nor the Electron
JavaScript inside `app.asar` was executed during analysis. (Later, our *rebuilt* code was
compiled and tested with mocked Electron objects and unit tests to verify equivalence.)

---

## 1. Provenance and integrity hashes

- Source archive (Google Drive):
  - File ID: `1rP0iq7P3yTPkC5_hH6AIv39A-JkMrc3B`
  - Name: `Cruz-win-x64.zip`
  - Size: `153,554,656` bytes (~146.4 MiB)
  - SHA-256: `73cc7ad5b91bc3d85ad58fa4887f1c4ad2e329d20a0cf98258d6e1581750b508`
- Contents: standard Electron Windows x64 distribution files (74 entries total in flat zip root):
  - `Cruz.exe`, DLLs (`ffmpeg.dll`, `dxcompiler.dll`, `vk_swiftshader.dll`, etc.), `.pak` files,
    `icudtl.dat`, snapshots, `locales/*.pak`, `LICENSE.electron.txt`, `LICENSES.chromium.html`,
    and `resources/app.asar`.
  - There is **no** `resources/app.asar.unpacked/` directory and no extra payload files.

### `app.asar` file inventory (complete — nothing else is inside)

| Path inside `app.asar` | Bytes | SHA-256 |
| --- | ---: | --- |
| `package.json` | 291 | `9808482c403dbaf9c1226f1d0d0acaaca9e6a8dd975cd651f298d0c01e2f8e27` |
| `packages/frontend/alert/dist/main.js` | 2,897 | `34607be526d71b089116d25ae1bc32e5adc29d03ebd02dcf19510b6bb4499bfd` |
| `packages/frontend/alert/dist/preload.cjs` | 555 | `6d3339ceabb8fe7fd663643a2ec541c07b0f4a61bde2886c470255593ea9de76` |
| `packages/frontend/alert/dist/index.html` | 1,221 | `130979daa2d82a415fc9a05d76a4d5f18882c8a9e477e3e2099e22ddbb7359fc` |
| `packages/frontend/alert/dist/assets/checkmark-Dg0b2O-p.png` | 59,766 | `fd47555adba90dbd9f2c581453562bebb319736d08d71443ff12bd9b9c59d69e` |
| `packages/frontend/alert/dist/assets/index-B3tKjWog.js` | 227,360 | `4018c3753ca7396462ec000e13a50230f41aefa9a7d105e69c3dff59796f797e` |

- `app.asar` SHA-256: `bce188e46b986c098a43bc2b54d857dc8baaac2e84012fe46df2cb40e7db2c99`
- `Cruz.exe` SHA-256: `7245ee12ba97b91c3ec050cce17044e09512a9dae0e70c5b2f7f0751f8ce0ee2` (250,777,088 bytes)

Notice that `app.asar` has **no `node_modules/`**. That is because:

- `main.js` only imports `node:path` and `electron`.
- `preload.cjs` only requires `electron`.
- `index-B3tKjWog.js` is a self-contained Vite bundle containing React 19.3.1, ReactDOM 19.3.1,
  `react/jsx-runtime`, Vite's module-preload polyfill, and the application code.

The root `package.json` inside the asar is the **monorepo root** manifest, not a dedicated
`packages/frontend/alert/package.json`:

```json
{
  "name": "cruz",
  "version": "0.0.1",
  "private": true,
  "description": "Cruz — Ghost-powered pnpm monorepo",
  "engines": {
    "node": ">=22.22.2",
    "pnpm": ">=11.0.0"
  },
  "packageManager": "pnpm@11.7.0",
  "main": "packages/frontend/alert/dist/main.js",
  "type": "module"
}
```

---

## 2. Binary wrapper analysis (`Cruz.exe`)

`Cruz.exe` is **stock Electron 45.7.0** (`electron.exe` renamed to `Cruz.exe`), not a custom native program.

| Property | Observed value |
| --- | --- |
| Architecture | PE32+ x86-64 (`Machine: 0x8664`) |
| PE link timestamp | `2026-12-09 02:21:03 UTC` |
| FileDescription | `Electron` |
| CompanyName | `GitHub, Inc.` |
| ProductName | `Electron` |
| FileVersion / ProductVersion | `45.7.0` |
| OriginalFilename / InternalName | `electron.exe` |
| LegalCopyright | `Copyright (C) 2015 GitHub, Inc. All rights reserved.` |
| Debug PDB string | `electron.exe.pdb` |
| User-agent tokens in binary | `Electron/45.7.0`, `Chrome/156.0.8078.129` |
| Icon resources | Stock default Electron atom icon (16/32/48/256 px; 256 px PNG embedded, standard dark circle with atom rings) |
| Authenticode signature | None (`IMAGE_DIRECTORY_ENTRY_SECURITY` VirtualAddress = 0, Size = 0) |

Because `FileDescription`, `OriginalFilename`, and the icon were never changed via `rcedit`, the build
only renamed the file `electron.exe` -> `Cruz.exe` and placed `app.asar` into `resources/`.

### Electron fuses (wire sentinel at `0xc1de528`, version 1, 9 fuses)

| Fuse | Value | Meaning / implication |
| --- | --- | --- |
| `RunAsNode` | ON (`0x31`) | Default. If `ELECTRON_RUN_AS_NODE=1` is set in environment, binary runs as plain Node.js. |
| `EnableCookieEncryption` | OFF (`0x30`) | Default. Chromium cookie storage not encrypted via OS keychain. |
| `EnableNodeOptionsEnvironmentVariable` | ON (`0x31`) | Default. `NODE_OPTIONS` (e.g. `--inspect`, `--require`) is honored by Node in main process. |
| `EnableNodeCliInspectArguments` | ON (`0x31`) | Default. CLI flags like `--inspect` / `--remote-debugging-port` work. |
| `EnableEmbeddedAsarIntegrityValidation` | OFF (`0x30`) | Default. Electron **never checks** embedded `app.asar` hash on startup. |
| `OnlyLoadAppFromAsar` | OFF (`0x30`) | Default. If `resources/app/` directory exists, Electron loads it **in preference to** `resources/app.asar`. |
| `LoadBrowserProcessSpecificV8Snapshot` | OFF (`0x30`) | Default. |
| `GrantFileProtocolExtraPrivileges` | ON (`0x31`) | Default for `file://` pages (`loadFile` works normally). |
| `WasmTrapHandlers` | ON (`0x31`) | Default. |

**Embedded asar hash mismatch is benign here:** the binary contains an embedded JSON string
`[{"file":"resources\\app.asar","alg":"SHA256","value":"6f0d5c3c...3c38"}]` which does **not**
match this archive's `app.asar` SHA-256 (`bce188...`). Because
`EnableEmbeddedAsarIntegrityValidation` is **OFF**, Electron ignores that string completely. The
mismatch simply means the app.asar was swapped/rebuilt after the binary's placeholder hash was written.

### Security-hardening implications (defaults left un-hardened)

The app is not malicious, but its Electron packaging leaves defaults wide open to **local** tampering:

1. `OnlyLoadAppFromAsar` off -> anyone with write access to `resources/` can drop a `resources/app/`
   folder and have `Cruz.exe` execute different code without touching the signed/packaged archive.
2. `EnableNodeOptionsEnvironmentVariable` / `EnableNodeCliInspectArguments` on -> local environment
   variables or CLI flags can attach a debugger or preload script into the main process.
3. `EnableEmbeddedAsarIntegrityValidation` off -> `app.asar` can be edited freely.

If you later distribute this publicly and want hardening, use `@electron/fuses` at packaging time to
set `RunAsNode: false`, `EnableNodeOptionsEnvironmentVariable: false`,
`EnableNodeCliInspectArguments: false`, `OnlyLoadAppFromAsar: true`, and
`EnableEmbeddedAsarIntegrityValidation: true` (note: on Windows, asar integrity requires fuses and
proper packaging workflow to be enabled together). Those changes were **not** made here so behavior
matches the original build.

---

## 3. Verdict: local prank / scareware, not malware

### What it never does (verified by static inspection of all app code)

- **No network activity:** zero `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`,
  `net`, `http`/`https` imports, or remote URLs anywhere in app code. The only URLs in the entire
  227 KB renderer bundle are W3C XML namespaces (`http://www.w3.org/...`) and React's error docs link
  (`https://react.dev/errors/`), none of which are fetched at runtime. CSP `default-src 'none'`
  additionally blocks all network subresource/fetch connections from the renderer.
- **No shell or process execution:** no `child_process`, `exec`, `spawn`, `execFile`, `powershell`,
  `cmd.exe`, or `shell.openExternal`.
- **No filesystem access or modification:** no `node:fs` imports, no file writes, no downloads.
- **No persistence:** nothing touches `Startup` folders, registry Run keys, services, scheduled tasks,
  or login items (strings like `CurrentVersion\Run` in `Cruz.exe` are Electron's internal notification
  Activator / relauncher code, not called by app code).
- **No credential/cookie/wallet/Roblox theft:** no reading of browser cookies, passwords, Discord/Roblox
  tokens, `localStorage`, or `.rbx`/Roblox client files. The `"Robux"` / `"hacked"` wording is purely
  theatrical UI text.
- **No XSS or remote code injection surface:** user input (`Username`) is inserted only into React
  text children (`{b.message}`, `{b.title}`), which React HTML-escapes. `dangerouslySetInnerHTML` is
  never used. `eval` and `new Function` never appear in the bundle.
- **Renderer isolation defaults:** `nodeIntegration` defaults to `false`, `contextIsolation` defaults
  to `true`, and `sandbox` defaults to `true` in Electron 45 (none are overridden in `BrowserWindow`).
  Preload exposes only a narrow bridge (`window.alertPreview`) via `contextBridge`.

### What it actually does (step by step)

1. **Startup:** `app.once("ready", showAlert)` -> `createAlertWindow` builds a hidden
   `420x360` `BrowserWindow` with preload `dist/preload.cjs`, calls `removeMenu()`, loads
   `dist/index.html` (`loadFile(page)` with no hash), and calls `original.show()`.
   - Initial document has **no static `<title>`**; React 19 hoists `<title>` rendered by `AlertHeader`
     into `<head>`, setting the window title to `💰 FREE ROBUX`.
2. **Prompt:** renders `💰 FREE ROBUX` heading, `Enter your username to get FREE ROBUX!`, label
   `Username` + `<input name="Username" type="text">`, and `<button type="submit">Submit</button>`.
3. **Submit (`App.handleSubmit`):**
   - Reads `new FormData(event.currentTarget)` (preload's `document` submit listener runs *after*
     React's root handler and calls `event.preventDefault()`, preventing page navigation).
   - Builds `completion` content via template interpolation with `{Username}` replaced by the typed
     username (`FormData.get` returns `""` for an empty input, and `""` is a string, so an empty field
     replaces `{Username}` with an empty string -> `"compromised, . All"`).
   - Since `loading.durationSeconds` is `15` (> 0), enters `loading` state with `startedAt = performance.now()`.
4. **Loading (`LoadingView`):**
   - Uses `requestAnimationFrame` over `durationSeconds * 1000` = 15,000 ms.
   - Percent comes from `createProgressCurve(jitter = 10, Math.random)` (see section 6.5).
   - Status text shows the last label in `labels` with `percent <= currentPercent`.
5. **Completion transition (`finish`):**
   - `setStage(completion)` -> original window now renders `CompletionView` locally (heading
     `💀 YOU HAVE BEEN HACKED!`, `<title>` changes to `YOU HAVE BEEN HACKED!`, message with username).
   - `window.alertPreview.repeat(completion)` -> preload sends `"alert-repeat"` IPC with `content`.
6. **Copy spawning (main process `alert-repeat` handler, registered `.once` on `original.webContents.ipc`):**
   - Calls `scheduleCopies({ numberOfTimes: 100, secondsBetweenEachAlert: 0.1 }, open)`.
   - Every `0.1 * 1000 = 100` ms, opens copy indices `1` through `99` (**99 copies**; combined with the
     original window that is **100 windows total**).
   - Each copy:
     - Created via `createAlertWindow(onClosed)` (`show: false`, `removeMenu()`).
     - Positioned at `[origX + 32 * (index % 6), origY + 32 * (index % 6)]` -> diagonal cascade offsets
       `32, 64, 96, 128, 160, 0` px repeating for `index = 1..99` (index 1 is offset 32; multiples of 6
       get offset 0).
     - `loadFile(page, { hash: "completion" })` -> URL `index.html#completion`.
     - After load resolves, main sends `webContents.send("alert-copy", content)`.
     - Copy renderer started at `#completion` and subscribed `window.alertPreview.onCopy(...)` (which
       listens `.once("alert-copy")`), then renders `<CompletionView {...content} />`.
     - Main calls `copy.showInactive()` -> window appears **without taking keyboard focus**.
     - Note: `original.loadFile` is awaited before `original.show()`, whereas for copies `showCopy`
       awaits `loadFile` before sending `alert-copy` — preload's `onCopy` listener is registered
       synchronously when bundle runs during page load, so no race is expected in normal load timing.
7. **Closing / quitting:**
   - Clicking title-bar **X** or Alt+F4 closes that window. Because the completion form has **0 buttons**
     (`buttons: []`) and **no text inputs**, no normal user action fires a `submit` event on `#completion`,
     so `alert-dismissed` is not sent and `dismissed` remains `false`.
   - `onClosed(false)` sets shared `lastDismissed = false`.
   - When the **last** open window closes, Electron emits `window-all-closed` (app listens with `app.on`):
     - `lastDismissed` false -> immediate `app.quit()`.
     - (`before-quit` listener `cancel` clears any still-pending copy-spawn timer if quitting early.)
   - If the user closes all windows *before* finishing the 10-second copy-spawn window, `before-quit`
     fires `cancel` and clears the remaining copy timers, so quitting actually stops the spawn loop.

---

## 4. Security model & IPC audit

| IPC channel | Direction | Registration | Payload & handling |
| --- | --- | --- | --- |
| `alert-repeat` | Renderer -> Main (original window's `webContents.ipc`) | `.once` (only first fires) | `_event, content`. `content` is not schema-validated in main; forwarded to copies via `alert-copy`. Safe here because only local isolated renderer can send on its own `webContents.ipc` and React escapes strings on render. |
| `alert-copy` | Main -> Copy renderer | `.once` in preload `onCopy` | `content` rendered by `CompletionView` (text children only; `icon` string used as lookup key into `alertIcons` map, else text). |
| `alert-dismissed` | Renderer -> Main (each window's own `webContents.ipc`) | `.once` per window | Sets local `dismissed = true` and calls `alertWindow.close()`. |

Using `alertWindow.webContents.ipc` (per-WebContents IPC bus, available in modern Electron / Electron 45)
instead of global `ipcMain` is a **good design choice**: one window's IPC messages are scoped to that
window rather than broadcast to global handlers.

CSP in `index.html` (exact, unchanged in reconstruction):

```
default-src 'none'; script-src 'self'; img-src 'self'; style-src 'unsafe-inline'; form-action 'none'
```

- `default-src 'none'` blocks `connect-src` (fetch/XHR/WebSocket), `media-src`, `frame-src`, `object-src`, etc.
- `script-src 'self'` allows only the local module bundle (no inline scripts, no remote scripts).
- `img-src 'self'` allows local `file://` images (`checkmark-*.png`) but **not** `data:` URLs — which is
  why our reconstruction keeps `checkmark.png` as a real emitted file rather than an inline data URI.
- `form-action 'none'` + preload `event.preventDefault()` blocks form submission navigation.
- `style-src 'unsafe-inline'` is needed only for the inline `<style>` block in `index.html`.

**Minor hardening gaps (not exploited by shipped code):**

- Main never registers `webContents.setWindowOpenHandler` or `will-navigate` preventers. Currently
  there are no links (`<a>`) and CSP prevents external loads, so nothing can trigger navigation, but
  adding `setWindowOpenHandler(() => ({ action: "deny" }))` would be good hygiene for future edits.
- `content` from `alert-repeat` isn't runtime-validated (`Array.isArray(content.buttons)` etc.).
  Harmless from the bundled renderer, but a malformed IPC payload from DevTools console (if opened)
  could make `b.buttons.map` throw in a copy window.

---

## 5. Build pipeline & "Ghost" monorepo clues

Clues from the shipped artifacts:

1. **Monorepo layout:** root `package.json` points `"main"` to `packages/frontend/alert/dist/main.js`
   and describes itself as `"Cruz — Ghost-powered pnpm monorepo"` with `pnpm@11.7.0` and Node `>=22.22.2`.
2. **Ghost (build-time only):** `"Ghost"` is not a runtime dependency in `app.asar` (there are no
   `node_modules` and no Ghost runtime imports in the shipped JS). The main config was emitted as a
   default export and named by the bundler as `define_ALERT_FLOW_default`
   (`var define_ALERT_FLOW_default = {...}; const alertConfig = define_ALERT_FLOW_default;`), indicating
   a generated/virtual module named along the lines of `define.ALERT_FLOW` (or `define-ALERT_FLOW`).
   Ghost's exact source is not in the archive, so it cannot be "decompiled" from what shipped — our
   reconstruction replaces that codegen step with plain TypeScript modules and standard build tools.
3. **Config projection:** main received only `{ closeDelaySeconds, completion: { repeat } }`, while the
   renderer received `{ button, completion: { buttons, icon, message, title }, fields, icon, loading, message, title }`.
   Both share `completion` naming with disjoint fields, showing one higher-level flow definition was
   sliced into per-process config objects. `config/alertFlow.ts` models that explicitly.
4. **Main & preload bundling:** `main.js` (ESM) and `preload.cjs` (CJS) have unminified identifiers,
   2-space indentation, `1e3` number shorthand, and no bundler runtime wrappers -> consistent with an
   esbuild-style transpile/bundle (`minify: false` syntax conventions) after generation. Our
   reconstruction uses `esbuild` (`bundle: true`, `minify: false`, external `electron`) to emit single
   self-contained `dist/main.js` and `dist/preload.cjs` files (no sibling chunk files).
5. **Renderer bundling:** unmistakably **Vite + React 19.3.1** production build:
   - Vite modulepreload polyfill IIFE at top of bundle.
   - `@license React ... MIT` comment blocks from React `react.production.js`,
     `react-dom.production.js`, `react-dom-client.production.js`, `react-jsx-runtime.production.js`
     (version string `"19.3.1"` present four times).
   - Asset URL pattern `"" + new URL("checkmark-Dg0b2O-p.png", import.meta.url).href` and glob map
     `Object.assign({ "../src/alert-icons/checkmark.png": rh })` (`import.meta.glob(..., { eager: true, import: "default" })`).
   - Inline `<style>` in `index.html` left completely unminified and tab-indented (Vite 7 behavior;
     Vite 8's HTML/CSS pipeline minified it in our comparison test). With Vite `7.3.8` our rebuilt
     `index.html` is **1,221 bytes** and differs from original **only** in the JS filename hash.
   - Built script URL `./assets/index-*.js` -> Vite config used `base: "./"` (required for `file://`).
6. **Original icon & component folder hint:** the glob key `"../src/alert-icons/checkmark.png"` means
   `path.relative(dirname(importer), "<pkg>/src/alert-icons/checkmark.png")` equaled
   `"../src/alert-icons/checkmark.png"`. That implies the importing component module lived in a **direct
   child folder of `packages/frontend/alert/` other than `src/`** (e.g. `packages/frontend/alert/components/`)
   while icons lived in `packages/frontend/alert/src/alert-icons/`. For readability, this reconstruction
   groups all renderer files under `src/` and matches keys consistently (`./alert-icons/${icon}`).
7. **Asset metadata:** `checkmark.png` is a 960×960 RGBA green circle with white checkmark. PNG chunks:
   `IHDR`, `sRGB`, `eXIf` (orientation 1, pixel dimensions 960×960), `iTXt` (standard Adobe XMP `tiff:Orientation = 1` block only — no author, prompt, software path, or personal metadata), `IDAT`, `IEND`.

---

## 6. Decompilation map and notable code quirks

### 6.1 Minified identifier -> reconstructed symbol map (renderer)

| Original (`index-B3tKjWog.js`) | Meaning | Reconstructed location |
| --- | --- | --- |
| `O0` | React namespace (`useState`, `useEffect`) | `react` imports |
| `ol` | `react/jsx-runtime` (`jsx`, `jsxs`, `Fragment`) | JSX compiler output |
| `gh` | `react-dom/client` (`createRoot`) | `src/main.tsx` |
| `rh` | Vite URL for `checkmark-*.png` | handled by `import.meta.glob` |
| `Sh` | Eager icon map (`Object.assign({...})`) | `src/alertIcons.ts` -> `alertIcons` |
| `os(b)` | Header component (`<title>` + `<h1>` + icon/img) | `src/components/AlertHeader.tsx` -> `AlertHeader` |
| `vs(b)` | Completion view (`#completion` form) | `src/components/CompletionView.tsx` -> `CompletionView` |
| `Th` / `is` | Default-exported renderer flow config object | `config/alertFlow.ts` (`alertFlowDefinition` -> `getRendererAlertConfig`) + `src/config.ts` (`flowConfig`) |
| `ce(b, X)` | Replace `{key}` with string `FormData.get(key)` | `src/lib/template.ts` -> `interpolate` |
| `Eh(b, X)` | Build completion content from form values | `src/lib/template.ts` -> `buildCompletionContent` |
| `zh(b, X)` | Build loading content (interpolated text/labels) | `src/lib/template.ts` -> `buildLoadingContent` |
| `bh(b, X)` | Last label where `label.percent <= X` | `src/lib/template.ts` -> `selectLoadingLabel` |
| `_h(b, X)` | Progress curve factory (`jitter`, RNG) | `src/lib/progress.ts` -> `createProgressCurve` |
| `Oh(b)` | Loading component (`requestAnimationFrame` loop) | `src/components/LoadingView.tsx` -> `LoadingView` |
| `Ah()` | Root prompt/state-machine component | `src/App.tsx` -> `App` |
| `cs` / `b` | `#root` element / React root | `src/main.tsx` (`rootElement` / `root`) |

Main process (`main.js`) and preload (`preload.cjs`) shipped with original identifier names intact:
`scheduleCopies`, `alertConfig`, `page`, `createAlertWindow`, `showCopy`, `showAlert`, `lastDismissed`,
`pending`, `onClosed`, `dismissed`, `alertPreview` — preserved in `electron/main.ts` and `electron/preload.ts`.

### 6.2 Quirks / "things that look up" (kept faithful in reconstruction)

1. **`completion.buttons` is `[]` — completion screens have NO buttons.**
   The completion view maps `buttons` into `<button type="submit">`, and `preload.cjs` only sends
   `alert-dismissed` when `#completion` is submitted. With zero buttons and zero inputs in that form,
   the UI cannot submit it (even pressing Enter does nothing without a successful-control submit or
   implicit-submission input). The `alert-dismissed` handler, `dismissed` flag, and `closeDelaySeconds`
   branch are effectively dead paths under shipped config. Users close via title-bar X / Alt+F4.

2. **Shared mutable `lastDismissed` across every window.**
   `onClosed(dismissed)` overwrites one outer `lastDismissed` variable regardless of which of the 100
   windows closed. When `window-all-closed` finally fires (all windows gone), `lastDismissed` reflects
   only the **single last-closed window**. If one window somehow set `dismissed = true` and then all
   others were closed via X, closing the last X-closed window resets it to `false` (or vice versa).
   With `closeDelaySeconds: 0`, both branches quit anyway, masking the bug in practice.

3. **`numberOfTimes: 100` spawns 99 extra timers, not 100.**
   `scheduleCopies` initializes `index = 1`, schedules first call after one interval, and loops while
   `index < numberOfTimes`. So indices `1..99` run (99 copies). Combined with the original window that
   already switched to completion locally, you get 100 total windows. Also note first copy appears
   **after** one 100 ms delay, not immediately inside `scheduleCopies`.

4. **Cascade positions wrap every 6 and are not screen-bounded.**
   `offset = 32 * (index % 6)` cycles through `0, 32, 64, 96, 128, 160` for x and y. All windows land
   within a 160×160 px diagonal band around the original window's position (later copies stack on top
   of earlier ones with the same offset). If the original window is near the bottom-right screen edge,
   copies can extend partially off-screen (no `screen` workArea clamping).

5. **The "jitter" progress bar is a random staircase with plateaus, not noisy linear progress.**
   For `jitter = b > 0`, `_h` draws `2*b - 1` uniform random numbers, sorts them ascending, appends `1`,
   and pairs them `(R[2i], R[2i+1])`. Each interval ramps linearly from `(i/b)*100` to `((i+1)/b)*100`,
   and the gaps between intervals sit **completely flat** at the current percentage (long pauses at e.g.
   40% or 70%, then quick jumps of progress). We verified mathematically and with 10,000-point tests that
   the curve is continuous and monotonically non-decreasing (it never goes backward or jumps past 100).
   With `jitter: 10`, that's 10 random-width bursts of progress separated by 10 random pauses over 15 s.

6. **`checkmark.png` is bundled but never displayed by default.**
   `import.meta.glob` eagerly imports everything in `src/alert-icons/`, so `checkmark.png` is emitted
   into `dist/assets/` even though default `icon` values are `"💰"` (prompt) and `"💀"` (completion).
   `AlertHeader` checks `icons[key]` — if found, renders `<img alt="" src={...}>`, otherwise renders the
   `icon` string itself (`"💰"` / `"💀"`), followed by `" "` and `title`.

7. **`<title>` tag rendered inside `<main id="root">`.**
   Looks like a mistake, but React 19 officially hoists `<title>` elements rendered in components up to
   `<head>` as document metadata. Static `index.html` intentionally has no `<title>` tag. Consequence:
   completion view changes the window title from `💰 FREE ROBUX` to `YOU HAVE BEEN HACKED!` because it
   reuses `AlertHeader` with `completion.title`.

8. **Preload `document` submit listener calls `preventDefault()` on ALL forms.**
   It relies on DOM bubble order: React 19 attaches its delegated submit listener on the root container
   (`#root`, inside `document`), so React's `onSubmit` runs first and then the document-level listener
   cancels native form submission. Changing that listener to capture phase (`{ capture: true }`) or
   calling `stopPropagation`/`stopImmediatePropagation` would break the app's prompt form. Also,
   both `button`s in `CompletionView` (if any were configured) are `type="submit"`, so any of them would
   close the window regardless of label — button-specific behavior doesn't exist.

9. **`autoFocus` on first completion button only works if buttons exist.**
   `autoFocus: index === 0` is set on buttons, moot when `buttons: []`.

10. **No `did-fail-load` handling; `showCopy` catch destroys failed copy windows.**
    If `copy.loadFile` rejects, main shows a modal error box (`"Cannot open completion alert"`) and
    destroys the copy. Initial `original.loadFile(page)` rejection is unhandled in `showAlert` (floating
    promise passed to `app.once("ready", showAlert)`).

11. **Array index used as React `key` on buttons and field names as `key` on labels.**
    `key={index}` for buttons is fine for a static list. `key={field}` for `fields` assumes no duplicate
    field labels in config (duplicates would trigger React duplicate-key warnings and state collisions).

12. **`window-all-closed` quits immediately on macOS too.**
    Standard Electron macOS apps often stay running without windows; this app always calls `app.quit()`
    on `window-all-closed` (by design for a prank). Also note closing a window while others remain open
    does not decrement `numberOfTimes` — spawning continues until all copies are created or quit occurs.

---

## 7. Verification performed on this reconstruction

Using Node `v22.24.0` and pnpm `11.7.0` (the exact `packageManager` in `package.json`):

1. `pnpm install` — clean install with `allowBuilds` permitting only `electron` and `esbuild` scripts.
2. `pnpm typecheck` — `tsc --noEmit` passes with `strict: true`.
3. `pnpm test` — 14 Vitest tests pass (exact config snapshot, projection immutability, template
   substitution & unknown placeholders, label thresholds, jitter=0 clamping, monotonicity/bounds of
   jittered curves over 10,000 steps for multiple jitter values, fake-timer copy scheduling & cancellation
   & validation, icon lookup for PNG vs emoji vs `__proto__`, SSR markup checks and HTML escaping of
   `<img src=x onerror=alert(1)>` username payload).
4. `pnpm build`:
   - `dist/index.html` = **1,221 bytes**, byte-identical to original except the hashed JS filename.
   - `dist/assets/checkmark-Dg0b2O-p.png` = **byte-identical** to original and gets the **same Vite content
     hash filename** (`Dg0b2O`).
   - `dist/main.js` and `dist/preload.cjs` are single-file bundles with no external runtime dependencies
     beyond `electron` and `node:path`.
5. **Differential main-process execution (`scripts/compare-main-behavior.mjs`):**
   Original `reference/main.js` and rebuilt `dist/main.js` were each imported and driven in a mocked
   Electron environment (mock `app`, `BrowserWindow`, `webContents.ipc`, `dialog`, deterministic timer
   queue) through two scenarios:
   - `repeat-100-and-quit` (ready -> initial window -> `alert-repeat` -> all 100 windows -> close all ->
     `window-all-closed` -> quit), asserting 100 open windows, 1 normal `show()` on original, 1
     `showInactive()` on each of 99 copies, exact `32*(index%6)` cascade coordinates, `#completion` hash,
     single `alert-copy` payload per copy, and clean quit.
   - `dismiss-event-and-quit` (`alert-dismissed` -> window close -> quit logic).
   Result: **identical traces — `MATCH` across 709 trace events**, and all explicit invariants pass.
6. **Packaging (`node scripts/package.mjs --platform win32 --arch x64`):**
   - Cross-built on Linux without Wine.
   - Produces `release/Cruz-win-x64/` and flat `release/Cruz-win-x64.zip` with **74 entries — exact same
     entry set as original `Cruz-win-x64.zip`** (`LICENSE.electron.txt` preserved, no extra `version` file).
   - `package.json` inside rebuilt `app.asar` is **byte-identical** to original (verbatim 291-byte file,
     re-packed after `@electron/packager` because packager otherwise strips `private` and `packageManager`).

---

## 8. License & attribution note

The original `app.asar` contained **no application LICENSE file** and `"license"` was not set in
`package.json` (`"private": true` was set, which only blocks npm publishing). Only Electron's
`LICENSE.electron.txt` and Chromium's `LICENSES.chromium.html` were included for the runtime wrapper,
and React's MIT `@license` banners appeared inside the JS bundle.

Per the repository owner's instruction, this reconstructed source tree is released under the **MIT
License** with copyright attributed to:

- Alex (VagueRuler)
- Cruz.exe contributors
- EclipseGMD
- Ryan
- MonroeKernelWorks

Bundled third-party code (React, Electron, Chromium) remains under its own MIT/BSD/third-party licenses;
see `THIRD_PARTY_NOTICES.md`. `"private": true` is retained in `package.json` solely to prevent
accidental `npm publish` — GitHub repository visibility is controlled by the repository's private setting.
