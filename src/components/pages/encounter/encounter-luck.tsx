"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import type {
  LuckAdventure,
  LuckBinding,
  LuckClientRoll,
} from "@/modules/luck/luck";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

interface View {
  campaigns: { id: string; name: string; current: LuckAdventure | null }[];
  binding: LuckBinding | null;
  active?: boolean;
  roll: LuckClientRoll | null;
}

export function EncounterLuck({
  encounter,
  userId,
  getToken,
  presentDice,
}: {
  encounter: EncounterDocument;
  userId: string;
  getToken: () => Promise<string>;
  presentDice?: (faces: readonly number[]) => void;
}) {
  const [view, setView] = useState<View>();
  const [campaignId, setCampaignId] = useState("");
  const [pl, setPl] = useState("10");
  const [label, setLabel] = useState("");
  const [modifier, setModifier] = useState("0");
  const [difficulty, setDifficulty] = useState("15");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const operation = useRef<{ body: string; id: string } | undefined>(undefined);
  const gm = encounter.adminId === userId;
  const activeId = encounter.state.activeParticipantId;
  const selected = view?.campaigns.find(
    (campaign) => campaign.id === campaignId,
  );
  const roll = view?.roll;
  const activeParticipant = activeId
    ? encounter.state.participants[activeId]
    : undefined;
  const ownsTurn =
    activeParticipant &&
    getEncounterParticipantUserId(activeParticipant) === userId;
  const base = `/api/encounters/${encodeURIComponent(encounter.id)}/luck`;
  const field = "w-full rounded border border-slate-600 bg-slate-950 px-2 py-1";

  async function request<T>(payload?: unknown): Promise<T> {
    const response = await fetch(base, {
      method: payload ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${await getToken()}`,
        ...(payload ? { "Content-Type": "application/json" } : {}),
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    const json = await response.json();
    if (!response.ok)
      throw new Error(json.message ?? "Não foi possível consultar Sorte.");
    return json as T;
  }
  async function refresh() {
    setView(await request<View>());
  }
  async function run(action?: Record<string, unknown>, needsId = false) {
    setBusy(true);
    setError("");
    try {
      if (action) {
        let result: { presentationD20?: number };
        if (needsId) {
          const body = JSON.stringify(action);
          if (operation.current?.body !== body)
            operation.current = { body, id: crypto.randomUUID() };
          result = await request<{ presentationD20?: number }>({ ...action, id: operation.current.id });
          operation.current = undefined;
          if (action.action === "start") setAcknowledged(false);
        } else result = await request<{ presentationD20?: number }>(action);
        if (typeof result.presentationD20 === "number") presentDice?.([result.presentationD20]);
      }
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Falha ao consultar Sorte.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-3 rounded border border-slate-700 p-2">
      <summary className="cursor-pointer font-medium">Sorte · aventura</summary>
      <div className="mt-2 space-y-2 text-xs">
        <p>
          Sorte relança apenas testes abertos pelo GM neste painel. Não gasta
          nem concede Pontos Heroicos.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => void run()}
        >
          Consultar aventura e teste
        </Button>
        {view && !view.binding && (
          <p>Este encontro ainda não está vinculado a uma aventura.</p>
        )}
        {view?.binding && !view.active && (
          <p>
            A aventura vinculada não está ativa. Abrir outro encontro não repõe
            Sorte.
          </p>
        )}
        {gm && view && (
          <div className="space-y-2">
            {view.campaigns.length > 0 ? (
              <label className="block">
                Campanha
                <NativeSelect
                  className={field}
                  value={campaignId}
                  onChange={(event) => {
                    setCampaignId(event.target.value);
                    setAcknowledged(false);
                  }}
                >
                  <option value="">Selecione uma campanha</option>
                  {view.campaigns.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            ) : (
              <p>Nenhuma campanha que você administra disponível.</p>
            )}
            {selected && (
              <>
                {selected.current && (
                  <p>
                    Aventura atual · NP da série{" "}
                    {selected.current.seriesPowerLevel}
                  </p>
                )}
                {selected.current && !view.binding && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run({
                        action: "bind",
                        campaignId: selected.id,
                        adventureId: selected.current!.id,
                      })
                    }
                  >
                    Vincular à aventura atual sem repor Sorte
                  </Button>
                )}
                {!view.binding && (
                  <>
                    <label className="block">
                      NP da série para uma nova aventura
                      <Input
                        className={field}
                        type="number"
                        min="1"
                        max="50"
                        value={pl}
                        onChange={(event) => setPl(event.target.value)}
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <Checkbox
                        checked={acknowledged}
                        onCheckedChange={(state) => setAcknowledged((state === true))
                        }
                      />{" "}
                      É uma nova aventura, não só outro encontro ou sessão.
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy || !acknowledged || !pl}
                      onClick={() =>
                        void run(
                          {
                            action: "start",
                            campaignId: selected.id,
                            expectedAdventureId: selected.current?.id ?? null,
                            seriesPowerLevel: Number(pl),
                          },
                          true,
                        )
                      }
                    >
                      Iniciar nova aventura
                    </Button>
                  </>
                )}
              </>
            )}
            {view.active && activeId && encounter.state.started && (
              <div className="space-y-2">
                <label className="block">
                  Nome do teste{" "}
                  <Input
                    className={field}
                    value={label}
                    maxLength={100}
                    onChange={(event) => setLabel(event.target.value)}
                  />
                </label>
                <label className="block">
                  Bônus (com circunstâncias){" "}
                  <Input
                    className={field}
                    type="number"
                    value={modifier}
                    onChange={(event) => setModifier(event.target.value)}
                  />
                </label>
                <label className="block">
                  CD (não revelada no painel do jogador){" "}
                  <Input
                    className={field}
                    type="number"
                    value={difficulty}
                    onChange={(event) => setDifficulty(event.target.value)}
                  />
                </label>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || !label.trim() || !difficulty || !modifier}
                  onClick={() =>
                    void run(
                      {
                        action: "open",
                        participantId: activeId,
                        label,
                        modifier: Number(modifier),
                        difficulty: Number(difficulty),
                      },
                      true,
                    )
                  }
                >
                  Rolar teste para o personagem do turno
                </Button>
              </div>
            )}
          </div>
        )}
        {roll && (
          <div className="space-y-1" aria-live="polite">
            <p>
              {roll.label}: d20 {roll.initialD20}, total {roll.total}. Sorte
              restante: {roll.remaining}.
            </p>
            {roll.decision ? (
              <p>
                {roll.outcome === "success" ? "Sucesso" : "Falha"} ·{" "}
                {roll.decision === "luck"
                  ? `Sorte: d20 bruto ${roll.rerolledD20}, dado final ${roll.finalD20}`
                  : "Rolagem original mantida"}
                .
              </p>
            ) : ownsTurn && activeId === roll.participantId && view?.active ? (
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => void run({ action: "keep", id: roll.id })}
                >
                  Manter e revelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || !roll.canSpend}
                  onClick={() => void run({ action: "luck", id: roll.id })}
                >
                  Usar Sorte e revelar
                </Button>
              </div>
            ) : (
              <p>Decisão do titular ainda não registrada.</p>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-red-300">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
