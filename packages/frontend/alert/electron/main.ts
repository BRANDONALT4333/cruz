import { join } from "node:path";
import { app, BrowserWindow, dialog } from "electron";
import type { CompletionContent } from "../config/alertFlow";
import alertConfig from "./mainConfig";
import { scheduleCopies } from "./scheduleCopies";

const page = join(import.meta.dirname, "index.html");

function createAlertWindow(onClosed: (dismissed: boolean) => void): BrowserWindow {
  // Electron 45 defaults (contextIsolation: true, nodeIntegration: false,
  // sandbox: true) are intentionally left in effect, matching the shipped app.
  const alertWindow = new BrowserWindow({
    height: 360,
    show: false,
    webPreferences: { preload: join(import.meta.dirname, "preload.cjs") },
    width: 420,
  });
  alertWindow.removeMenu();

  let dismissed = false;
  alertWindow.webContents.ipc.once("alert-dismissed", () => {
    dismissed = true;
    alertWindow.close();
  });
  alertWindow.once("closed", () => onClosed(dismissed));
  return alertWindow;
}

async function showCopy(
  copy: BrowserWindow,
  content: CompletionContent,
): Promise<void> {
  await copy.loadFile(page, { hash: "completion" });
  copy.webContents.send("alert-copy", content);
  copy.showInactive();
}

async function showAlert(): Promise<void> {
  let lastDismissed = false;
  let pending = false;

  function onClosed(dismissed: boolean): void {
    lastDismissed = dismissed;
  }

  app.on("window-all-closed", () => {
    if (!lastDismissed) {
      app.quit();
      return;
    }
    if (!pending) setTimeout(() => app.quit(), alertConfig.closeDelaySeconds * 1000);
  });

  const original = createAlertWindow(onClosed);
  original.webContents.ipc.once("alert-repeat", (_event, content: CompletionContent) => {
    const { repeat } = alertConfig.completion;
    const [x, y] = original.getPosition();

    const cancel = scheduleCopies(repeat, (index) => {
      const copy = createAlertWindow(onClosed);
      pending = index + 1 < repeat.numberOfTimes;
      if (!pending) app.off("before-quit", cancel);

      const offset = 32 * (index % 6);
      copy.setPosition(x + offset, y + offset);
      showCopy(copy, content).catch((error: Error) => {
        if (copy.isDestroyed()) return;
        dialog.showErrorBox("Cannot open completion alert", error.message);
        copy.destroy();
      });
    });

    pending = repeat.numberOfTimes > 1;
    if (pending) app.once("before-quit", cancel);
  });

  await original.loadFile(page);
  original.show();
}

app.once("ready", showAlert);
