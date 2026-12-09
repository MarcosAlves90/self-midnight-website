import type { Metadata } from "next";
import { buildSocialMetadata } from "@/lib/metadata/og";
import { EncounterPage } from "@/components/pages/encounter/encounter-page";

const title = "Mesas";
const description = "Crie mapas, reúna jogadores e jogue Mutantes & Malfeitores.";
export const metadata: Metadata = { title, description, ...buildSocialMetadata({ title, description }) };

export default async function TablesPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  return <EncounterPage key={typeof query.mesa === "string" ? query.mesa : ""} initialTableId={typeof query.mesa === "string" ? query.mesa : undefined} />;
}
