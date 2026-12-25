import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import { Stage } from "./lab/Stage.js";

// Review pages, not part of the game: `?kit` is the interface kit's gallery, `?specimen` every component on
// one sheet for whoever draws a design, `?scene` the 3D scenes on their own.
const KitDemo = lazy(() => import("./ui/kit/demo/KitDemo.js"));
const SceneDemo = lazy(() => import("./three/demo/SceneDemo.js"));
const Specimen = lazy(() => import("./lab/Specimen.js"));
const query = new URLSearchParams(location.search);
const Review = query.has("kit") ? KitDemo : query.has("specimen") ? Specimen : query.has("scene") ? SceneDemo : null;

// The stage puts whatever is shown inside the design that is selected in the design lab.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Stage>{Review ? <Suspense fallback={null}><Review /></Suspense> : <App />}</Stage>
  </StrictMode>,
);
