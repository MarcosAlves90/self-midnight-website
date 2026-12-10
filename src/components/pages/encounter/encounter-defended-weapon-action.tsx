"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import { getDefendedWeaponWindow } from "@/modules/encounter-state/domain/defended-weapon-window";
import { listReadyDisarmWeapons } from "@/modules/encounter-session-state/application/disarm-weapon";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterDefendedWeaponAction({
  encounter, isApplying, onApply, canPlayParticipant,
}: {
  encounter: EncounterDocument;
  isApplying: boolean;
  canPlayParticipant?: (id: string) => boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [assetId, setAssetId] = useState("");
  const [tokenId, setTokenId] = useState("");
  const submitting = useRef(false);
  const { state, session } = encounter;
  const defenderId = state.defendedWeaponWindow?.defenderId;
  const canRespond = (id: string) => canPlayParticipant?.(id) ?? !encounter.tabletop;
  const pending = defenderId && canRespond(defenderId) ? getDefendedWeaponWindow(state, defenderId, encounter.version) : undefined;
  const receipt = state.lastWeaponDefenseReaction;
  const last = receipt?.round === state.round && canRespond(receipt.defenderId) ? receipt : undefined;
  if (!session || encounter.status !== "active" || (!pending && !last)) return null;
  const assets = pending ? listReadyDisarmWeapons(session, pending.defenderId).filter(
    ({ profile }) => profile.category === "melee",
  ) : [];
  const selected = assets.find(({ id }) => id === assetId);
  const tokens = !selected || !pending ? [] : Object.values(state.participants).filter(
    (row) => row.kind === "object" && row.heldByParticipantId === pending.defenderId && row.objectAttachment !== "worn" &&
      row.label.trim().toLocaleLowerCase("pt-BR") === selected.name.trim().toLocaleLowerCase("pt-BR"),
  );
  const token = tokens.find(({ id }) => id === tokenId) ?? (tokens.length === 1 ? tokens[0] : undefined);
  const labels: Record<string, string> = {
    miss: "A reação errou.", retained: "O adversário manteve a arma.", dropped: "O adversário largou a arma.",
    caught: "O defensor tomou a arma.", resisted: "A arma resistiu.", damaged: "A arma sofreu Dano.",
    broken: "A arma quebrou.", destroyed: "A arma foi destruída.",
  };
  const react = async (kind: "bind" | "break") => {
    if (!pending?.options.includes(kind) || isApplying || submitting.current) return;
    if (kind === "bind" && tokens.length > 1 && !token) return;
    const command = { type: "weapon-defense-reaction", defenderId: pending.defenderId,
      expectedVersion: encounter.version } as const;
    submitting.current = true;
    try {
      if (kind === "break") await onApply({ ...command, kind });
      else await onApply({ ...command, kind,
        ...(selected ? { weaponAssetId: selected.id } : {}),
        ...(token ? { weaponObjectId: token.id } : {}),
      });
    } finally {
      submitting.current = false;
    }
  };
  return (
    <section className="grid min-w-0 gap-2 rounded-md border p-2" aria-label="Reação após Defender">
      <p className="text-sm font-medium">Reação após Defender</p>
      {last && <p role="status" className="break-words text-sm">{labels[last.outcome] ?? "Reação resolvida."}</p>}
      {pending && (
        <>
          <p className="break-words text-xs text-muted-foreground">
            A defesa bloqueou o ataque de {state.participants[pending.objectId]?.label ?? "uma arma"}.
          </p>
          {assets.length > 0 && pending.options.includes("bind") && (
            <label className="grid min-w-0 gap-1 text-sm">
              Como travar
              <NativeSelect className="min-h-10 w-full min-w-0 rounded-md border bg-background px-2"
                value={selected?.id ?? ""} onChange={(event) => { setAssetId(event.target.value); setTokenId(""); }}>
                <option value="">Desarmado</option>
                {assets.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </NativeSelect>
            </label>
          )}
          {tokens.length > 1 && (
            <label className="grid min-w-0 gap-1 text-sm">
              Arma realmente empunhada
              <NativeSelect className="min-h-10 w-full min-w-0 rounded-md border bg-background px-2"
                value={tokenId} onChange={(event) => setTokenId(event.target.value)}>
                <option value="">Selecione</option>
                {tokens.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </NativeSelect>
            </label>
          )}
          <div className="flex min-w-0 flex-wrap gap-2">
            {pending.options.includes("bind") && (
              <Button type="button" variant="outline" size="sm" disabled={isApplying || (tokens.length > 1 && !token)}
                onClick={() => react("bind")}>Travar Arma</Button>
            )}
            {pending.options.includes("break") && (
              <Button type="button" variant="outline" size="sm" disabled={isApplying}
                onClick={() => react("break")}>Quebrar Arma (desarmado)</Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
