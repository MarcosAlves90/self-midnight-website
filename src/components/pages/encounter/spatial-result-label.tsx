import type { SpatialAssessment } from "@/modules/encounter-session-state/application/spatial-target-eligibility";

export function areaTargetStatus(target: { selected: boolean; spatialAssessment?: SpatialAssessment }): string {
  if (target.selected) return "selecionado";
  return target.spatialAssessment === "unavailable" ? "indisponível para este efeito" :
    target.spatialAssessment === "outside-range" ? "fora da área" :
      target.spatialAssessment === "awaiting-map" ? "sem posição verificada" :
        target.spatialAssessment === "verified" ? "não selecionado" : "fora da área ou não selecionado";
}

export function SpatialAssessmentNote({ assessment }: { assessment?: SpatialAssessment }) {
  if (assessment !== "awaiting-map") return null;
  return (
    <p className="text-xs text-muted-foreground">
      O mapa não informou as duas posições. Alcance, cobertura e ocultação não foram avaliados.
    </p>
  );
}
