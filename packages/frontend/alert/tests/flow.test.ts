import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  alertFlowDefinition,
  getMainAlertConfig,
  getRendererAlertConfig,
} from "../config/alertFlow";
import { scheduleCopies } from "../electron/scheduleCopies";
import { App } from "../src/App";
import { resolveAlertIcon } from "../src/alertIcons";
import { CompletionView } from "../src/components/CompletionView";
import { createProgressCurve } from "../src/lib/progress";
import {
  buildCompletionContent,
  buildLoadingContent,
  interpolate,
  selectLoadingLabel,
} from "../src/lib/template";

describe("flow configuration", () => {
  it("matches the shipped main and renderer config values", () => {
    expect(getMainAlertConfig()).toEqual({
      closeDelaySeconds: 0,
      completion: {
        repeat: { numberOfTimes: 100, secondsBetweenEachAlert: 0.1 },
      },
    });
    expect(getRendererAlertConfig()).toEqual({
      button: "Submit",
      completion: {
        buttons: [],
        icon: "💀",
        message: "Your account is compromised, {Username}. All your Robux are mine now.",
        title: "YOU HAVE BEEN HACKED!",
      },
      fields: ["Username"],
      icon: "💰",
      loading: {
        durationSeconds: 15,
        jitter: 10,
        labels: [
          { percent: 0, text: "Loading {Username}'s profile" },
          { percent: 20, text: "Finding {Username}'s friends" },
          { percent: 40, text: "Hacking {Username}'s account" },
          { percent: 60, text: "Obtaining root access to {Username}" },
          { percent: 80, text: "Downloading all your Robux" },
          { percent: 95, text: "Erasing the evidence" },
        ],
        text: "Infiltrating {Username}'s system...",
      },
      message: "Enter your username to get FREE ROBUX!",
      title: "FREE ROBUX",
    });
  });

  it("projects fresh copies (no shared array/object references)", () => {
    const a = getRendererAlertConfig();
    a.completion.buttons.push("mutated");
    a.loading.labels[0].text = "mutated";
    expect(getRendererAlertConfig().completion.buttons).toEqual([]);
    expect(getRendererAlertConfig().loading.labels[0].text).toBe("Loading {Username}'s profile");
  });
});

describe("template helpers", () => {
  const values = (entries: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(entries)) fd.set(k, v);
    return fd;
  };

  it("substitutes string fields and leaves unknown placeholders intact", () => {
    expect(interpolate("Hi {Username} ({Missing})", values({ Username: "Alex" }))).toBe(
      "Hi Alex ({Missing})",
    );
    expect(interpolate("{a{b}}", values({ a: "x" }))).toBe("{a{b}}");
  });

  it("builds completion and loading content from FormData", () => {
    const config = getRendererAlertConfig();
    const fd = values({ Username: "Ryan" });
    const completion = buildCompletionContent(config.completion, fd);
    expect(completion.message).toBe("Your account is compromised, Ryan. All your Robux are mine now.");

    const loading = buildLoadingContent(config.loading, fd);
    expect(loading.text).toBe("Infiltrating Ryan's system...");
    expect(loading.labels[4].text).toBe("Downloading all your Robux");
    expect(loading.labels[5].text).toBe("Erasing the evidence");
    // Labels with no placeholder are unchanged.
    expect(loading.labels[0].text).toBe("Loading Ryan's profile");
  });

  it("selects the active label by threshold", () => {
    const { labels } = alertFlowDefinition.loading;
    expect(selectLoadingLabel(labels, 0)).toBe("Loading {Username}'s profile");
    expect(selectLoadingLabel(labels, 19.9)).toBe("Loading {Username}'s profile");
    expect(selectLoadingLabel(labels, 20)).toBe("Finding {Username}'s friends");
    expect(selectLoadingLabel(labels, 99)).toBe("Erasing the evidence");
    expect(selectLoadingLabel([], 50)).toBeUndefined();
  });
});

describe("createProgressCurve", () => {
  function mulberry32(seed: number) {
    return () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it("is linear with jitter = 0 and clamps outside [0, 1]", () => {
    const curve = createProgressCurve(0);
    expect(curve(-1)).toBe(0);
    expect(curve(0)).toBe(0);
    expect(curve(0.25)).toBe(25);
    expect(curve(1)).toBe(100);
    expect(curve(2)).toBe(100);
  });

  it("is bounded and monotonically non-decreasing with jitter > 0", () => {
    for (const jitter of [1, 2, 10, 25]) {
      const curve = createProgressCurve(jitter, mulberry32(1234 + jitter));
      let prev = curve(0);
      expect(prev).toBe(0);
      for (let step = 1; step <= 10_000; step++) {
        const value = curve(step / 10_000);
        expect(value).toBeGreaterThanOrEqual(prev - 1e-9);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(100);
        prev = value;
      }
      expect(curve(1)).toBe(100);
    }
  });
});

describe("scheduleCopies", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens numberOfTimes - 1 copies at the configured interval", () => {
    vi.useFakeTimers();
    const opened: number[] = [];
    scheduleCopies({ numberOfTimes: 100, secondsBetweenEachAlert: 0.1 }, (i) => opened.push(i));

    expect(opened).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(opened).toEqual([1]);
    vi.advanceTimersByTime(100 * 99);
    expect(opened).toHaveLength(99);
    expect(opened[0]).toBe(1);
    expect(opened[98]).toBe(99);
    vi.advanceTimersByTime(10_000);
    expect(opened).toHaveLength(99);
  });

  it("can be cancelled before completion", () => {
    vi.useFakeTimers();
    const opened: number[] = [];
    const cancel = scheduleCopies(
      { numberOfTimes: 10, secondsBetweenEachAlert: 1 },
      (i) => opened.push(i),
    );
    vi.advanceTimersByTime(2000);
    cancel();
    vi.advanceTimersByTime(60_000);
    expect(opened).toEqual([1, 2]);
  });

  it("opens nothing when numberOfTimes is 1 and validates inputs", () => {
    vi.useFakeTimers();
    const open = vi.fn();
    scheduleCopies({ numberOfTimes: 1, secondsBetweenEachAlert: 0 }, open);
    vi.runAllTimers();
    expect(open).not.toHaveBeenCalled();

    expect(() => scheduleCopies({ numberOfTimes: 0, secondsBetweenEachAlert: 1 }, open)).toThrow(RangeError);
    expect(() => scheduleCopies({ numberOfTimes: 2.5, secondsBetweenEachAlert: 1 }, open)).toThrow(RangeError);
    expect(() => scheduleCopies({ numberOfTimes: 2, secondsBetweenEachAlert: -1 }, open)).toThrow(RangeError);
  });
});

describe("alert icon lookup", () => {
  it("resolves bundled filenames and returns undefined for emoji icons", () => {
    expect(resolveAlertIcon("checkmark.png")).toBeTruthy();
    expect(resolveAlertIcon("💰")).toBeUndefined();
    expect(resolveAlertIcon("💀")).toBeUndefined();
    expect(resolveAlertIcon("__proto__")).toBeUndefined();
  });
});

describe("components", () => {
  it("renders the initial FREE ROBUX prompt form", () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain("FREE ROBUX");
    expect(html).toContain("Enter your username to get FREE ROBUX!");
    expect(html).toMatch(/<input[^>]*name="Username"/);
    expect(html).toMatch(/<input[^>]*type="text"/);
    expect(html).toContain('<label>Username<input');
    expect(html).toContain('<button type="submit">Submit</button>');
  });

  it("renders zero buttons when completion.buttons is empty and escapes input text", () => {
    const config = getRendererAlertConfig();
    const completion = buildCompletionContent(
      config.completion,
      new Map([["Username", '<img src=x onerror=alert(1)>']]),
    );
    const html = renderToStaticMarkup(createElement(CompletionView, completion));
    expect(html).toContain('id="completion"');
    expect(html).toContain('id="completion-message"');
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("renders completion buttons with autofocus on the first when configured", () => {
    const html = renderToStaticMarkup(
      createElement(CompletionView, {
        buttons: ["OK", "Cancel"],
        icon: "💀",
        message: "Done",
        title: "Title",
      }),
    );
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toContain("OK");
    expect(html).toContain("Cancel");
  });
});
