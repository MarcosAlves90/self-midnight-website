import type { Metadata } from "next";
import SkillsList from "@/components/pages/status/skills";
import AttributesGrid from "@/components/pages/status/attributes-grid/attributes-grid";
import { RequireCharacter } from "@/components/config/character";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Skills";
const description = "Gerencie perícias e atributos do personagem.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function PersonagemSkillsPage() {
  return (
    <RequireCharacter>
      <div className="flex flex-1 gap-4 pt-0">
        <div className="flex flex-col gap-4 max-w-120">
          <AttributesGrid />
        </div>
        <div className="bg-card min-h-[100vh] flex-1 rounded-xl md:min-h-min p-6">
          <h2 className="text-lg font-medium mb-4">Perícias</h2>
          <SkillsList />
        </div>
      </div>
    </RequireCharacter>
  );
}
