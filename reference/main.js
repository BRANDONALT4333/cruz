import { join } from "node:path";
import { app, BrowserWindow, dialog } from "electron";
var define_ALERT_FLOW_default = { closeDelaySeconds: 0, completion: { repeat: { numberOfTimes: 100, secondsBetweenEachAlert: 0.1 } } };
const alertConfig = define_ALERT_FLOW_default;
function scheduleCopies(repeat, open) {
  const { numberOfTimes, secondsBetweenEachAlert } = repeat;
  const interval = secondsBetweenEachAlert * 1e3;
  if (!Number.isSafeInteger(numberOfTimes) || numberOfTimes < 1) {
    throw new RangeError("numberOfTimes must be a positive integer.");
  }
  if (!Number.isFinite(interval) || interval < 0 || interval > 2147483647) {
    throw new RangeError("secondsBetweenEachAlert must fit a nonnegative timer delay.");
  }
  let index = 1;
  function next() {
    open(index);
    index++;
    if (index < numberOfTimes) timer = setTimeout(next, interval);
  }
  let timer = index < numberOfTimes ? setTimeout(next, interval) : void 0;
  return () => clearTimeout(timer);
}
const page = join(import.meta.dirname, "index.html");
function createAlertWindow(onClosed) {
  const alertWindow = new BrowserWindow({
    height: 360,
    show: false,
    webPreferences: { preload: join(import.meta.dirname, "preload.cjs") },
    width: 420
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
async function showCopy(copy, content) {
  await copy.loadFile(page, { hash: "completion" });
  copy.webContents.send("alert-copy", content);
  copy.showInactive();
}
async function showAlert() {
  let lastDismissed = false;
  let pending = false;
  function onClosed(dismissed) {
    lastDismissed = dismissed;
  }
  app.on("window-all-closed", () => {
    if (!lastDismissed) {
      app.quit();
      return;
    }
    if (!pending) setTimeout(() => app.quit(), alertConfig.closeDelaySeconds * 1e3);
  });
  const original = createAlertWindow(onClosed);
  original.webContents.ipc.once("alert-repeat", (_event, content) => {
    const { repeat } = alertConfig.completion;
    const [x, y] = original.getPosition();
    const cancel = scheduleCopies(repeat, (index) => {
      const copy = createAlertWindow(onClosed);
      pending = index + 1 < repeat.numberOfTimes;
      if (!pending) app.off("before-quit", cancel);
      const offset = 32 * (index % 6);
      copy.setPosition(x + offset, y + offset);
      showCopy(copy, content).catch((error) => {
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
