import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./index.css";

import App from "./App";
import { APP_NAME } from "./deskspace/brand";

const root = document.getElementById("root");
if (!root) {
  throw new Error(`${APP_NAME} could not start: #root is missing from index.html`);
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
