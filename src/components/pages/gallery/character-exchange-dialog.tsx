"use client";

import { Textarea } from "@/components/ui/textarea";
import { useCallback, useMemo, useRef, useState } from "react";
import { inspectImportedBuilds } from "@/lib/character-exchange/import-build-report";
import { ImportBuildReview } from "./import-build-review";
import { Download, Loader2, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createCharacterPackTemplate,
  downloadCharacterPack,
  parseCharacterPack,
} from "@/lib/character-exchange";
import type {
  CharacterImportPlan,
  CharacterImportResult,
  CharacterPackParseResult,
} from "@/lib/character-exchange";
import type { Folder } from "@/lib/types/character";

interface CharacterExchangeDialogProps {
  open: boolean;
  folders: Folder[];
  onOpenChange: (open: boolean) => void;
  onImport: (plan: CharacterImportPlan) => Promise<CharacterImportResult>;
}

export function CharacterExchangeDialog({
  open,
  onOpenChange,
  onImport,
}: CharacterExchangeDialogProps) {
  const [source, setSource] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [parseResult, setParseResult] =
    useState<CharacterPackParseResult | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] =
    useState<CharacterImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const sourceRevision = useRef(0);

  const reset = useCallback(() => {
    sourceRevision.current += 1;
    setSource("");
    setFileName(null);
    setParseResult(null);
    setImportResult(null);
    setImportError(null);
    setIsImporting(false);
  }, []);

  const commitSource = useCallback(
    (nextSource: string, nextFileName?: string) => {
      setSource(nextSource);
      setFileName(nextFileName ?? null);
      setParseResult(nextSource ? parseCharacterPack(nextSource) : null);
      setImportResult(null);
      setImportError(null);
    },
    [],
  );

  const updateSource = useCallback(
    (nextSource: string, nextFileName?: string) => {
      sourceRevision.current += 1;
      commitSource(nextSource, nextFileName);
    },
    [commitSource],
  );

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) reset();
      onOpenChange(nextOpen);
    },
    [onOpenChange, reset],
  );

  const handleFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) {
        updateSource("");
        return;
      }

      const revision = ++sourceRevision.current;
      commitSource("", file.name);

      try {
        const fileSource = await file.text();
        if (sourceRevision.current !== revision) return;
        commitSource(fileSource, file.name);
      } catch {
        if (sourceRevision.current !== revision) return;
        setSource("");
        setFileName(file.name);
        setParseResult({
          ok: false,
          errors: [{ path: "$", message: "Não foi possível ler o arquivo" }],
        });
        setImportResult(null);
        setImportError(null);
      }
    },
    [commitSource, updateSource],
  );

  const handleImport = useCallback(async () => {
    if (!parseResult?.ok) return;

    setIsImporting(true);
    setImportError(null);
    try {
      setImportResult(await onImport(parseResult.plan));
    } catch {
      setImportError(
        "Não foi possível importar as fichas. Nenhuma ficha foi criada.",
      );
    } finally {
      setIsImporting(false);
    }
  }, [onImport, parseResult]);

  const notices = useMemo(
    () => parseResult?.ok ? inspectImportedBuilds(parseResult.plan, parseResult.pack) : [],
    [parseResult],
  );
  const isReady = parseResult?.ok === true && !importResult;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Importar fichas</DialogTitle>
          <DialogDescription>
            Envie um arquivo JSON ou cole um pacote estruturado. A importação
            sempre cria novas fichas.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="character-pack-file"
              className="text-sm font-medium"
            >
              Arquivo JSON
            </label>
            <Input
              id="character-pack-file"
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              disabled={isImporting}
            />
            {fileName ? (
              <p className="text-xs text-muted-foreground">
                Arquivo: {fileName}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="character-pack-source"
              className="text-sm font-medium"
            >
              Colar código
            </label>
            <Textarea
              id="character-pack-source"
              value={source}
              onChange={(event) => updateSource(event.target.value)}
              disabled={isImporting}
              placeholder='{"format":"midnight.character-pack", ...}'
              className="min-h-40 w-full rounded-md border bg-background px-3 py-2 font-mono text-xs shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          {parseResult?.ok && Object.keys(parseResult.pack.extensions ?? {}).length > 0 && (
            <p className="text-sm" role="status">
              Extensões preservadas, mas não interpretadas:{" "}
              {Object.keys(parseResult.pack.extensions ?? {}).join(", ")}.
            </p>
          )}

          {parseResult?.ok ? (
            <div
              data-import-ready="true"
              className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm"
              aria-live="polite"
            >
              Pacote válido: {parseResult.plan.characters.length} ficha(s) e{" "}
              {parseResult.plan.folders.length} pasta(s).
            </div>
          ) : parseResult ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm"
            >
              <p className="font-medium">Corrija o pacote antes de importar:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {parseResult.errors.map((error) => (
                  <li key={`${error.path}-${error.message}`}>
                    <code>{error.path}</code>: {error.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {parseResult?.ok && <ImportBuildReview notices={notices} />}

          {importResult ? (
            <div
              className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm"
              aria-live="polite"
            >
              Importação concluída: {importResult.characterIds.length} ficha(s)
              e {Object.keys(importResult.folderIds).length} pasta(s) criada(s).
            </div>
          ) : null}

          {importError ? (
            <p role="alert" className="text-sm text-destructive">
              {importError}
            </p>
          ) : null}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              downloadCharacterPack(
                createCharacterPackTemplate(),
                "modelo-ficha-midnight-ia.json",
              )
            }
            disabled={isImporting}
          >
            <Download className="mr-2 size-4" />
            Baixar modelo para IA
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isImporting}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleImport}
            disabled={!isReady || isImporting}
          >
            {isImporting ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Upload className="mr-2 size-4" />
            )}
            Importar fichas
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
