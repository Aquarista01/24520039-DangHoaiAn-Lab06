import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
const container = document.getElementById("root");
if (!container) throw Error("Missing root");
const Root = import.meta.env.VITE_SENTRY_DSN
  ? lazy(() => import("./observability"))
  : App;
createRoot(container).render(
  <StrictMode>
    <Suspense fallback={<p role="status">Loading…</p>}>
      <Root />
    </Suspense>
  </StrictMode>,
);
