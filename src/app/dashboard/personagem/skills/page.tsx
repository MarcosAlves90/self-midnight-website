import type { Metadata } from "next";
import SkillsList from "@/components/pages/status/skills";
import AttributesGrid from "@/components/pages/status/attributes-grid/attributes-grid";
import { Card } from "@/components/ui/card";
import { PageHeading } from "@/components/ui/page-heading";
import { RequireCharacter } from "@/components/config/character";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Perícias";
const description = "Gerencie perícias e atributos do personagem.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function PersonagemSkillsPage() {
  return (
    <RequireCharacter>
      <div className="min-w-0 space-y-6 pb-8">
        <PageHeading
          id="skills-heading"
          title={title}
          description={description}
        />
        <AttributesGrid />
        <Card className="min-w-0 p-3 sm:p-5">
          <SkillsList heading="Graduações e testes" />
        </Card>
      </div>
    </RequireCharacter>
  );
}
