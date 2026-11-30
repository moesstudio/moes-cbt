import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

if (
  typeof window !== "undefined" &&
  !window.location.hash &&
  window.location.pathname !== "/"
) {
  const cleanPath = window.location.pathname.replace(/\/+$/, "") || "/";
  const targetPath = cleanPath === "/admin/login" ? "/admin-login" : cleanPath;
  window.history.replaceState(null, "", `/#${targetPath}${window.location.search}`);
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
