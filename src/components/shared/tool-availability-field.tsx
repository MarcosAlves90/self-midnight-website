import { NativeSelect } from "@/components/ui/native-select";
import {
  toolAvailabilityChoices,
  type ToolAvailability,
} from "@/modules/skill-resolution/domain/tool-circumstance";

export function ToolAvailabilityField({
  value,
  onChange,
  medical = false,
  disabled = false,
}: {
  value: ToolAvailability;
  onChange: (value: ToolAvailability) => void;
  medical?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className="grid gap-1 text-xs">
      {medical ? "Suprimentos médicos" : "Ferramentas da tarefa"}
      <NativeSelect
        className="border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm"
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const selected = toolAvailabilityChoices.find(({ value }) => value === event.currentTarget.value);
          if (selected) onChange(selected.value);
        }}
      >
        {toolAvailabilityChoices.map(({ value, label }) => (
          <option key={value} value={value}>{medical ? {
            adequate: "Suprimentos adequados",
            improvised: "Suprimentos improvisados",
            none: "Nenhum suprimento",
          }[value] : label}</option>
        ))}
      </NativeSelect>
    </label>
  );
}
