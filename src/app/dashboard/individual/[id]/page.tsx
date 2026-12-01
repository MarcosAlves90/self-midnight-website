import Loader from "./loader";
import type { Metadata } from "next";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Identidade";
const description = "Identificação civil e dados pessoais do personagem.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default async function PersonagemByIdPage({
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
