"use client";

import { Check, Palette } from "lucide-react";
import { useId } from "react";

type ColorSwatch = Readonly<{ value: string; label: string; color?: string }>;

/** Native radios give the palette one Tab stop and arrow-key selection. */
export function TabletopColorSwatches({ label, options, value, onChange }: {
  label: string; options: readonly ColorSwatch[]; value: string; onChange: (value: string) => void;
}) {
  const name = useId();
  return <fieldset className="min-w-0">
    <legend className="mb-1 font-medium">{label}</legend>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))]">
      {options.map((option) => <label key={option.value} title={option.label}
        className="relative grid min-h-11 min-w-11 place-items-center rounded-md hover:bg-accent has-disabled:cursor-not-allowed has-disabled:opacity-50">
        <input type="radio" name={name} value={option.value} aria-label={option.label}
          checked={value === option.value} onChange={() => onChange(option.value)}
          className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed" />
        <span aria-hidden="true" data-tabletop-swatch="true"
          className="pointer-events-none grid size-6 place-items-center rounded-full border border-foreground/45 bg-primary text-primary-foreground peer-checked:ring-2 peer-checked:ring-foreground peer-checked:ring-offset-2 peer-checked:ring-offset-card peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[6px] peer-focus-visible:outline-foreground"
          style={option.color ? { backgroundColor: option.color } : undefined}>
          {!option.color && <Palette className="size-3.5" />}
        </span>
        <span aria-hidden="true" className="pointer-events-none absolute right-0.5 top-0.5 hidden size-4 place-items-center rounded-full border border-card bg-foreground text-background peer-checked:grid">
          <Check className="size-3" />
        </span>
      </label>)}
    </div>
  </fieldset>;
}
