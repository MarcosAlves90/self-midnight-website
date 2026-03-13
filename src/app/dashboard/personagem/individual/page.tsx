import type { Metadata } from "next";
import { RequireCharacter } from "@/components/config/character";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Individual";
const description = "Dados pessoais e identificação civil do personagem.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function IndividualIndexPage() {
  // RequireCharacter will redirect to the selected character's page when present
  return <RequireCharacter redirectToSelected />;
}
