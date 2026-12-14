import "./fixture-state";
import { createRoot } from "react-dom/client";
import { AlternateEquipmentSessionFixture } from "./alternate-equipment-session";
import { GearLifecycleFixture } from "./gear-lifecycle-session";
import Inventory from "@/components/pages/inventory/inventory";
import "@/app/globals.css";

createRoot(document.getElementById("root")!).render(
  <main className="p-3">
    {new URLSearchParams(location.search).get("gearLifecycle") === "1" && <GearLifecycleFixture />}
    {new URLSearchParams(location.search).get("alternateScene") === "1"
      ? <AlternateEquipmentSessionFixture /> : <Inventory />}
  </main>,
);
