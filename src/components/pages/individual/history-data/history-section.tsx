import React from "react";
import { BookOpen } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { useIdentityActions } from "@/contexts/IdentityContext";
import { useFieldLocalState } from "@/hooks/use-field-local-state";
import { useIdentityField } from "@/hooks/use-identity-field";

function HistorySectionInner() {
  const titleId = React.useId();
  const { markFieldDirty, updateIdentity } = useIdentityActions();
  const ext = useIdentityField("history");
  const { value, handleChange, handleBlur } = useFieldLocalState(
    ext || "",
    (v: string) => updateIdentity("history", v),
    {
      debounceMs: 300,
      fieldName: "history",
      onDirty: () => markFieldDirty("history"),
    },
  );

  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col rounded-xl border bg-card p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2 border-b border-border/40 pb-3">
        <BookOpen className="size-4 text-primary" aria-hidden="true" />
        <h2 id={titleId} className="text-base font-semibold">História</h2>
      </div>

      <Textarea
        id="history"
        name="history"
        value={value}
        onChange={(e) => handleChange(e)}
        onBlur={handleBlur}
        className="field-sizing-fixed min-h-[200px] flex-auto resize-y border-transparent bg-muted/20 focus:bg-background"
        placeholder="Escreva sua história aqui..."
        aria-label="História do personagem"
      />
    </section>
  );
}

export const HistorySection = React.memo(HistorySectionInner);
