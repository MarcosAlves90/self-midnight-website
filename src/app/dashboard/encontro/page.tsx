import type { Metadata } from "next";
import { buildSocialMetadata } from "@/lib/metadata/og";
import { EncounterPage } from "@/components/pages/encounter/encounter-page";

const title = "Encontro";
const description = "Conduza iniciativa, turnos e ações de um encontro.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function EncounterRoutePage() {
  return <EncounterPage />;
}
