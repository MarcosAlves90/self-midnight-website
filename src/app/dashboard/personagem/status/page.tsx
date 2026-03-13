import type { Metadata } from "next";
import { RequireCharacter } from "@/components/config/character";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Status";
const description = "Acompanhe condições físicas e capacidades operacionais.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function StatusIndexPage() {
  // RequireCharacter will redirect to the selected character's status page when present
  // This prevents 404 when clicking "Status" in the breadcrumb
  return (
    <RequireCharacter
      redirectToSelected
      redirectBase="/dashboard/personagem/status"
    />
  );
}
