import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useId } from "react";

import { Label } from "@/components/ui/label";
import type { EvidenceAnalysisOptions } from "@/modules/skill-resolution/domain/analyze-evidence";

const fieldClass =
  "border-input bg-transparent focus-visible:ring-ring h-9 min-w-0 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2";

export function EvidenceAnalysisFields({
  value,
  onChange,
}: {
  value: EvidenceAnalysisOptions;
  onChange: (value: EvidenceAnalysisOptions) => void;
}) {
  const ageId = useId();
  const sceneId = useId();
  const collectionId = useId();

  return (
    <fieldset className="min-w-0 space-y-3 rounded-md border border-border/60 p-3">
      <legend className="px-1 text-sm font-medium">
        Condições da evidência
      </legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={ageId}>Tempo desde o evento</Label>
          <NativeSelect
            id={ageId}
            className={fieldClass}
            value={value.daysSinceEvent}
            onChange={(event) =>
              onChange({ ...value, daysSinceEvent: Number(event.target.value) })
            }
          >
            <option value={0}>Menos de um dia</option>
            <option value={1}>1 dia (+2 CD)</option>
            {[2, 3, 4].map((days) => (
              <option key={days} value={days}>
                {days} dias (+{days * 2} CD)
              </option>
            ))}
            <option value={5}>5 dias ou mais (+10 CD)</option>
          </NativeSelect>
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={sceneId}>Estado da cena</Label>
          <NativeSelect
            id={sceneId}
            className={fieldClass}
            value={value.disturbance}
            onChange={(event) => {
              const disturbance = event.target.value;
              if (
                disturbance === "undisturbed" ||
                disturbance === "disturbed" ||
                disturbance === "highly-disturbed"
              )
                onChange({ ...value, disturbance });
            }}
          >
            <option value="undisturbed">Intacta</option>
            <option value="disturbed">Perturbada (+2 CD)</option>
            <option value="highly-disturbed">Muito perturbada (+5 CD)</option>
          </NativeSelect>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={value.outdoors}
          onCheckedChange={(state) => onChange({ ...value, outdoors: (state === true) })
          }
        />
        Cena ao ar livre (+5 CD)
      </label>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={collectionId}>Resultado da coleta</Label>
        <NativeSelect
          id={collectionId}
          className={fieldClass}
          value={value.collection}
          onChange={(event) => {
            const collection = event.target.value;
            if (
              collection === "normal" ||
              collection === "well-collected" ||
              collection === "contaminated"
            )
              onChange({ ...value, collection });
          }}
        >
          <option value="normal">Sem modificador da coleta</option>
          <option value="well-collected">Bem coletada (+2 no teste)</option>
          <option value="contaminated">Contaminada (−5 no teste)</option>
        </NativeSelect>
        <p className="text-xs text-muted-foreground">
          Evidências arruinadas não podem ser analisadas.
        </p>
      </div>
    </fieldset>
  );
}
