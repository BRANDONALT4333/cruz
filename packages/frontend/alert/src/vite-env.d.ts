/// <reference types="vite/client" />

import type { CompletionContent } from "../config/alertFlow";

export interface AlertPreviewBridge {
  onCopy(render: (content: CompletionContent) => void): void;
  repeat(content: CompletionContent): void;
}

declare global {
  interface Window {
    alertPreview: AlertPreviewBridge;
  }
}
