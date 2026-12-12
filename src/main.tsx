import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "@/app";
import { ErrorBoundary } from "@/components/error-boundary";
import { setGlassTempo } from "@/components/liquid-glass";
// oxlint-disable-next-line import/no-unassigned-import -- a stylesheet is imported for its effect
import "@/styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element to mount the app into");

// Every list that opens (select, menu, popover) plays its motion at the quick tempo: in place by
// 250 ms instead of about 530. The default stretch drags on a long list, such as Analytics'
// exercises.
setGlassTempo("quick");

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
