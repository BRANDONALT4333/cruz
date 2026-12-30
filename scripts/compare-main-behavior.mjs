#!/usr/bin/env node
/**
 * Differential behavior harness for Cruz's Electron main process.
 *
 * Runs an ESM `main.js` build (original `reference/main.js` and/or a rebuilt
 * `packages/frontend/alert/dist/main.js`) inside a mocked Electron runtime with
 * a deterministic fake timer queue and records an ordered event trace.
 *
 * Usage:
 *   node scripts/compare-main-behavior.mjs                 # compares reference vs dist
 *   node scripts/compare-main-behavior.mjs a.js b.js ...   # compares arbitrary builds
 */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

function createElectronMock() {
  const trace = [];
  const openWindows = new Set();
  let nextWindowId = 0;

  const app = new EventEmitter();
  app.quitCalls = 0;
  app.quit = () => {
    app.quitCalls += 1;
    trace.push({ op: "app.quit" });
  };

  const dialog = {
    showErrorBox(title, message) {
      trace.push({ op: "dialog.showErrorBox", title, message });
    },
  };

  class MockWebContents {
    constructor(win) {
      this.ipc = new EventEmitter();
      this.win = win;
    }
    send(channel, payload) {
      this.win.sent.push({ channel, payload });
      trace.push({ op: "webContents.send", winId: this.win.id, channel, payload });
    }
  }

  class MockBrowserWindow extends EventEmitter {
    constructor(options) {
      super();
      this.id = ++nextWindowId;
      this.options = options;
      this.destroyed = false;
      this.menuRemoved = false;
      this.shown = 0;
      this.shownInactive = 0;
      this.position = [400, 300];
      this.setPositions = [];
      this.loads = [];
      this.sent = [];
      this.closedEvents = 0;
      this.webContents = new MockWebContents(this);
      openWindows.add(this);
      trace.push({ op: "new BrowserWindow", winId: this.id, options: { ...options, webPreferences: { preload: path.basename(options.webPreferences.preload) } } });
    }
    removeMenu() {
      this.menuRemoved = true;
      trace.push({ op: "removeMenu", winId: this.id });
    }
    async loadFile(filePath, options) {
      const entry = { basename: path.basename(filePath), options: options ?? null };
      this.loads.push(entry);
      trace.push({ op: "loadFile", winId: this.id, ...entry });
      return Promise.resolve();
    }
    getPosition() {
      return [...this.position];
    }
    setPosition(x, y) {
      this.position = [x, y];
      this.setPositions.push([x, y]);
      trace.push({ op: "setPosition", winId: this.id, x, y });
    }
    show() {
      this.shown += 1;
      trace.push({ op: "show", winId: this.id });
    }
    showInactive() {
      this.shownInactive += 1;
      trace.push({ op: "showInactive", winId: this.id });
    }
    close() {
      trace.push({ op: "close", winId: this.id });
      if (this.destroyed) return;
      this.destroyed = true;
      openWindows.delete(this);
      this.closedEvents += 1;
      this.emit("closed");
      if (openWindows.size === 0) queueMicrotask(() => app.emit("window-all-closed"));
    }
    destroy() {
      trace.push({ op: "destroy", winId: this.id });
      if (this.destroyed) return;
      this.destroyed = true;
      openWindows.delete(this);
    }
    isDestroyed() {
      return this.destroyed;
    }
  }

  // Deterministic fake timer queue (handles clearTimeout + setTimeout ordering).
  let clock = 0;
  let nextTimerId = 1;
  const timers = new Map();
  const fakeSetTimeout = (fn, delay = 0, ...args) => {
    const id = nextTimerId++;
    timers.set(id, { at: clock + Math.max(0, Number(delay)), seq: id, fn, args });
    return id;
  };
  const fakeClearTimeout = (id) => {
    timers.delete(id);
  };
  function runNextTimer() {
    const pending = [...timers.entries()].sort(
      (a, b) => a[1].at - b[1].at || a[1].seq - b[1].seq,
    );
    if (pending.length === 0) return false;
    const [id, timer] = pending[0];
    timers.delete(id);
    clock = timer.at;
    timer.fn(...timer.args);
    return true;
  }
  async function flushMicrotasks(rounds = 20) {
    for (let i = 0; i < rounds; i++) await Promise.resolve();
  }

  return {
    app,
    BrowserWindow: MockBrowserWindow,
    dialog,
    openWindows,
    trace,
    fakeSetTimeout,
    fakeClearTimeout,
    runNextTimer,
    flushMicrotasks,
  };
}

async function runScenarioOnBuild(mainFilePath, scenarioName) {
  const mock = createElectronMock();
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "cruz-trace-"));
  let moduleUrl;
  try {
    let source = readFileSync(mainFilePath, "utf8");
    // Rewrite the two static imports so no real Electron binary is loaded.
    source = source.replace(
      /import\s*\{\s*join\s*\}\s*from\s*"node:path";/,
      'import { join } from "node:path";',
    );
    source = source.replace(
      /import\s*\{[^}]*\}\s*from\s*"electron";/,
      'const { app, BrowserWindow, dialog } = globalThis.__cruzElectronMock;',
    );
    assert.ok(
      !source.includes('from "electron"'),
      "Expected single-line electron import to rewrite",
    );
    const tmpFile = path.join(tmpDir, "main.mjs");
    writeFileSync(tmpFile, source);
    moduleUrl = pathToFileURL(tmpFile).href;

    globalThis.__cruzElectronMock = { app: mock.app, BrowserWindow: mock.BrowserWindow, dialog: mock.dialog };
    const originalSetTimeout = globalThis.setTimeout;
    const originalClearTimeout = globalThis.clearTimeout;
    globalThis.setTimeout = mock.fakeSetTimeout;
    globalThis.clearTimeout = mock.fakeClearTimeout;
    try {
      await import(moduleUrl);
      assert.equal(mock.app.listenerCount("ready"), 1, "registers one ready listener");
      mock.app.emit("ready");
      await mock.flushMicrotasks();

      if (scenarioName === "repeat-100-and-quit") {
        const original = [...mock.openWindows][0];
        assert.ok(original, "original window created after ready");
        const content = {
          buttons: [],
          icon: "💀",
          message: "Your account is compromised, TestUser. All your Robux are mine now.",
          title: "YOU HAVE BEEN HACKED!",
        };
        original.webContents.ipc.emit("alert-repeat", { sender: "mock" }, content);
        // Let showCopy promises resolve and run all scheduled timers.
        for (let i = 0; i < 150; i++) {
          await mock.flushMicrotasks(5);
          if (!mock.runNextTimer()) break;
        }
        await mock.flushMicrotasks(20);

        // Explicit behavioral invariants for the shipped flow config.
        assert.equal(mock.openWindows.size, 100, "original + 99 copies = 100 windows");
        assert.equal(original.shown, 1, "original window shown normally once");
        assert.equal(original.shownInactive, 0, "original not shownInactive");
        const copies = [...mock.openWindows].filter((w) => w !== original);
        for (let i = 0; i < copies.length; i++) {
          const copy = copies[i];
          const index = i + 1; // creation order: scheduleCopies calls open(1)..open(99)
          assert.equal(copy.shown, 0, `copy ${index} not shown with focus`);
          assert.equal(copy.shownInactive, 1, `copy ${index} shownInactive once`);
          assert.equal(copy.menuRemoved, true, `copy ${index} menu removed`);
          assert.deepEqual(copy.loads.at(-1), {
            basename: "index.html",
            options: { hash: "completion" },
          });
          const lastPos = copy.setPositions.at(-1);
          const expectedOffset = 32 * (index % 6);
          assert.deepEqual(lastPos, [
            original.getPosition()[0] + expectedOffset,
            original.getPosition()[1] + expectedOffset,
          ]);
          assert.equal(copy.sent.length, 1, `copy ${index} got one alert-copy`);
          assert.equal(copy.sent[0].channel, "alert-copy");
          assert.deepEqual(copy.sent[0].payload, content);
        }

        mock.trace.push({
          op: "checkpoint",
          openWindowCount: mock.openWindows.size,
          originalPosition: original.getPosition(),
        });

        // Close windows in a mixed order without `alert-dismissed` to test
        // window-all-closed handling; also test alert-dismissed on a separate run.
        const all = [...mock.openWindows];
        for (const win of all) win.close();
        await mock.flushMicrotasks(10);
        // Run any closeDelaySeconds timer.
        while (mock.runNextTimer()) {
          await mock.flushMicrotasks(5);
        }
        await mock.flushMicrotasks(10);
        mock.trace.push({ op: "finalQuitCalls", count: mock.app.quitCalls });
      } else if (scenarioName === "dismiss-event-and-quit") {
        const original = [...mock.openWindows][0];
        original.webContents.ipc.emit("alert-dismissed", { sender: "mock" });
        await mock.flushMicrotasks(10);
        mock.trace.push({
          op: "afterDismiss",
          openWindowCount: mock.openWindows.size,
          originalDestroyed: original.isDestroyed(),
          quitCalls: mock.app.quitCalls,
        });
        while (mock.runNextTimer()) await mock.flushMicrotasks(5);
        await mock.flushMicrotasks(10);
        mock.trace.push({ op: "finalQuitCalls", count: mock.app.quitCalls });
      }

      return mock.trace;
    } finally {
      globalThis.setTimeout = originalSetTimeout;
      globalThis.clearTimeout = originalClearTimeout;
      delete globalThis.__cruzElectronMock;
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function collectTrace(mainFilePath) {
  const abs = path.resolve(mainFilePath);
  return {
    repeat: await runScenarioOnBuild(abs, "repeat-100-and-quit"),
    dismiss: await runScenarioOnBuild(abs, "dismiss-event-and-quit"),
  };
}

const args = process.argv.slice(2);
const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const targets =
  args.length > 0
    ? args
    : [
        path.join(repoRoot, "reference/main.js"),
        path.join(repoRoot, "packages/frontend/alert/dist/main.js"),
      ];

const results = [];
for (const target of targets) {
  results.push({ target, trace: await collectTrace(target) });
}

if (results.length === 1) {
  console.log(JSON.stringify(results[0].trace, null, 2));
  process.exit(0);
}

const baseline = results[0];
let allMatch = true;
for (let i = 1; i < results.length; i++) {
  try {
    assert.deepEqual(results[i].trace, baseline.trace);
    console.log(
      `MATCH: ${path.relative(repoRoot, results[i].target)} === ${path.relative(repoRoot, baseline.target)} (${baseline.trace.repeat.length + baseline.trace.dismiss.length} trace events)`,
    );
  } catch (error) {
    allMatch = false;
    console.error(`MISMATCH: ${results[i].target}`);
    console.error(error.message);
  }
}
process.exit(allMatch ? 0 : 1);
