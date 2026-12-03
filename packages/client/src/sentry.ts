import * as Sentry from "@sentry/browser";

import { version } from "../../../package.json";

if (import.meta.env.PROD && import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    tunnel: import.meta.env.VITE_SENTRY_TUNNEL,
    release: version,
    // what staff search for (names, emails, addresses) never leaves in a
    // report: the query of every /staff/ request is dropped
    beforeBreadcrumb: (crumb) => {
      const url = crumb.data?.url;
      if (typeof url === "string" && url.includes("/staff/")) {
        crumb.data = { ...crumb.data, url: url.split("?")[0] };
      }
      return crumb;
    },
    // tracing:
    // integrations: [Sentry.browserTracingIntegration()],
    // tracesSampleRate: 0.1,
  });
}
