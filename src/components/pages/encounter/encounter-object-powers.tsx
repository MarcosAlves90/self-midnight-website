"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getEncounterParticipantUserId, isCreatedObjectParticipant, type EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterObjectPowerOptions } from "@/modules/encounter-session-state/application/object-power-profile";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const materials = {
  paper: "Papel", soil: "Terra", glass: "Vidro", ice: "Gelo", rope: "Corda", wood: "Madeira",
  stone: "Pedra", iron: "Ferro", "reinforced-concrete": "Concreto armado", steel: "Aço", titanium: "Titânio",
} as const;
type Material = keyof typeof materials;

const translations = { criar: "Criar", "mover-objeto": "Mover Objeto", transformacao: "Transformação" } as const;
const control = "min-h-10 min-w-0 w-full rounded-md border bg-background px-2 text-sm";
const integer = (raw: string): number | undefined => {
  if (!/^-?\d+$/.test(raw.trim())) return undefined;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
};

interface Props {
  encounter: EncounterDocument;
  userId: string;
  isAdmin: boolean;
  isApplying: boolean;
  onLoad?: () => Promise<EncounterObjectPowerOptions>;
  fixedTargetId?: string;
  scopedParticipantId?: string;
  onApply: (event: EncounterEventCommand) => Promise<void>;
}

export function EncounterObjectPowers({ encounter, userId, isAdmin, isApplying, onLoad, fixedTargetId, scopedParticipantId, onApply }: Props) {
  const [options, setOptions] = useState<EncounterObjectPowerOptions>();
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState("");
  const [powerId, setPower] = useState("");
  const [targetId, setTarget] = useState("");
  const [material, setMaterial] = useState<Material | "">("");
  const [label, setLabel] = useState("");
  const [volume, setVolume] = useState("");
  const [x, setX] = useState("");
  const [y, setY] = useState("");
  const [mass, setMass] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const { state, session, status, version } = encounter;
  const id = state.activeParticipantId;
  const actor = id ? state.participants[id] : undefined;
  if (!state.started || status !== "active" || !id || !actor?.characterId || !session) return null;
  const scoped = scopedParticipantId !== undefined && encounter.tabletop && scopedParticipantId === id;
  const isGm = scopedParticipantId === undefined && isAdmin && encounter.adminId === userId;
  const enabled = !isApplying && !state.interposeWindow;
  const standard = (state.actionsByParticipant[id]?.standard ?? 0) > 0;
  const effects = (state.sustainedObjectEffects ?? []).filter((effect) =>
    effect.actorId === id && !!state.participants[effect.objectId] && !!session.participants[effect.objectId]);
  if (scopedParticipantId !== undefined && !scoped) return null;
  if (!isGm && ((!scoped && getEncounterParticipantUserId(actor) !== userId) || effects.length === 0)) return null;
  const fresh = options?.actorId === id && options.version === version;
  const powers = fresh ? options.powers.filter((row) => !fixedTargetId || row.effectId === "mover-objeto") : [];
  const power = powers.find((row) => row.powerId === powerId);
  const isCreate = power?.effectId === "criar";
  const isTransform = power?.effectId === "transformacao";
  const isMove = power?.effectId === "mover-objeto";
  const objects = Object.values(state.participants).filter((row) =>
    row.kind === "object" && row.heldByParticipantId === undefined &&
    session.participants[row.id]?.kind === "object" &&
    session.participants[row.id].objectDamageState?.structuralState !== "destroyed");
  const candidates = isTransform ? objects.filter((row) =>
    !state.sustainedObjectEffects?.some((effect) => effect.objectId === row.id) &&
    !!session.participants[row.id].objectProfile) : objects;
  const selected = candidates.find((row) => row.id === (fixedTargetId ?? targetId));
  const original = selected ? session.participants[selected.id].objectProfile?.material : undefined;
  const dx = integer(x);
  const dy = integer(y);
  const volumeRank = integer(volume);
  const massRank = integer(mass);
  const destination = dx === undefined || dy === undefined ? undefined : { x: dx, y: dy };
  const measured = selected?.objectMassRank !== undefined && !!selected.position;
  const runnable = enabled && standard && power && (
    (isCreate && label.trim() && material && destination && volumeRank !== undefined && volumeRank <= power.rank) ||
    (isTransform && measured && original && material && material !== original && (power.transformCost === 5 || confirmed)) ||
    (isMove && measured && destination)
  );
  const load = async () => {
    if (!onLoad || loading) return;
    setLoading(true);
    setFailure("");
    try {
      setOptions(await onLoad());
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Não foi possível buscar os poderes.");
    } finally {
      setLoading(false);
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!runnable || !power) return;
    const common = { participantId: id, powerId: power.powerId, expectedVersion: version };
    if (isCreate && material && destination && volumeRank !== undefined) {
      void onApply({ ...common, type: "basic-create-object", label: label.trim(), material, volumeRank, destination });
    } else if (isTransform && selected && original && material) {
      void onApply({ ...common, type: "basic-transform-object", targetId: selected.id, material,
        ...(power.transformCost === 2 && confirmed ? { confirmedPair: { from: original, to: material } } : {}),
      });
    } else if (isMove && selected && destination) {
      void onApply({ ...common, type: "basic-move-object", targetId: selected.id, destination });
    }
  };

  return (
    <details open={fixedTargetId ? true : undefined} className="min-w-0 rounded-md border bg-background p-3" onToggle={(event) => {
      if (event.currentTarget.open && !fresh && isGm) void load();
    }}>
      <summary className="cursor-pointer text-sm font-medium">Poderes sobre objetos</summary>
      <div className="mt-3 space-y-3">
        {!fixedTargetId && effects.length > 0 && (
          <ul className="divide-y rounded-md border" aria-label="Objetos sustentados">
            {effects.map((effect) => {
              const damaged = session.participants[effect.objectId].objectDamageState?.structuralState;
              return (
                <li key={effect.objectId} className="flex flex-wrap items-center justify-between gap-2 p-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">{state.participants[effect.objectId].label}</p>
                    <p className="text-xs text-muted-foreground">{effect.maintainedRound === state.round
                      ? "Mantido nesta rodada"
                      : "Mantenha antes de encerrar o turno"}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={!enabled || effect.maintainedRound === state.round}
                      onClick={() => void onApply({ type: "maintain-object-effect", participantId: id,
                        powerId: effect.powerId, targetId: effect.objectId, expectedVersion: version })}>
                      Manter
                    </Button>
                    {effect.kind === "created" && damaged && damaged !== "intact" && (
                      <Button type="button" variant="outline" size="sm" disabled={!enabled || !standard}
                        onClick={() => void onApply({ type: "recreate-object", participantId: id,
                          powerId: effect.powerId, targetId: effect.objectId, expectedVersion: version })}>
                        Recriar
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {isGm && onLoad && (
          <>
            {failure && <p role="alert" className="break-words text-sm text-destructive">{failure}</p>}
            {!fresh ? (
              <Button type="button" variant="outline" size="sm" disabled={loading || !enabled} onClick={() => void load()}>
                {loading ? "Consultando ficha…" : "Atualizar poderes do turno"}
              </Button>
            ) : powers.length === 0 ? (
              <p className="text-sm text-muted-foreground">{fixedTargetId ? "A ficha ativa não tem o poder Mover Objeto." : "A ficha ativa não tem poderes de objeto deste tipo."}</p>
            ) : (
              <form className="grid min-w-0 gap-3" onSubmit={submit}>
                <label className="grid min-w-0 gap-1 text-sm">
                  Poder da ficha ativa
                  <NativeSelect className={control} value={power?.powerId ?? ""} onChange={(event) => {
                    setPower(event.target.value); setTarget(""); setMaterial(""); setConfirmed(false);
                  }}>
                    <option value="">Selecione</option>
                    {powers.map((row) => <option key={row.powerId} value={row.powerId}>
                      {translations[row.effectId]}: {row.label} · {row.rank}
                    </option>)}
                  </NativeSelect>
                </label>
                {power && (
                  <>
                    {isCreate ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="grid min-w-0 gap-1 text-sm">Nome e forma simples
                          <Input value={label} maxLength={80} onChange={(event) => setLabel(event.target.value)} placeholder="Ex.: bloco de pedra" />
                        </label>
                        <label className="grid min-w-0 gap-1 text-sm">Graduação de volume (até {power.rank})
                          <Input value={volume} onChange={(event) => setVolume(event.target.value)} inputMode="numeric" />
                        </label>
                      </div>
                    ) : (
                      <label className="grid min-w-0 gap-1 text-sm">
                        Objeto desassistido
                        {fixedTargetId ? <span>{selected?.label ?? "Esta peça não está disponível."}</span> : <NativeSelect className={control} value={selected?.id ?? ""} onChange={(event) => { setTarget(event.target.value); setConfirmed(false); setMass(""); }}>
                          <option value="">Selecione</option>
                          {candidates.map((object) => <option key={object.id} value={object.id}>{object.label}</option>)}
                        </NativeSelect>}
                      </label>
                    )}
                    {selected && !isCreate && !isCreatedObjectParticipant(state, selected.id) && (
                      <div className="flex flex-wrap items-end gap-2">
                        <label className="grid min-w-0 flex-1 gap-1 text-sm">Graduação de massa {selected.objectMassRank === undefined ? "" : `· atual: ${selected.objectMassRank}`}
                          <Input value={mass} onChange={(event) => setMass(event.target.value)} inputMode="numeric" />
                        </label>
                        <Button type="button" variant="outline" size="sm" disabled={!enabled || massRank === undefined}
                          onClick={() => {
                            if (massRank !== undefined) void onApply({ type: "confirm-inanimate-object-mass", participantId: selected.id, massRank });
                          }}>
                          Confirmar massa
                        </Button>
                      </div>
                    )}
                    {(isCreate || isTransform) && (
                      <label className="grid min-w-0 gap-1 text-sm">
                        {isTransform ? "Novo material" : "Material confirmado"}
                        <NativeSelect className={control} value={material} onChange={(event) => {
                          const value = event.target.value;
                          setMaterial(Object.hasOwn(materials, value) ? value as Material : "");
                          setConfirmed(false);
                        }}>
                          <option value="">Selecione</option>
                          {Object.entries(materials).filter(([value]) => !isTransform || value !== original).map(([value, name]) =>
                            <option key={value} value={value}>{name}</option>)}
                        </NativeSelect>
                      </label>
                    )}
                    {isTransform && power.transformCost === 2 && original && material && (
                      <label className="flex items-start gap-2 text-sm">
                        <Checkbox className="mt-1" checked={confirmed} onCheckedChange={(state) => setConfirmed((state === true))} />
                        Este par de materiais corresponde ao poder escolhido.
                      </label>
                    )}
                    {(isCreate || isMove) && (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="grid min-w-0 gap-1 text-sm">Destino X (pés)
                          <Input value={x} onChange={(event) => setX(event.target.value)} inputMode="numeric" />
                        </label>
                        <label className="grid min-w-0 gap-1 text-sm">Destino Y (pés)
                          <Input value={y} onChange={(event) => setY(event.target.value)} inputMode="numeric" />
                        </label>
                      </div>
                    )}
                    {selected && !selected.position && <p className="text-sm text-muted-foreground">Posicione o objeto no mapa antes de usar o poder.</p>}
                    <Button type="submit" size="sm" className="justify-self-start" disabled={!runnable}>
                      {translations[power.effectId]} · ação padrão
                    </Button>
                  </>
                )}
              </form>
            )}
          </>
        )}
      </div>
    </details>
  );
}
