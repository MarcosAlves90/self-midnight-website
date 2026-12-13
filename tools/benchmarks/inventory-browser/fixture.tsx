import "./fixture-state";
import { createRoot } from "react-dom/client";
import Inventory from "@/components/pages/inventory/inventory";
import "@/app/globals.css";

createRoot(document.getElementById("root")!).render(
  <main className="p-3">
    <Inventory />
  </main>,
);
