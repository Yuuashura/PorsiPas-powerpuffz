import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
// Bundled with the app, so every device shows the same letters. Atkinson Hyperlegible keeps 0 and O, or 1 and l, easy to tell apart.
import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import { App } from "./app";
import { ToastProvider } from "./components/action-toast";
import { PageErrorBoundary } from "./components/page-error-boundary";
// The order matters: a later file wins. The planning colours and the motion go over everything before them.
import "./styles/tailwind.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/awning.css";
import "./styles/content.css";
import "./styles/controls.css";
import "./styles/products.css";
import "./planning-theme.css";
import "./motion.css";

const root = document.getElementById("root");
if (!root) throw new Error("Elemen utama PorsiPas tidak ditemukan.");

createRoot(root).render(<StrictMode><BrowserRouter><ToastProvider><PageErrorBoundary wholePage><App /></PageErrorBoundary></ToastProvider></BrowserRouter></StrictMode>);
