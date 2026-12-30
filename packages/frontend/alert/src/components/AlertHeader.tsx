import { resolveAlertIcon } from "../alertIcons";

export interface AlertHeaderProps {
  icon: string;
  title: string;
}

/**
 * Renders a window/document `<title>` (hoisted to `<head>` by React 19) and the
 * visible `<h1>` heading. If `icon` matches a bundled file in `src/alert-icons/`,
 * it renders an `<img>`; otherwise it renders `icon` as text (an emoji by default).
 */
export function AlertHeader({ icon, title }: AlertHeaderProps) {
  const iconSrc = resolveAlertIcon(icon);
  return (
    <>
      <title>{title}</title>
      <h1>
        {iconSrc ? <img alt="" src={iconSrc} /> : icon} {title}
      </h1>
    </>
  );
}
