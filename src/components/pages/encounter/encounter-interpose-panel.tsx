"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useState } from "react";
import { isLocalMode } from "@/lib/runtime-mode";
import { resolveTabletopGmInterposeSheets } from "@/lib/tabletop-account-client";
import { Button } from "@/components/ui/button";
import { getEncounterParticipantUserId } from "@/modules/encounter-state/domain/participant-identity";
import type { InterposeCommand } from "@/modules/encounter-session-state/application/interpose-damage";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function getInterposePanelAccess(encounter: EncounterDocument, uid: string, isAdministrator: boolean) {
  const { state } = encounter;
  const gm = uid !== "" && isAdministrator && (encounter.tabletop === true || encounter.adminId === uid);
  const current = state.interposeWindow;
  const pending = encounter.status === "active" && current && current.round === state.round &&
    state.activeParticipantId === current.hit.actorId ? current : undefined;
  const eligible = uid && pending ? pending.eligibleIds.filter((id) => {
    const participant = Object.hasOwn(state.participants, id) ? state.participants[id] : undefined;
    return participant?.characterId && participant.kind !== "object" && getEncounterParticipantUserId(participant) === uid;
  }) : [];
  return { gm, pending, eligible };
}

export function EncounterInterposePanel({
  encounter,
  uid,
  isAdministrator,
  apply,
}: {
  encounter: EncounterDocument;
  uid: string;
  isAdministrator: boolean;
  apply: (command: InterposeCommand) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [interposerId, setInterposerId] = useState("");
  const [allyId, setAllyId] = useState("");
  const [movement, setMovement] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const state = encounter.state;
  const { gm, pending, eligible } = getInterposePanelAccess(encounter, uid, isAdministrator);
  const windowId = pending?.id;
  const scope = !isLocalMode && encounter.tabletop && gm && windowId
    ? JSON.stringify([encounter.id, encounter.version, uid, windowId]) : undefined;
  const [scoped, setScoped] = useState<{ scope: string; ids: string[] }>();
  useEffect(() => {
    if (!scope || !windowId) return;
    const controller = new AbortController();
    void resolveTabletopGmInterposeSheets(encounter.id, encounter.version, windowId, controller.signal).then((ids) => {
      if (!controller.signal.aborted) setScoped({ scope, ids });
    }).catch(() => { if (!controller.signal.aborted) setScoped({ scope, ids: [] }); });
    return () => controller.abort();
  }, [encounter.id, encounter.version, scope, windowId]);
  const reactionIds = [...new Set([...eligible, ...(scoped && scoped.scope === scope ? scoped.ids : [])])]
    .filter((id) => pending?.eligibleIds.includes(id));
  const roster = Object.values(state.participants).filter((participant) =>
    Boolean(participant.characterId),
  );
  if (encounter.status !== "active" || (state.interposeWindow && !pending) || (!gm && !eligible.length)) return null;
  async function send(command: InterposeCommand) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apply(command);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível aplicar Interposição.",
      );
    } finally {
      setBusy(false);
    }
  }
  const label = (id: string) => state.participants[id]?.label ?? id;
  return (
    <section
      className="space-y-2 rounded-lg border p-3"
      aria-label="Interposição"
    >
      {pending && (
        <div className="space-y-2">
          <p>
            Interposição: {label(pending.hit.actorId)} acertou{" "}
            {label(pending.hit.targetId)} (ataque {pending.hit.attackTotal}). A
            resistência está pendente.
          </p>
          {reactionIds.map((id) => (
            <Button
              key={id}
              disabled={busy}
              onClick={() =>
                void send({
                  command: "claim",
                  version: encounter.version,
                  windowId: pending.id,
                  interposerId: id,
                })
              }
            >
              Interpor com {label(id)}
            </Button>
          ))}
          {gm && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                void send({
                  command: "finish",
                  version: encounter.version,
                  windowId: pending.id,
                })
              }
            >
              Resolver no alvo original
            </Button>
          )}
        </div>
      )}
      {gm && !pending && (
        <>
          <Button variant="outline" onClick={() => setExpanded(!expanded)}>
            Configurar aliados para Interposição
          </Button>
          {expanded && (
            <div className="space-y-2">
              <p>
                Confirme o aliado e o deslocamento normal do personagem neste
                mapa. Sem um par confirmado, Dano direto não abre janela.
              </p>
              <label className="block">
                Quem pode se interpor
                <NativeSelect
                  value={interposerId}
                  onChange={(event) => setInterposerId(event.target.value)}
                >
                  <option value="">Selecione</option>
                  {roster.map((participant) => (
                    <option key={participant.id} value={participant.id}>
                      {participant.label}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="block">
                Aliado protegido
                <NativeSelect
                  value={allyId}
                  onChange={(event) => setAllyId(event.target.value)}
                >
                  <option value="">Selecione</option>
                  {roster.map((participant) => (
                    <option key={participant.id} value={participant.id}>
                      {participant.label}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="block">
                Deslocamento normal (pés)
                <Input
                  aria-label="Deslocamento normal em pés"
                  type="number"
                  min={1}
                  step={1}
                  value={movement}
                  onChange={(event) => setMovement(Number(event.target.value))}
                />
              </label>
              <Button
                disabled={
                  busy ||
                  !interposerId ||
                  !allyId ||
                  interposerId === allyId ||
                  !Number.isSafeInteger(movement) ||
                  movement < 1
                }
                onClick={() =>
                  void send({
                    command: "configure",
                    version: encounter.version,
                    interposerId,
                    allyId,
                    movementFeet: movement,
                  })
                }
              >
                Confirmar aliados
              </Button>
              {(state.interposeAllies ?? []).map((pair) => (
                <p key={JSON.stringify([pair.interposerId, pair.allyId])}>
                  {label(pair.interposerId)} protege {label(pair.allyId)} (
                  {pair.movementFeet} pés){" "}
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void send({
                        command: "configure",
                        version: encounter.version,
                        interposerId: pair.interposerId,
                        allyId: pair.allyId,
                        movementFeet: null,
                      })
                    }
                  >
                    Remover
                  </Button>
                </p>
              ))}
            </div>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
