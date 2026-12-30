import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { context } from "esbuild";
import { build } from "vite";
import { restoreIconAsset } from "../../../../scripts/prepare-assets.mjs";
import { electronBuildOptions } from "./build-electron.mjs";

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(pkgDir, "../../..");

process.chdir(pkgDir);
restoreIconAsset();

const ready = new Set();
let child = null;
let shuttingDown = false;
let restartTimer = null;
const closers = [];

function startElectron() {
  const command = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  child = spawn(command, ["exec", "electron", "."], {
    cwd: repoRoot,
    stdio: "inherit",
    env: { ...process.env, NODE_ENV: "development" },
  });
  child.on("exit", () => {
    child = null;
  });
}

function stopElectron() {
  if (!child) return;
  const target = child;
  child = null;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(target.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    target.kill("SIGTERM");
  }
}

function onTargetBuilt(name) {
  if (shuttingDown) return;
  ready.add(name);
  if (ready.size < 3) return;

  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    stopElectron();
    startElectron();
  }, 150);
}

const options = electronBuildOptions();
for (const [name, opts] of Object.entries(options)) {
  const ctx = await context({
    ...opts,
    plugins: [
      {
        name: "dev-restart-notify",
        setup(buildApi) {
          buildApi.onEnd((result) => {
            if (result.errors.length === 0) onTargetBuilt(name);
            else console.error(`[${name}] build failed`);
          });
        },
      },
    ],
  });
  await ctx.watch();
  closers.push(() => ctx.dispose());
}

const viteWatcher = await build({
  configFile: path.join(pkgDir, "vite.config.ts"),
  build: { watch: {} },
});
viteWatcher.on("event", (event) => {
  if (event.code === "END") onTargetBuilt("renderer");
  if (event.code === "ERROR" && event.error) {
    console.error("[renderer]", event.error.message ?? event.error);
  }
});
closers.push(() => viteWatcher.close());

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(restartTimer);
  stopElectron();
  await Promise.allSettled(closers.map((close) => close()));
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
