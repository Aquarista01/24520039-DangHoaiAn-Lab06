import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Auth } from "./Auth";
const container = document.getElementById("root");
if (!container) throw Error("Missing root");
createRoot(container).render(
  <StrictMode>
    <Auth />
  </StrictMode>,
);
