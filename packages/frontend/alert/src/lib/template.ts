import type {
  CompletionContent,
  LoadingFlowConfig,
  LoadingLabel,
} from "../../config/alertFlow";

export interface TemplateValues {
  get(name: string): unknown;
}

/**
 * Replaces `{Field}` placeholders with string values from `values`.
 * Unknown placeholders are left untouched (e.g. `{Missing}` stays `{Missing}`).
 */
export function interpolate(
  template: string,
  values: TemplateValues,
): string {
  return template.replace(/\{([^{}]+)\}/g, (placeholder, key: string) => {
    const value = values.get(key);
    return typeof value === "string" ? value : placeholder;
  });
}

export function buildCompletionContent(
  completion: CompletionContent,
  values: TemplateValues,
): CompletionContent {
  return {
    buttons: completion.buttons.map((label) => interpolate(label, values)),
    icon: interpolate(completion.icon, values),
    message: interpolate(completion.message, values),
    title: interpolate(completion.title, values),
  };
}

export function buildLoadingContent(
  loading: LoadingFlowConfig,
  values: TemplateValues,
): LoadingFlowConfig {
  return {
    ...loading,
    labels: loading.labels.map((label) => ({
      ...label,
      text: interpolate(label.text, values),
    })),
    text: interpolate(loading.text, values),
  };
}

/**
 * Returns the text of the last label whose `percent` threshold has been
 * reached (or `undefined` if none has).
 */
export function selectLoadingLabel(
  labels: LoadingLabel[],
  percent: number,
): string | undefined {
  return labels.filter((label) => label.percent <= percent).at(-1)?.text;
}
