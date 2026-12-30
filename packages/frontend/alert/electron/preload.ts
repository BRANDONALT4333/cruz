import type { CompletionContent } from "../config/alertFlow";

// Preload runs as CommonJS (`dist/preload.cjs`); `typeof import("electron")`
// keeps the require call fully typed without ESM/CJS interop wrappers.
const electron = require("electron") as typeof import("electron");

const alertPreview = {
  onCopy(render: (content: CompletionContent) => void) {
    electron.ipcRenderer.once("alert-copy", (_event, content: CompletionContent) =>
      render(content),
    );
  },
  repeat(content: CompletionContent) {
    electron.ipcRenderer.send("alert-repeat", content);
  },
};

electron.contextBridge.exposeInMainWorld("alertPreview", alertPreview);

// Runs in the document bubble phase: React's form handler (attached at #root)
// runs first, then this listener prevents native navigation/form submission.
// Note: `alert-dismissed` is only sent if a submit event fires on #completion
// (the shipped config renders `buttons: []`, so no submit button is rendered).
document.addEventListener("submit", (event) => {
  event.preventDefault();
  if (event.target instanceof HTMLFormElement && event.target.id === "completion") {
    electron.ipcRenderer.send("alert-dismissed");
  }
});
