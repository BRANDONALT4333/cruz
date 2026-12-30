"use strict";
const electron = require("electron");
const alertPreview = {
  onCopy(render) {
    electron.ipcRenderer.once("alert-copy", (_event, content) => render(content));
  },
  repeat(content) {
    electron.ipcRenderer.send("alert-repeat", content);
  }
};
electron.contextBridge.exposeInMainWorld("alertPreview", alertPreview);
document.addEventListener("submit", (event) => {
  event.preventDefault();
  if (event.target instanceof HTMLFormElement && event.target.id === "completion") {
    electron.ipcRenderer.send("alert-dismissed");
  }
});
