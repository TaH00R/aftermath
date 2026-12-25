import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./App";

// No StrictMode: its second mount in development would make every cloth and the drawing ask for a
// second WebGL context, and a browser gives a page only a handful.
createRoot(document.getElementById("root")!).render(<App />);
