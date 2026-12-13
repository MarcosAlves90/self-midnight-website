"use client";

import { CharacterRouteBoundary } from "@/components/config/character/character-route-boundary";
import { Individual } from "@/components/pages/individual";
import { IndividualSkeleton } from "@/components/pages/individual/individual-skeleton";

export default function Loader({ id }: { id: string }) {
  return (
    <CharacterRouteBoundary id={id} fallback={<IndividualSkeleton />}>
      <Individual />
    </CharacterRouteBoundary>
  );
}
