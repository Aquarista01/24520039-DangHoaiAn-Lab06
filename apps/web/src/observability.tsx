import * as Sentry from "@sentry/react";
import { onLCP, onCLS, onINP, type Metric } from "web-vitals";
import { App } from "./App";

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  integrations: [Sentry.browserTracingIntegration()],
  tracesSampleRate: 0.1,
  beforeSend(event) {
    delete event.user;
    delete event.request;
    delete event.breadcrumbs;
    return event;
  },
  tracePropagationTargets: [/^\/api\//],
  beforeBreadcrumb(crumb) {
    if (["xhr", "fetch", "ui.input", "ui.click"].includes(crumb.category || ""))
      return null;
    return crumb;
  },
  beforeSendTransaction(event) {
    for (const span of event.spans || []) {
      if (span.description) span.description = span.description.split("?")[0];
      if (span.data)
        for (const key of Object.keys(span.data))
          if (/url|query/i.test(key)) delete span.data[key];
    }
    return event;
  },
});
function report(metric: Metric) {
  Sentry.captureMessage("Web vital " + metric.name, {
    level: "info",
    extra: { value: metric.value, rating: metric.rating },
  });
}
onLCP(report);
onCLS(report);
onINP(report);
export default function Monitored() {
  return (
    <Sentry.ErrorBoundary
      fallback={
        <p role="alert">Unable to display the feed. Reload to try again.</p>
      }
    >
      <App />
    </Sentry.ErrorBoundary>
  );
}
