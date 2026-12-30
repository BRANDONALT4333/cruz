import { createRoot } from "react-dom/client";
import { App } from "./App";
import { CompletionView } from "./components/CompletionView";

const rootElement = document.getElementById("root");
if (rootElement) {
  const root = createRoot(rootElement);

  if (window.location.hash === "#completion") {
    // Copy windows opened with index.html#completion wait for `alert-copy`.
    window.alertPreview.onCopy((content) => {
      root.render(<CompletionView {...content} />);
    });
  } else {
    root.render(<App />);
  }
}
