"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useState, type Ref } from "react";
import { getRegisteredConstructProfile } from "@/modules/encounter-session-state";
import { getConstructAbilitySemantics } from "@/modules/constructs";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import { canManageEncounter, type EncounterDocument } from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";
import { EncounterGmBadge } from "./encounter-gm-badge";

export interface EncounterConstructLifecycleProps {
  encounter: EncounterDocument;
  panelRef?: Ref<HTMLElement>;
  currentUserId: string;
  isAdministrator: boolean;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
}

interface ConstructLifecycleRow {
  participantId: string;
  participantLabel: string;
  damage: number;
  conditions: readonly string[];
  temporaryModifiers: number;
}

function getConstructRows(
  encounter: EncounterDocument,
): ConstructLifecycleRow[] {
  return Object.entries(encounter.session?.participants ?? {}).flatMap(
    ([participantId, participant]) => {
      if (participant.kind !== "character" || participant.noStamina !== true) {
        return [];
      }
      return [
        {
          participantId,
          participantLabel:
            encounter.state.participants[participantId]?.label ?? participantId,
          damage: participant.damage,
          conditions: participant.conditions.map(
            (condition) => condition.label,
          ),
          temporaryModifiers: participant.temporaryModifiers.length,
        },
      ];
    },
  );
}

const TECHNOLOGY_SUCCESS = {
  skillId: "TECNOLOGIA",
  outcome: "success",
} as const;

export function EncounterConstructLifecycle({
  encounter,
  panelRef,
  currentUserId,
  isAdministrator,
  isApplying = false,
  onApplyEvent,
}: EncounterConstructLifecycleProps) {
  const rows = getConstructRows(encounter);
  const [ownerChoices, setOwnerChoices] = useState<Record<string, string>>({});
  const [orders, setOrders] = useState<Record<string, string>>({});
  const canAssignController = isAdministrator && currentUserId === encounter.adminId;
  const canRepair = canManageEncounter(encounter, currentUserId, isAdministrator);
  if (rows.length === 0) return null;

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-label="Ciclo de vida de Construct"
      className="mt-4 border-t border-slate-800 pt-4"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-200">
        Ciclo de vida de Construct
      </p>
      <p className="mt-1 text-xs text-slate-300/80">
        Constructs não recuperam Dano naturalmente. O administrador registra o
        resultado bem-sucedido de Technology; a console não rola nem calcula o
        reparo.
      </p>
      <div className="mt-3 space-y-3">
        {rows.map((row) => {
          const id = row.participantId;
          const authority = encounter.state.constructAuthorityById?.[id];
          const ownerId = authority?.ownerParticipantId ?? "";
          const owner = encounter.state.participants[ownerId];
          const profile =
            encounter.session &&
            getRegisteredConstructProfile(encounter.session, id);
          const semantics = getConstructAbilitySemantics(profile);
          const order = orders[id] ?? "";
          const canOrder =
            owner?.userId === currentUserId &&
            encounter.state.activeParticipantId === ownerId;
          const history = (encounter.state.constructControlHistory ?? [])
            .filter((entry) => entry.participantId === id)
            .slice(-4);
          const damageHistory = (
            encounter.session?.constructDamageHistory ?? []
          )
            .filter((entry) => entry.participantId === id)
            .slice(-6);
          return (
            <article
              key={row.participantId}
              className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-100">
                    {row.participantLabel}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Dano histórico: {row.damage} · condições persistidas:{" "}
                    {row.conditions.length} · modificadores temporários:{" "}
                    {row.temporaryModifiers}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {row.conditions.join(", ") || "Nenhuma condição persistida"}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-slate-500">
                  {row.participantId}
                </span>
              </div>
              {semantics && (
                <div className="mt-2 space-y-2 text-xs">
                  <p>
                    {semantics.intelligence === "unintelligent"
                      ? "Autômato: segue a ordem literalmente"
                      : semantics.selfAwareness === "non-sentient"
                        ? "Inteligente, sem autoconsciência: interpreta ordens"
                        : "Autoconsciente: interpreta ordens"}
                    {semantics.movement === "immobile" ? " · Não se move sozinho" : ""}
                    {" · "}
                    {owner
                      ? `Controlador: ${owner.label}`
                      : "Sem controlador designado"}
                  </p>
                  {canAssignController && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        void onApplyEvent({
                          type: "set-construct-authority",
                          expectedVersion: encounter.version,
                          participantId: id,
                          ownerParticipantId:
                            (ownerChoices[id] ?? ownerId) || null,
                        });
                      }}
                      className="flex flex-wrap items-end gap-2"
                    >
                      <label className="grid gap-1">
                        <span className="flex flex-wrap items-center gap-2">
                          Autoridade de comando <EncounterGmBadge />
                        </span>
                        <NativeSelect
                          value={ownerChoices[id] ?? ownerId}
                          onChange={(event) =>
                            setOwnerChoices({
                              ...ownerChoices,
                              [id]: event.target.value,
                            })
                          }
                          className="rounded border bg-background p-1"
                        >
                          <option value="">
                            Sem controlador (GM adjudica)
                          </option>
                          {Object.values(encounter.state.participants)
                            .filter(
                              (candidate) =>
                                candidate.id !== id &&
                                candidate.characterId &&
                                candidate.userId &&
                                encounter.participantUserIds.includes(
                                  candidate.userId,
                                ),
                            )
                            .map((candidate) => (
                              <option key={candidate.id} value={candidate.id}>
                                {candidate.label}
                              </option>
                            ))}
                        </NativeSelect>
                      </label>
                      <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        disabled={isApplying}
                      >
                        Salvar autoridade
                      </Button>
                    </form>
                  )}
                  {owner?.userId === currentUserId && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (!canOrder || !order.trim()) return;
                        void onApplyEvent({
                          type: "issue-construct-order",
                          expectedVersion: encounter.version,
                          participantId: id,
                          text: order.trim(),
                        });
                      }}
                      className="flex flex-wrap items-end gap-2"
                    >
                      <label className="grid gap-1">
                        Ordem (ação de movimento)
                        <Input
                          value={order}
                          onChange={(event) =>
                            setOrders({ ...orders, [id]: event.target.value })
                          }
                          maxLength={280}
                          className="rounded border bg-background p-1"
                        />
                      </label>
                      <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        disabled={isApplying || !canOrder || !order.trim()}
                      >
                        Dar ordem
                      </Button>
                    </form>
                  )}
                  {authority?.lastOrder && (
                    <p>Última ordem: {authority.lastOrder.text}</p>
                  )}
                  {history.length > 0 && (
                    <details>
                      <summary>Histórico de controle</summary>
                      <ul>
                        {history.map((entry, index) => (
                          <li key={index}>
                            Rodada {entry.round}:{" "}
                            {entry.kind === "order"
                              ? entry.authority.lastOrder?.text
                              : entry.authority.ownerParticipantId
                                ? `Autoridade: ${encounter.state.participants[entry.authority.ownerParticipantId]?.label ?? entry.authority.ownerParticipantId}`
                                : "Controlador removido"}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )}
              {damageHistory.length > 0 && (
                <details className="mt-2 text-xs">
                  <summary>Histórico de dano e reparo</summary>
                  <ul>
                    {damageHistory.map((entry, index) => (
                      <li key={index}>
                        {entry.kind === "damage"
                          ? "Dano"
                          : entry.kind === "repair"
                            ? "Reparo (Technology)"
                            : "Regeneração"}
                        :{" "}
                        {entry.conditions.join(", ") || "sem condições de Dano"}
                        ; Resistência {entry.toughnessPenalty}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {canRepair && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  disabled={isApplying}
                  onClick={() =>
                    void onApplyEvent({
                      type: "repair-construct",
                      expectedVersion: encounter.version,
                      participantId: row.participantId,
                      check: TECHNOLOGY_SUCCESS,
                      source: "technology-check",
                    })
                  }
                >
                  Reparar Construct (Technology)
                  <EncounterGmBadge />
                </Button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
