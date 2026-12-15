import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { WorkspaceErrorBoundary } from "./components/WorkspaceErrorBoundary";

// Register Offline-First Service Worker in production & request persistent storage immediately
if (import.meta.env.PROD && typeof window !== "undefined" && "serviceWorker" in navigator) {
  let lastUpdateCheck = 0;

  const requestPersist = async () => {
    try {
      if (!navigator.storage?.persist) return false;
      const already = navigator.storage.persisted ? await navigator.storage.persisted() : false;
      if (already) return true;
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  };

  void requestPersist().then((granted) => {
    if (!granted) {
      // Retry once on first user gesture (some browsers only grant persistence after interaction)
      const onFirstGesture = () => {
        void requestPersist();
      };
      window.addEventListener("pointerdown", onFirstGesture, { once: true, passive: true });
    }
  });

  navigator.serviceWorker
    .register("/sw.js", { scope: "/", updateViaCache: "none" })
    .then((reg) => {
      const warmPdfJsIfOnline = () => {
        if (!navigator.onLine) return;
        const worker = reg.active || navigator.serviceWorker.controller;
        if (worker) {
          worker.postMessage("WARM_PDFJS");
        }
      };

      const maybeUpdate = () => {
        if (!navigator.onLine) return;
        const now = Date.now();
        if (now - lastUpdateCheck < 180_000) return;
        lastUpdateCheck = now;
        void reg.update().catch(() => {});
      };

      if (reg.active) {
        window.setTimeout(warmPdfJsIfOnline, 2500);
      } else {
        void navigator.serviceWorker.ready.then(() => {
          window.setTimeout(warmPdfJsIfOnline, 2500);
        });
      }

      // Gently check for new versions & finish PDF.js warming when returning online/visible
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && navigator.onLine) {
          maybeUpdate();
          warmPdfJsIfOnline();
        }
      });
      window.addEventListener("online", () => {
        maybeUpdate();
        warmPdfJsIfOnline();
      });
    })
    .catch(() => {
      // Service worker registration skipped (e.g. private browsing / unsupported context)
    });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <WorkspaceErrorBoundary
      label="Moon Workspace"
      onReset={() => window.location.reload()}
    >
      <App />
    </WorkspaceErrorBoundary>
  </StrictMode>
);
