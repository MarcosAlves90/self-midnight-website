import type { Metadata } from "next";
import Link from "next/link";
import { buildSocialMetadata } from "@/lib/metadata/og";
import { EncounterPage } from "@/components/pages/encounter/encounter-page";
import { CampaignManagementPage } from "@/components/pages/campaign/campaign-management-page";
import { TABLES_PATH } from "@/lib/table-route";

const title = "Mesas";
const description = "Crie mapas, reúna jogadores e jogue Mutantes & Malfeitores.";
export const metadata: Metadata = { title, description, ...buildSocialMetadata({ title, description }) };

export default async function TablesPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  if (query.recursos === "1") {
    return <section className="min-h-0 w-full overflow-auto px-4 pb-6">
      <Link className="my-4 inline-flex min-h-11 items-center underline" href={TABLES_PATH}>Voltar às mesas</Link>
      <CampaignManagementPage legacyOnly />
    </section>;
  }
  return <EncounterPage key={typeof query.mesa === "string" ? query.mesa : ""} initialTableId={typeof query.mesa === "string" ? query.mesa : undefined} />;
}
