import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./app";
import { ToastProvider } from "./components/action-toast";
import "./styles.css";
import "./planning-theme.css";
import "./motion.css";

// After an update the old page asks for files that no longer exist. A reload fetches the new ones.
window.addEventListener("vite:preloadError", () => window.location.reload());

const root = document.getElementById("root");
if (!root) throw new Error("Elemen utama PorsiPas tidak ditemukan.");

createRoot(root).render(<StrictMode><BrowserRouter><ToastProvider><App /></ToastProvider></BrowserRouter></StrictMode>);
