"use client";

import { CharacterRouteBoundary } from "@/components/config/character/character-route-boundary";
import Status from "@/components/pages/status/status";
import { StatusSkeleton } from "@/components/pages/status/status-skeleton";

export default function Loader({ id }: { id: string }) {
  return (
    <CharacterRouteBoundary id={id} fallback={<StatusSkeleton />}>
      <Status />
    </CharacterRouteBoundary>
  );
}
