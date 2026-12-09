"use client";

import { combatRoundNumber } from "@/modules/encounter-state/domain/combat-round";

import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import type { User } from "firebase/auth";
import { Button } from "@/components/ui/button";

interface ArchivedFrame {
  revision: number;
  author: string;
  session?: unknown;
  at: string;
  state: { round: number; participants: Record<string, { label: string }> };
}

interface ArchivePreview {
  mode: "detached";
  archive: {
    title: string;
    status: "active" | "ended";
    checkpoint: ArchivedFrame;
    events: { action: string; frame: ArchivedFrame }[];
  };
  current: ArchivedFrame;
}

async function requireSuccess(response: Response) {
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || "Não foi possível abrir o arquivo");
  }
  return response;
}

export function EncounterArchivePanel({
  user,
  encounterId,
}: {
  user: User;
  encounterId?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [preview, setPreview] = useState<ArchivePreview>();
  const [selectedRevision, setSelectedRevision] = useState<number>();
  const previewFrame = preview
    ? ([
        preview.archive.checkpoint,
        ...preview.archive.events.map((entry) => entry.frame),
      ].find((frame) => frame.revision === selectedRevision) ?? preview.current)
    : undefined;

  async function perform(
    operation: (headers: Record<string, string>) => Promise<void>,
  ) {
    setBusy(true);
    setError(undefined);
    try {
      await operation({ Authorization: `Bearer ${await user.getIdToken()}` });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível abrir o arquivo",
      );
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    if (!encounterId) return;
    await perform(async (headers) => {
      const response = await requireSuccess(
        await fetch(
          `/api/encounters/${encodeURIComponent(encounterId)}/archive`,
          { headers },
        ),
      );
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "midnight-encounter-archive.json";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  async function openFile(file: File) {
    setPreview(undefined);
    setSelectedRevision(undefined);
    await perform(async (headers) => {
      if (file.size > 256 * 1024)
        throw new Error("Arquivo excede o tamanho máximo de 256 KiB");
      const response = await requireSuccess(
        await fetch("/api/encounters/archive", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: file,
        }),
      );
      setPreview(await response.json());
    });
  }

  return (
    <details className="rounded-md border p-4">
      <summary className="cursor-pointer font-medium">
        Arquivo privado de encontro
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-sm text-muted-foreground">
          Use o arquivo para consultar um encontro na sua própria conta. Abrir
          um arquivo não altera nenhum encontro ativo.
        </p>
        {encounterId && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void download()}
          >
            Exportar encontro
          </Button>
        )}
        <label className="block text-sm">
          Importar para visualização
          <input
            className="block"
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void openFile(file);
            }}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {preview && previewFrame && (
          <section aria-label="Arquivo visualizado" className="space-y-2">
            <h2 className="font-medium">{preview.archive.title}</h2>
            {preview.archive.events.length > 0 && (
              <label className="block text-sm">
                Revisão para consultar{" "}
                <NativeSelect
                  className="rounded border bg-background px-2 py-1"
                  value={previewFrame.revision}
                  onChange={(event) =>
                    setSelectedRevision(Number(event.target.value))
                  }
                >
                  <option value={preview.archive.checkpoint.revision}>
                    {preview.archive.checkpoint.revision} · estado inicial do
                    arquivo
                  </option>
                  {preview.archive.events.map(({ action, frame }) => (
                    <option key={frame.revision} value={frame.revision}>
                      {frame.revision} · {action}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            )}
            <p className="text-sm">
              Revisão {previewFrame.revision} · Rodada{" "}
              {combatRoundNumber(previewFrame.state)}
            </p>
            <p className="text-sm">
              Participantes:{" "}
              {Object.values(previewFrame.state.participants)
                .map((participant) => participant.label)
                .join(", ") || "nenhum"}
            </p>
            <p className="text-sm">
              Histórico disponível a partir da revisão{" "}
              {preview.archive.checkpoint.revision}.
            </p>
            <details className="text-sm">
              <summary className="cursor-pointer">
                Dados completos desta revisão
              </summary>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap p-2">
                {JSON.stringify(previewFrame, null, 2)}
              </pre>
            </details>
            {preview.archive.events.length > 0 ? (
              <ol className="list-decimal pl-5 text-sm">
                {preview.archive.events.map(({ action, frame }) => (
                  <li key={frame.revision}>
                    Revisão {frame.revision} · {action} ·{" "}
                    <time dateTime={frame.at}>{frame.at}</time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">
                Este arquivo contém só o estado salvo, sem eventos anteriores.
              </p>
            )}
          </section>
        )}
      </div>
    </details>
  );
}
