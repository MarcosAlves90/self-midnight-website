"use client";

import React, { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import NoCharacterSelected from "./no-character-selected";
import { useSelectedCharacter } from "@/hooks/use-selected-character";
import { IndividualSkeleton } from "@/components/pages/individual/individual-skeleton";
import { StatusSkeleton } from "@/components/pages/status/status-skeleton";
import { InventorySkeleton } from "@/components/pages/inventory/inventory-skeleton";
import { LoadingContent } from "@/components/ui/loading-content";
import { Skeleton } from "@/components/ui/skeleton";

export function RequireCharacter({
  children,
  redirectToSelected = false,
  redirectBase = "/dashboard/individual",
}: {
  children?: React.ReactNode;
  redirectToSelected?: boolean;
  redirectBase?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { character, isLoading } = useSelectedCharacter();

  useEffect(() => {
    if (!isLoading && character && redirectToSelected) {
      router.replace(`${redirectBase}/${character.id}`);
    }
  }, [character, isLoading, redirectToSelected, redirectBase, router]);

  const pending = isLoading || (redirectToSelected && Boolean(character));
  if (pending) {
    if (pathname?.includes("/individual")) return <IndividualSkeleton />;
    if (pathname?.includes("/status")) return <StatusSkeleton />;
    if (pathname?.includes("/inventario")) return <InventorySkeleton />;
    return (
      <LoadingContent label="Carregando ficha" className="p-12">
        <Skeleton className="mx-auto h-4 w-32" />
      </LoadingContent>
    );
  }

  if (!character) return <NoCharacterSelected />;

  return <>{children}</>;
}

// no default export; consumers should import the named `RequireCharacter`.
