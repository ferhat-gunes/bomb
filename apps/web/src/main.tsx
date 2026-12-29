import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/press-start-2p";
import "@fontsource/silkscreen";
import { App } from "./App.js";
import "./styles/app.css";

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js");
  });
}

// Prevent accidental pinch-zoom or double-tap zoom anywhere on mobile/trackpad
for (const evt of ["gesturestart", "gesturechange", "gestureend"] as const) {
  document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener(
  "wheel",
  (e) => {
    if (e.ctrlKey) e.preventDefault();
  },
  { passive: false }
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
