export interface RepeatConfig {
  numberOfTimes: number;
  secondsBetweenEachAlert: number;
}

export interface MainAlertConfig {
  closeDelaySeconds: number;
  completion: {
    repeat: RepeatConfig;
  };
}

export interface CompletionContent {
  buttons: string[];
  icon: string;
  message: string;
  title: string;
}

export interface LoadingLabel {
  percent: number;
  text: string;
}

export interface LoadingFlowConfig {
  durationSeconds: number;
  jitter: number;
  labels: LoadingLabel[];
  text: string;
}

export interface RendererAlertConfig {
  button: string;
  completion: CompletionContent;
  fields: string[];
  icon: string;
  loading: LoadingFlowConfig;
  message: string;
  title: string;
}

/**
 * Shared flow definition.
 *
 * In the shipped app, main received only `{ closeDelaySeconds, completion.repeat }`
 * (bundled as `define_ALERT_FLOW_default`) and the renderer received only the UI
 * slice (`button`, `completion.{buttons,icon,message,title}`, `fields`, `icon`,
 * `loading`, `message`, `title`). Keeping one typed source object here reproduces
 * that projection without the build-time Ghost tooling.
 */
export const alertFlowDefinition = {
  button: "Submit",
  closeDelaySeconds: 0,
  completion: {
    repeat: {
      numberOfTimes: 100,
      secondsBetweenEachAlert: 0.1,
    },
    buttons: [] as string[],
    icon: "💀",
    message:
      "Your account is compromised, {Username}. All your Robux are mine now.",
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
};

/** Main-process projection of the flow definition. */
export function getMainAlertConfig(): MainAlertConfig {
  const { closeDelaySeconds, completion } = alertFlowDefinition;
  return {
    closeDelaySeconds,
    completion: {
      repeat: {
        numberOfTimes: completion.repeat.numberOfTimes,
        secondsBetweenEachAlert: completion.repeat.secondsBetweenEachAlert,
      },
    },
  };
}

/** Renderer projection of the flow definition. */
export function getRendererAlertConfig(): RendererAlertConfig {
  const { button, fields, icon, loading, message, title, completion } =
    alertFlowDefinition;
  return {
    button,
    completion: {
      buttons: [...completion.buttons],
      icon: completion.icon,
      message: completion.message,
      title: completion.title,
    },
    fields: [...fields],
    icon,
    loading: {
      durationSeconds: loading.durationSeconds,
      jitter: loading.jitter,
      labels: loading.labels.map((label) => ({ ...label })),
      text: loading.text,
    },
    message,
    title,
  };
}
