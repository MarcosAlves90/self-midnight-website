import type { Metadata } from "next";
import { buildSocialMetadata } from "@/lib/metadata/og";
import { EncounterPage } from "@/components/pages/encounter/encounter-page";

const title = "Mesas";
const description = "Crie mapas, reúna jogadores e conduza encontros de Mutantes & Malfeitores.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function EncounterRoutePage() {
  return <EncounterPage />;
}
