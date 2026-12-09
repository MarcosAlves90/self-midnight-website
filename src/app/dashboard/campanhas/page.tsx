import { redirect } from "next/navigation";
import { legacyTableDestination } from "@/lib/table-route";

export default async function LegacyCampaignsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  redirect(legacyTableDestination(await searchParams, true));
}
