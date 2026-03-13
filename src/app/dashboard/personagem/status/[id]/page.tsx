import Loader from "./loader";
import type { Metadata } from "next";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Status";
const description = "Acompanhe condições físicas e capacidades operacionais.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default async function StatusByIdPage({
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
