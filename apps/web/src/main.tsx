import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";

// Review pages, not part of the game: `?kit` is the interface kit's gallery, `?scene` the 3D scenes on their own.
const KitDemo = lazy(() => import("./ui/kit/demo/KitDemo.js"));
const SceneDemo = lazy(() => import("./three/demo/SceneDemo.js"));
const query = new URLSearchParams(location.search);
const Review = query.has("kit") ? KitDemo : query.has("scene") ? SceneDemo : null;

createRoot(document.getElementById("root")!).render(
  <StrictMode>{Review ? <Suspense fallback={null}><Review /></Suspense> : <App />}</StrictMode>,
);
