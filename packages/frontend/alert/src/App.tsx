import { useState, type FormEvent } from "react";
import type { CompletionContent, LoadingFlowConfig } from "../config/alertFlow";
import flowConfig from "./config";
import { AlertHeader } from "./components/AlertHeader";
import { CompletionView } from "./components/CompletionView";
import { LoadingView } from "./components/LoadingView";
import { buildCompletionContent, buildLoadingContent } from "./lib/template";

interface LoadingStage {
  content: LoadingFlowConfig;
  onComplete: () => void;
  startedAt: number;
}

/**
 * Initial prompt window state machine:
 *   null (prompt form) -> LoadingStage (loading bar) -> CompletionContent
 *
 * The transition to completion also sends `alert-repeat` over IPC, which tells
 * the main process to open the cascading copy windows.
 */
export function App() {
  const { title, icon, message, fields, button, loading } = flowConfig;
  const [stage, setStage] = useState<LoadingStage | CompletionContent | null>(
    null,
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const formData = new FormData(event.currentTarget);
    const completion = buildCompletionContent(flowConfig.completion, formData);

    function finish() {
      setStage(completion);
      window.alertPreview.repeat(completion);
    }

    if (loading.durationSeconds <= 0) {
      finish();
      return;
    }

    setStage({
      content: buildLoadingContent(loading, formData),
      onComplete: finish,
      startedAt: performance.now(),
    });
  }

  return stage && "title" in stage ? (
    <CompletionView {...stage} />
  ) : (
    <>
      <AlertHeader icon={icon} title={title} />
      {stage ? (
        <LoadingView {...stage} />
      ) : (
        <form autoComplete="off" onSubmit={handleSubmit}>
          <p>{message}</p>
          {fields.map((field) => (
            <label key={field}>
              {field}
              <input name={field} type="text" />
            </label>
          ))}
          <button type="submit">{button}</button>
        </form>
      )}
    </>
  );
}
