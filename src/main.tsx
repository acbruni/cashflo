import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { consumeSetupLink, saveConfig } from "./github";
import "./styles.css";
import { applyPlatform } from "./platform";

applyPlatform();

const fromLink = consumeSetupLink();
if (fromLink) saveConfig(fromLink);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
