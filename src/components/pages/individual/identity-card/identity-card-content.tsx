import React, { useCallback, useMemo } from "react";
import { FormInput } from "@/components/ui/form-input";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { useFieldLocalState } from "@/hooks/use-field-local-state";
import { useIdentityField } from "@/hooks/use-identity-field";
import { useIdentityActions } from "@/contexts/IdentityContext";

export function IdentityNameField({
  field,
  label,
  example,
  action,
}: {
  field: "name" | "heroName";
  label: string;
  example: string;
  action?: React.ReactNode;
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
    <div
      className={cn(
        "grid min-w-0 items-center gap-y-1.5",
        action && "grid-cols-[minmax(0,1fr)_auto] gap-x-2",
      )}
    >
      <Label htmlFor={id} className="col-span-full">
        {label}
      </Label>
      <FormInput
        id={id}
        name={field}
        value={value}
        onChange={handleChange}
        onBlur={handleBlur}
        className={cn(
          "min-h-10 border border-white/10 bg-black/15 text-foreground",
          action && "h-11",
        )}
        placeholder={example}
      />
      {action}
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
