"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import React, { useState, type FormEvent } from "react";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { listReadyDisarmWeapons } from "@/modules/encounter-session-state/application/disarm-weapon";
import { Button } from "@/components/ui/button";

export function EncounterDisarmAction({
  encounter,
  isApplying,
  onApplyEvent,
  canPlayParticipant = () => true,
  reactionOnly = false,
}: {
  encounter: EncounterDocument;
  isApplying?: boolean;
  reactionOnly?: boolean;
  canPlayParticipant?: (participantId: string) => boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [objectId, setObjectId] = useState("");
  const [weaponId, setWeaponId] = useState("");
  const [weaponObjectId, setWeaponObjectId] = useState("");
  const [heldConfirmed, setHeldConfirmed] = useState(false);
  const [catchOnSuccess, setCatchOnSuccess] = useState(false);
  const { state } = encounter;
  const activeId = state.activeParticipantId;
  const actor = !reactionOnly && activeId && canPlayParticipant(activeId)
    ? state.participants[activeId]
    : undefined;
  const objects = Object.values(state.participants).filter((object) => {
    if (
      object.kind !== "object" ||
      !object.heldByParticipantId ||
      object.heldByParticipantId === activeId ||
      ("objectAttachment" in object && object.objectAttachment === "worn")
    )
      return false;
    const holder = state.participants[object.heldByParticipantId];
    return holder?.kind !== "object" && holder?.characterId !== undefined;
  });
  const selected = objects.find((object) => object.id === objectId);
  const weapons =
    activeId && encounter.session
      ? listReadyDisarmWeapons(encounter.session, activeId)
      : [];
  const weapon = weapons.find(({ id }) => id === weaponId);
  const weaponTokens =
    weapon?.profile.category === "melee"
      ? Object.values(state.participants).filter(
          (item) =>
            item.kind === "object" &&
            item.heldByParticipantId === activeId &&
            item.objectAttachment !== "worn" &&
            item.label.trim().toLocaleLowerCase("pt-BR") ===
              weapon.name.trim().toLocaleLowerCase("pt-BR"),
        )
      : [];
  const weaponToken =
    weaponTokens.find(({ id }) => id === weaponObjectId) ??
    (weaponTokens.length === 1 ? weaponTokens[0] : undefined);
  const pending =
    state.pendingDisarmCounter?.allowedVersion === encounter.version &&
    state.pendingDisarmCounter.round === state.round &&
    canPlayParticipant(state.pendingDisarmCounter.defenderId)
      ? state.pendingDisarmCounter
      : undefined;
  const submit = (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault();
    if (!actor || !selected || !heldConfirmed || isApplying) return;
    if (weaponId && !weapon) return;
    const request = {
      participantId: actor.id,
      expectedVersion: encounter.version,
      objectId: selected.id,
      heldConfirmed: true as const,
    };
    void onApplyEvent(
      weapon
        ? {
            ...request,
            type: "disarm-weapon",
            weaponAssetId: weapon.id,
            ...(weaponToken ? { weaponObjectId: weaponToken.id } : {}),
          }
        : { ...request, type: "disarm-unarmed", catchOnSuccess },
    );
    setHeldConfirmed(false);
  };

  const last = reactionOnly ? undefined : state.lastDisarm;
  const labels = {
    miss: "O ataque errou",
    retained: "O defensor manteve o objeto",
    dropped: "O defensor derrubou o objeto",
    caught: "O atacante pegou o objeto",
  } as const;

  if (!state.started || (!last && !pending && (!actor?.characterId || objects.length === 0))) return null;
  return (
    <section
      className="grid min-w-0 gap-2 rounded-md border p-2"
      aria-label="Desarmar"
    >
      {last && (
        <p aria-live="polite" className="break-words text-sm">
          {last.wasCounter ? "Contradesarme: " : ""}
          {labels[last.outcome]}:{" "}
          {state.participants[last.objectId]?.label ?? last.objectId}.{" "}
          {last.weaponLabel ? last.weaponLabel + ". " : ""}
          {last.wasCounter
            ? ""
            : `Ataque ${last.attackTotal} contra CD ${last.attackDifficulty}.`}
          {last.opposedDamage === undefined
            ? ""
            : " Dano " +
              last.opposedDamage +
              " contra Força " +
              last.opposedStrength +
              "."}
        </p>
      )}
      {pending && (
        <Button
          type="button"
          className="min-h-11 min-w-0 whitespace-normal"
          variant="outline"
          disabled={isApplying}
          onClick={() =>
            void onApplyEvent({
              type: "counter-disarm",
              participantId: pending.defenderId,
              objectId: pending.weaponObjectId,
              heldConfirmed: true,
              expectedVersion: encounter.version,
            })
          }
        >
          Contradesarmar como reação
        </Button>
      )}
      {actor?.characterId && actor.kind !== "object" && objects.length > 0 && (
        <form onSubmit={submit} className="grid min-w-0 gap-2">
          <label className="grid min-w-0 gap-1 text-sm">
            Objeto para desarmar
            <NativeSelect
              value={objectId}
              onChange={(event) => {
                setObjectId(event.target.value);
                setHeldConfirmed(false);
              }}
              className="w-full min-w-0 rounded border bg-background px-2 py-1"
            >
              <option value="">Selecione</option>
              {objects.map((object) => (
                <option key={object.id} value={object.id}>
                  {object.label} (
                  {state.participants[object.heldByParticipantId!]?.label})
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="flex gap-2 text-sm">
            <Checkbox
              checked={heldConfirmed}
              onCheckedChange={(state) => setHeldConfirmed((state === true))}
            />
            Confirmo que está na mão do defensor, não vestido
          </label>
          {weapons.length > 0 && (
            <label className="grid min-w-0 gap-1 text-sm">
              Como desarmar
              <NativeSelect
                value={weaponId}
                onChange={(event) => setWeaponId(event.target.value)}
                className="w-full min-w-0 rounded border bg-background px-2 py-1"
              >
                <option value="">Sem arma</option>
                {weapons.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
          )}
          {weapon?.profile.category === "melee" && weaponTokens.length > 1 && (
            <label className="grid min-w-0 gap-1 text-sm">
              Arma na mão no mapa
              <NativeSelect
                value={weaponObjectId}
                onChange={(event) => setWeaponObjectId(event.target.value)}
                className="w-full min-w-0 rounded border bg-background px-2 py-1"
              >
                <option value="">Selecione</option>
                {weaponTokens.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.label} · {item.id}
                  </option>
                ))}
              </NativeSelect>
            </label>
          )}
          {weapon?.profile.category === "melee" &&
            weaponTokens.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Sem Desarme Aprimorado, coloque a arma no mapa como objeto
                empunhado com o mesmo nome.
              </p>
            )}
          {!weapon && (
            <label className="flex gap-2 text-sm">
              <Checkbox
                checked={catchOnSuccess}
                onCheckedChange={(state) => setCatchOnSuccess((state === true))}
              />
              Pegar se o desarme for bem-sucedido (ação livre)
            </label>
          )}
          <Button
            type="submit"
            size="sm"
            className="min-h-11 min-w-0 whitespace-normal"
            disabled={
              !selected ||
              !heldConfirmed ||
              !!(weaponId && !weapon) ||
              isApplying
            }
          >
            {weapon ? "Desarmar com arma" : "Desarmar sem arma"} (ação padrão)
          </Button>
        </form>
      )}
    </section>
  );
}
