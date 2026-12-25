import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";

// `?kit` opens the component gallery used to review the interface kit; it is not part of the game.
const KitDemo = lazy(() => import("./ui/kit/demo/KitDemo.js"));
const showKit = new URLSearchParams(location.search).has("kit");

createRoot(document.getElementById("root")!).render(
  <StrictMode>{showKit ? <Suspense fallback={null}><KitDemo /></Suspense> : <App />}</StrictMode>,
);
