import type { Metadata } from "next";
import Loader from "./loader";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Inventário";
const description = "Equipamentos e dispositivos registrados na ficha.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default async function InventoryByIdPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="flex flex-1 flex-col gap-4 pt-0">
      <Loader id={id} />
    </div>
  );
}
