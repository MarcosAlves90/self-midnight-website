import { Button } from "@/components/ui/button";
import { PageHeading } from "@/components/ui/page-heading";

export function StatusPageHeading() {
  return (
    <PageHeading
      id="status-heading"
      title="Status"
      description="Acompanhe os atributos, as defesas e as capacidades do personagem."
      actions={
        <Button
          asChild
          variant="outline"
          size="toolbar"
          className="@min-[54rem]:hidden"
        >
          <a href="#status-progression">Ir para Defesas e PP</a>
        </Button>
      }
    />
  );
}
