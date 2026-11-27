import type { Metadata } from "next";
import { CharacterGallery } from "@/components/pages/gallery";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Galeria de fichas";
const description = "Explore e gerencie suas fichas de personagem.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function GaleriaPage() {
  return <CharacterGallery />;
}
