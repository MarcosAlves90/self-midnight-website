"use client";

import dynamic from "next/dynamic";
import { useCharacter } from "@/contexts/CharacterContext";
import { GalleryDialogSkeleton } from "@/components/pages/gallery/gallery-dialog-boundary";

const NewCharacterDialog = dynamic(
  () =>
    import("@/components/pages/gallery/new-character-dialog").then(
      (module) => ({ default: module.NewCharacterDialog }),
    ),
  {
    ssr: false,
    loading: () => <GalleryDialogSkeleton label="Carregando nova ficha" />,
  },
);

export function DashboardNewCharacterDialog() {
  const { openNewDialog, setOpenNewDialog } = useCharacter();

  if (!openNewDialog) return null;

  return <NewCharacterDialog open onOpenChange={setOpenNewDialog} />;
}
