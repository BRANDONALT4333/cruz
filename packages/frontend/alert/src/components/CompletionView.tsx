import type { CompletionContent } from "../../config/alertFlow";
import { AlertHeader } from "./AlertHeader";

/**
 * Completion alert view. Used both by the original window (via local React
 * state) and by copy windows (via the `alert-copy` IPC event on `#completion`).
 *
 * Submission is handled by the preload script's `document` submit listener.
 * With the shipped `buttons: []` config, no `<button>` is rendered at all.
 */
export function CompletionView({
  icon,
  title,
  message,
  buttons,
}: CompletionContent) {
  return (
    <>
      <AlertHeader icon={icon} title={title} />
      <form id="completion">
        <p id="completion-message">{message}</p>
        {buttons.map((label, index) => (
          <button
            key={index}
            type="submit"
            aria-describedby="completion-message"
            autoFocus={index === 0}
          >
            {label}
          </button>
        ))}
      </form>
    </>
  );
}
