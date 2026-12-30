/**
 * Eagerly bundles every file in `src/alert-icons/`.
 *
 * Keys are relative to this module (for example `"./alert-icons/checkmark.png"`).
 * Vite normalizes `import.meta.glob` keys with `path.relative`, so they must be
 * matched by the exact same prefix. This glob is also why `checkmark.png` ships
 * in `dist/assets/` even though the default flow uses `"💰"` and `"💀"` emojis.
 */
export const alertIcons = import.meta.glob("./alert-icons/*", {
  eager: true,
  import: "default",
}) as Record<string, string>;

export function resolveAlertIcon(icon: string): string | undefined {
  return alertIcons[`./alert-icons/${icon}`];
}
