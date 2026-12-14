"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import type { User } from "firebase/auth";
import { Button } from "@/components/ui/button";
import type { DeviceOperation } from "@/modules/asset-uses/domain/device-lifecycle";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

interface DeviceRow {
  id: string;
  name: string;
  condition: "intact" | "damaged" | "lost" | "destroyed";
  removability: "removable" | "easily-removable";
  indestructible: boolean;
  loanEligible?: true;
  loanBorrowerId?: string;
}

const CONDITIONS = {
  intact: "Disponível",
  damaged: "Desabilitado",
  lost: "Perdido",
  destroyed: "Destruído",
} as const;

const ACTIONS: Record<DeviceOperation, string> = {
  "disarm-or-grab": "Registrar desarme/agarrão já resolvido",
  "off-action-loss": "Registrar perda fora da ação",
  "defeated-removal": "Registrar retirada após derrota, fora da ação",
  "disabling-damage": "Registrar dano desabilitante",
  destroyed: "Registrar destruição",
  recover: "Registrar recuperação",
  "repair-or-replace": "Registrar reparo/substituição com tempo e recursos",
};

export function getDeviceAdjudicationOptions(
  row: DeviceRow,
  started: boolean,
): DeviceOperation[] {
  if (row.condition === "lost") return ["recover", "repair-or-replace"];
  if (row.condition === "destroyed") return ["repair-or-replace"];
  if (row.condition === "damaged") return ["destroyed", "repair-or-replace"];
  return [
    "off-action-loss",
    "defeated-removal",
    ...(row.removability === "easily-removable" && started
      ? ["disarm-or-grab" as const]
      : []),
    ...(row.indestructible
      ? []
      : ["disabling-damage" as const, "destroyed" as const]),
  ];
}

const SELECT_CLASS =
  "border-input bg-background h-9 rounded-md border px-3 text-sm";

export function EncounterDevicePanel({
  encounter,
  user,
}: {
  encounter: EncounterDocument;
  user: User;
}) {
  const [participantId, setParticipant] = useState("");
  const [listing, setListing] = useState<{
    version: number;
    devices: DeviceRow[];
  }>();
  const [selections, setSelections] = useState(
    new Map<string, DeviceOperation | "">(),
  );
  const [borrowers, setBorrowers] = useState(new Map<string, string>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const participants = Object.values(encounter.state.participants).filter(
    (participant) =>
      participant.kind !== "object" &&
      participant.characterId &&
      encounter.session?.participants[participant.id],
  );
  const endpoint =
    "/api/encounters/" + encodeURIComponent(encounter.id) + "/devices";

  async function headers() {
    return { Authorization: "Bearer " + (await user.getIdToken()) };
  }

  async function request(url: string, init: RequestInit) {
    const response = await fetch(url, { cache: "no-store", ...init });
    const payload = await response.json();
    if (!response.ok)
      throw Object.assign(
        new Error(payload.message || "Falha ao consultar o Device."),
        { status: response.status },
      );
    return payload;
  }

  async function load(id: string) {
    const payload = await request(
      endpoint + "?" + new URLSearchParams({ participantId: id }),
      { headers: await headers() },
    );
    setListing({ version: payload.version, devices: payload.devices });
    setSelections(new Map());
    setBorrowers(new Map());
  }

  async function select(id: string) {
    setParticipant(id);
    setListing(undefined);
    setNotice(undefined);
    setError(undefined);
    if (!id) return;
    setBusy(true);
    try {
      await load(id);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Falha ao consultar os Devices.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit(assetId: string) {
    const operation = selections.get(assetId);
    if (!participantId || !operation || !listing) return;
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await request(endpoint, {
        method: "POST",
        headers: { ...(await headers()), "Content-Type": "application/json" },
        body: JSON.stringify({
          participantId,
          assetId,
          operation,
          expectedVersion: listing.version,
        }),
      });
      setNotice("Resultado de Device registrado.");
      await load(participantId);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Falha ao registrar o resultado.",
      );
      if (cause instanceof Error && "status" in cause && cause.status === 409) {
        setListing(undefined);
        setSelections(new Map());
        try {
          await load(participantId);
        } catch {
          // Keep the rejection visible; reselect the participant to try loading again.
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function manageLoan(device: DeviceRow) {
    const borrowerId = borrowers.get(device.id);
    if (!listing || !participantId || (!device.loanBorrowerId && !borrowerId) || busy) return;
    setBusy(true);
    setNotice(undefined);
    setError(undefined);
    try {
      await request("/api/encounters/" + encodeURIComponent(encounter.id) + "/events", {
        method: "POST",
        headers: { ...(await headers()), "Content-Type": "application/json", "x-midnight-command-id": crypto.randomUUID() },
        body: JSON.stringify({ event: {
          type: "manage-device-protection-loan", participantId, assetId: device.id, expectedVersion: listing.version,
          ...(device.loanBorrowerId ? { operation: "return" } : { operation: "lend", borrowerId }),
        } }),
      });
      setNotice(device.loanBorrowerId ? "Empréstimo encerrado." : "Device emprestado até o fim da cena.");
      await load(participantId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível registrar o empréstimo.");
      if (cause instanceof Error && "status" in cause && cause.status === 409) {
        setListing(undefined);
        await load(participantId).catch(() => undefined);
      }
    } finally { setBusy(false); }
  }

  return (
    <details className="rounded-md border p-4">
      <summary className="cursor-pointer font-medium">
        Devices do encontro
      </summary>
      <p className="my-2 text-sm text-muted-foreground">
        Registre somente resultados já adjudicados. Isso não altera a ficha ou o
        custo dos poderes.
      </p>
      <label className="flex flex-wrap items-center gap-2">
        Participante
        <NativeSelect
          className={SELECT_CLASS}
          value={participantId}
          disabled={busy}
          onChange={(event) => void select(event.target.value)}
        >
          <option value="">Selecione um participante</option>
          {participants.map((participant) => (
            <option key={participant.id} value={participant.id}>
              {participant.label}
            </option>
          ))}
        </NativeSelect>
      </label>
      {busy && (
        <p role="status" className="mt-2 text-sm">
          Processando…
        </p>
      )}
      {notice && (
        <p role="status" className="mt-2 text-sm">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {listing?.devices.length === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          Não há Devices válidos vinculados.
        </p>
      )}
      {listing?.devices.map((device) => (
        <fieldset
          key={device.id}
          className="mt-3 flex flex-wrap items-center gap-2 rounded border p-2"
        >
          <legend className="px-1 text-sm font-medium">
            {device.name} · {CONDITIONS[device.condition]}
          </legend>
          <NativeSelect
            aria-label={"Resultado para " + device.name}
            className={SELECT_CLASS}
            disabled={busy}
            value={selections.get(device.id) ?? ""}
            onChange={(event) =>
              setSelections((previous) =>
                new Map(previous).set(
                  device.id,
                  event.target.value as DeviceOperation | "",
                ),
              )
            }
          >
            <option value="">Selecione o resultado</option>
            {getDeviceAdjudicationOptions(device, encounter.state.started).map(
              (operation) => (
                <option key={operation} value={operation}>
                  {ACTIONS[operation]}
                </option>
              ),
            )}
          </NativeSelect>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy || !selections.get(device.id)}
            onClick={() => void submit(device.id)}
          >
            Registrar
          </Button>
          {(device.loanBorrowerId || (device.loanEligible && device.condition === "intact")) && (
            <div className="flex basis-full flex-wrap items-center gap-2 border-t pt-2">
              {device.loanBorrowerId
                ? <span className="text-sm">Emprestado: {participants.find(({ id }) => id === device.loanBorrowerId)?.label ?? "outra ficha"}</span>
                : <NativeSelect aria-label={"Emprestar " + device.name + " a"} disabled={busy}
                  value={borrowers.get(device.id) ?? ""} onChange={(event) => {
                    const id = event.target.value;
                    setBorrowers((previous) => new Map(previous).set(device.id, id));
                  }}>
                    <option value="">Emprestar a outra ficha</option>
                    {participants.filter((row) => row.id !== participantId && row.position && !row.npcCampaignId).map((row) =>
                      <option key={row.id} value={row.id}>{row.label}</option>)}
                  </NativeSelect>}
              <Button type="button" variant="outline" size="sm" disabled={busy || (!device.loanBorrowerId && !borrowers.get(device.id))}
                onClick={() => void manageLoan(device)}>{device.loanBorrowerId ? "Encerrar empréstimo" : "Autorizar até o fim da cena"}</Button>
            </div>
          )}
        </fieldset>
      ))}
    </details>
  );
}
