import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "@/app";
import { ErrorBoundary } from "@/components/error-boundary";
// oxlint-disable-next-line import/no-unassigned-import -- a stylesheet is imported for its effect
import "@/styles.css";
import { startGlass } from "@/ui";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element to mount the app into");

startGlass();

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
