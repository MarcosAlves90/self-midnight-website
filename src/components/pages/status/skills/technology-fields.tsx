import {
  buildTechnologyDifficulty,
  type TechnologyOptions,
  type TechnologyUse,
} from "@/modules/skill-resolution/domain/technology-context";

type Props = {
  mode: TechnologyUse;
  value: TechnologyOptions;
  onChange: (next: TechnologyOptions) => void;
};

export function TechnologyFields({ mode, value, onChange }: Props) {
  const operating = mode === "operate-device";
  const { time } = buildTechnologyDifficulty(mode, value);

  return (
    <div className="grid gap-2 text-xs">
      <label className="grid gap-1">
        {operating ? "Quão desconhecido é o dispositivo?" : "Complexidade do item"}
        <select
          className="border-input bg-background min-h-9 rounded-md border px-2 text-sm"
          value={value.complexity}
          onChange={(event) => {
            const complexity = Number(event.currentTarget.value);
            if (complexity === 0 || complexity === 1 || complexity === 2 || complexity === 3)
              onChange({ ...value, complexity });
          }}
        >
          <option value={0}>Simples</option>
          <option value={1}>Moderado</option>
          <option value={2}>Complexo</option>
          <option value={3}>Avançado</option>
        </select>
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={value.noTools}
          onChange={(event) => onChange({ ...value, noTools: event.currentTarget.checked })} />
        Sem ferramentas adequadas (−5)
      </label>
      {!operating && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={value.hurry}
            onChange={(event) => onChange({ ...value, hurry: event.currentTarget.checked })} />
          Trabalhar mais rápido (−5)
        </label>
      )}
      {time && <p className="text-muted-foreground">Tempo estimado: {time}.</p>}
    </div>
  );
}
