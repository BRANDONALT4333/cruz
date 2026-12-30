import type { RepeatConfig } from "../config/alertFlow";

/**
 * Schedules `repeat.numberOfTimes - 1` additional copies via `open(index)`.
 *
 * Indices run from 1 to `numberOfTimes - 1` because the original window is
 * already showing the completion state (so `numberOfTimes: 100` yields 99
 * copies plus the original window = 100 windows total).
 *
 * Returns a cancel function that clears the pending timer.
 */
export function scheduleCopies(
  repeat: RepeatConfig,
  open: (index: number) => void,
): () => void {
  const { numberOfTimes, secondsBetweenEachAlert } = repeat;
  const interval = secondsBetweenEachAlert * 1000;

  if (!Number.isSafeInteger(numberOfTimes) || numberOfTimes < 1) {
    throw new RangeError("numberOfTimes must be a positive integer.");
  }
  if (!Number.isFinite(interval) || interval < 0 || interval > 2147483647) {
    throw new RangeError(
      "secondsBetweenEachAlert must fit a nonnegative timer delay.",
    );
  }

  let index = 1;
  function next() {
    open(index);
    index++;
    if (index < numberOfTimes) timer = setTimeout(next, interval);
  }

  let timer: ReturnType<typeof setTimeout> | undefined =
    index < numberOfTimes ? setTimeout(next, interval) : undefined;

  return () => clearTimeout(timer);
}
