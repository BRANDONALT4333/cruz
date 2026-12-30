import { useEffect, useState } from "react";
import type { LoadingFlowConfig } from "../../config/alertFlow";
import { createProgressCurve } from "../lib/progress";
import { selectLoadingLabel } from "../lib/template";

export interface LoadingViewProps {
  content: LoadingFlowConfig;
  startedAt: number;
  onComplete: () => void;
}

export function LoadingView({ content, startedAt, onComplete }: LoadingViewProps) {
  const { text, durationSeconds, jitter, labels } = content;
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const curve = createProgressCurve(jitter, Math.random);

    function tick(now: number) {
      const elapsedRatio = (now - startedAt) / (durationSeconds * 1000);
      if (elapsedRatio >= 1) {
        onComplete();
        return;
      }
      setPercent(curve(elapsedRatio));
      frameId = requestAnimationFrame(tick);
    }

    let frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [startedAt, onComplete, durationSeconds, jitter]);

  return (
    <section className="loading">
      <p id="loading-text">{text}</p>
      <progress aria-labelledby="loading-text" max={100} value={percent} />
      <div>
        <span role="status">{selectLoadingLabel(labels, percent)}</span>
        <span>{Math.floor(percent)}%</span>
      </div>
    </section>
  );
}
