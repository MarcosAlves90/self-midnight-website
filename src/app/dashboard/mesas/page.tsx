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
  const initialTableId = typeof query.mesa === "string" ? query.mesa : undefined;
  const openConstructLifecycle = !!initialTableId && query.painel === "construct";
  return <EncounterPage key={JSON.stringify([initialTableId, openConstructLifecycle])}
    initialTableId={initialTableId} openConstructLifecycle={openConstructLifecycle} />;
}
