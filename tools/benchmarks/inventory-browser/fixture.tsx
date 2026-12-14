import "./fixture-state";
import "./invention-workshop-fixture";
import { createRoot } from "react-dom/client";
import { AlternateEquipmentSessionFixture } from "./alternate-equipment-session";
import { ConstructCompanionTableFixture, GearLifecycleFixture, InventionWorkshopTableFixture } from "./gear-lifecycle-session";
import { HeadquartersCampaignFixture } from "./headquarters-campaign-fixture";
import Inventory from "@/components/pages/inventory/inventory";
import "@/app/globals.css";

createRoot(document.getElementById("root")!).render(
  <main className="p-3">
    {new URLSearchParams(location.search).get("entities") === "1" && <ConstructCompanionTableFixture />}
    {new URLSearchParams(location.search).get("workshop") === "1" && <InventionWorkshopTableFixture />}
    {new URLSearchParams(location.search).get("gearLifecycle") === "1" && <GearLifecycleFixture />}
    {new URLSearchParams(location.search).get("headquartersCampaign") === "1"
      ? <HeadquartersCampaignFixture /> : new URLSearchParams(location.search).get("alternateScene") === "1"
        ? <AlternateEquipmentSessionFixture /> : <Inventory />}
  </main>,
);
