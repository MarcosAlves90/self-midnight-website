import React from "react";
import { BookOpen, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { DialogClose } from "@radix-ui/react-dialog";
import { Textarea } from "@/components/ui/textarea";
import { useIdentityActions } from "@/contexts/IdentityContext";
import { useFieldLocalState } from "@/hooks/use-field-local-state";
import { useIdentityField } from "@/hooks/use-identity-field";

function HistorySectionInner() {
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

  const readingRef = React.useRef<HTMLDivElement>(null);

  return (
    <div className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-3">
        <div className="flex items-center gap-2">
          <BookOpen className="size-4 text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold">História</h2>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button type="button" variant="outline" size="toolbar">
              <Maximize2 className="size-4" aria-hidden="true" />
              Ler história completa
            </Button>
          </DialogTrigger>
          <DialogContent
            showCloseButton={false}
            className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 overflow-hidden p-4 sm:max-w-2xl sm:p-6"
            onOpenAutoFocus={(event) => {
              if (!readingRef.current) return;
              event.preventDefault();
              readingRef.current.focus({ preventScroll: true });
            }}
          >
            <DialogHeader className="text-left">
              <DialogTitle>História completa</DialogTitle>
              <DialogDescription>
                Para editar o texto, volte ao cartão de História.
              </DialogDescription>
            </DialogHeader>
            <div
              ref={readingRef}
              role="region"
              aria-label="Texto da história"
              tabIndex={0}
              className="min-h-0 overflow-y-auto overscroll-contain rounded-md border bg-card p-3 text-sm leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5 sm:text-base"
            >
              <p className="whitespace-pre-wrap wrap-anywhere">
                {value.trim() ? value : "Nenhuma história escrita."}
              </p>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" size="toolbar">
                  Fechar
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="space-y-1.5">
        <Textarea
          id="history"
          name="history"
          value={value}
          onChange={(e) => handleChange(e)}
          onBlur={handleBlur}
          className="bg-muted/20 border-transparent focus:bg-background min-h-[200px] resize-y"
          placeholder="Escreva sua história aqui..."
          aria-label="História do personagem"
        />
      </div>
    </div>
  );
}

export const HistorySection = React.memo(HistorySectionInner);
