import type { Metadata } from "next";
import { RequireCharacter } from "@/components/config/character";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Inventário";
const description = "Equipamentos e dispositivos registrados na ficha.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function InventoryIndexPage() {
  return (
    <RequireCharacter
      redirectToSelected
      redirectBase="/dashboard/personagem/inventario"
    />
  );
}
