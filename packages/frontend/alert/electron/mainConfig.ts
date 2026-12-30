import { getMainAlertConfig } from "../config/alertFlow";

// Default export mirrors the bundled `define_ALERT_FLOW_default` module in the
// original build, projected to only what the main process reads.
export default getMainAlertConfig();
