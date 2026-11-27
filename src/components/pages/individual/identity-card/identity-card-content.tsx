import React, { useCallback, useMemo } from "react";
import { FormInput } from "@/components/ui/form-input";
import { Label } from "@/components/ui/label";
import { useFieldLocalState } from "@/hooks/use-field-local-state";
import { useIdentityField } from "@/hooks/use-identity-field";
import { useIdentityActions } from "@/contexts/IdentityContext";

export function IdentityNameField({
  field,
  label,
  example,
}: {
  field: "name" | "heroName";
  label: string;
  example: string;
}) {
  const id = React.useId();
  const { markFieldDirty, updateIdentity } = useIdentityActions();
  const externalValue = useIdentityField(field);
  const onUpdate = useCallback(
    (value: string) => updateIdentity(field, value),
    [field, updateIdentity],
  );
  const onDirty = useCallback(
    () => markFieldDirty(field),
    [field, markFieldDirty],
  );
  const config = useMemo(
    () => ({ debounceMs: 300, fieldName: field, onDirty }),
    [field, onDirty],
  );
  const { value, handleChange, handleBlur } = useFieldLocalState(
    externalValue,
    onUpdate,
    config,
  );

  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <FormInput
        id={id}
        name={field}
        value={value}
        onChange={handleChange}
        onBlur={handleBlur}
        className="min-h-10 border border-white/10 bg-black/15 text-foreground"
        placeholder={example}
      />
    </div>
  );
}

export const IdentityCardContent = React.memo(function IdentityCardContent() {
  return (
    <div className="grid gap-2.5 p-3">
      <IdentityNameField
        field="name"
        label="Nome civil"
        example="Ex.: Ana Costa"
      />
    </div>
  );
});
