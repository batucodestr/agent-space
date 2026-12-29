import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";
// After an update an open tab still asks for screens of the old version, which are gone: load the new page instead of going blank.
window.addEventListener("vite:preloadError", (e) => {
  if (Date.now() - +(sessionStorage.getItem("reloaded") ?? 0) < 10_000) return;  // reloading did not help: show the error, do not loop
  e.preventDefault(); sessionStorage.setItem("reloaded", String(Date.now())); location.reload();
});
createRoot(document.getElementById("root")!).render(<App />);
