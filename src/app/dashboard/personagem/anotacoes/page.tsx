import NotesGallery from "@/components/pages/notes/notes-gallery";
import { RequireCharacter } from "@/components/config/character";
import type { Metadata } from "next";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Anotações";
const description = "Gerencie suas anotações e lore.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function NotesPage() {
  return (
    <RequireCharacter>
      <NotesGallery />
    </RequireCharacter>
  );
}
