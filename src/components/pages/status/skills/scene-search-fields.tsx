"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  resolveSceneSearch,
  type SceneSearchDifficulty,
  type SceneSearchOptions,
  type SearchAreaUnit,
} from "@/modules/skill-resolution/domain/search-scene";

export function SceneSearchFields({
  value,
  onChange,
}: {
  value: SceneSearchOptions;
  onChange: (value: SceneSearchOptions) => void;
}) {
  const difficultyId = useId();
  const customId = useId();
  const areaId = useId();
  const unitId = useId();
  const [customText, setCustomText] = useState(
    String(value.gmDifficulty ?? 25),
  );
  const [areaText, setAreaText] = useState(String(value.area?.value ?? ""));
  const [unit, setUnit] = useState<SearchAreaUnit>(
    value.area?.unit ?? "square-feet",
  );
  const [areaError, setAreaError] = useState("");
  const [customError, setCustomError] = useState("");
  const classes =
    "border-input bg-transparent min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";
  const estimate = value.area ? resolveSceneSearch(value).timeLabel : undefined;

  function changeDifficulty(difficulty: SceneSearchDifficulty) {
    setCustomError("");
    onChange({
      ...value,
      difficulty,
      gmDifficulty: difficulty === "well-hidden" ? 25 : undefined,
    });
    setCustomText("25");
  }

  function changeCustom(text: string) {
    setCustomText(text);
    const gmDifficulty = Number(text);
    if (
      !Number.isSafeInteger(gmDifficulty) ||
      gmDifficulty < 25 ||
      gmDifficulty > 100
    ) {
      setCustomError(
        "Use uma CD inteira de 25 ou mais. Até corrigir, vale CD 25.",
      );
      onChange({ ...value, gmDifficulty: 25 });
      return;
    }
    setCustomError("");
    onChange({ ...value, gmDifficulty });
  }

  function changeArea(text: string, nextUnit: SearchAreaUnit) {
    setAreaText(text);
    setUnit(nextUnit);
    const next = {
      ...value,
      area:
        text.trim() === ""
          ? undefined
          : { value: Number(text), unit: nextUnit },
    };
    try {
      resolveSceneSearch(next);
      setAreaError("");
      onChange(next);
    } catch (error) {
      setAreaError(
        error instanceof Error ? error.message : "Informe uma área válida.",
      );
      onChange({ ...value, area: undefined });
    }
  }

  return (
    <div className="grid min-w-0 gap-3">
      <div className="grid min-w-0 gap-1">
        <Label htmlFor={difficultyId}>Dificuldade da busca</Label>
        <NativeSelect
          id={difficultyId}
          className={classes}
          value={value.difficulty}
          onChange={(event) =>
            changeDifficulty(event.target.value as SceneSearchDifficulty)
          }
        >
          <option value="ordinary">Objeto comum · CD 10</option>
          <option value="obscure">Pista obscura · CD 20</option>
          <option value="well-hidden">
            Muito bem escondida · CD 25 ou mais
          </option>
        </NativeSelect>
      </div>
      {value.difficulty === "well-hidden" && (
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={customId}>CD definida pelo mestre</Label>
          <Input
            id={customId}
            className="min-h-11"
            type="number"
            min={25}
            step={1}
            aria-invalid={!!customError}
            value={customText}
            onChange={(event) => changeCustom(event.target.value)}
          />
          {customError && (
            <p className="text-xs text-destructive" role="status">
              {customError}
            </p>
          )}
        </div>
      )}
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={areaId}>Área vasculhada (opcional)</Label>
          <Input
            id={areaId}
            className="min-h-11"
            type="number"
            min={0.01}
            step="any"
            aria-invalid={!!areaError}
            value={areaText}
            onChange={(event) => changeArea(event.target.value, unit)}
          />
        </div>
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={unitId}>Unidade</Label>
          <NativeSelect
            id={unitId}
            className={classes}
            value={unit}
            onChange={(event) =>
              changeArea(areaText, event.target.value as SearchAreaUnit)
            }
          >
            <option value="square-feet">Pés quadrados</option>
            <option value="square-yards">Jardas quadradas</option>
            <option value="square-miles">Milhas quadradas</option>
          </NativeSelect>
        </div>
      </div>
      {areaError && (
        <p className="text-xs text-destructive" role="status">
          {areaError}
        </p>
      )}
      {estimate && (
        <p className="text-xs text-muted-foreground" role="status">
          Tempo estimado: {estimate}.
        </p>
      )}
    </div>
  );
}
