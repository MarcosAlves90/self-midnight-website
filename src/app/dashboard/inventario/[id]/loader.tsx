"use client";

import { CharacterRouteBoundary } from "@/components/config/character/character-route-boundary";
import Inventory from "@/components/pages/inventory/inventory";
import { InventorySkeleton } from "@/components/pages/inventory/inventory-skeleton";

export default function Loader({ id }: { id: string }) {
  return (
    <CharacterRouteBoundary id={id} fallback={<InventorySkeleton />}>
      <Inventory />
    </CharacterRouteBoundary>
  );
}
