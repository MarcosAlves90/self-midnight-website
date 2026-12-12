import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import { getEncounterParticipantUserId } from "@/modules/encounter-state/domain/participant-identity";
import type { ReadyActionKind } from "@/modules/encounter-state/domain/ready-maneuver";
import { getSessionActionRestriction } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const labels: Record<ReadyActionKind, string> = {
  standard: "Padrão",
  move: "Movimento",
  free: "Livre",
};

export function EncounterReadyAction({
  encounter,
  currentUserId,
  isAdministrator,
  scopedParticipantId,
  isApplying,
  onApply,
}: {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  scopedParticipantId?: string;
  isApplying?: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [kind, setKind] = useState<ReadyActionKind>("standard");
  const [action, setAction] = useState("");
  const [trigger, setTrigger] = useState("");
  const [moveOnMap, setMoveOnMap] = useState(false);
  const [x, setX] = useState("");
  const [y, setY] = useState("");
  const xId = useId();
  const yId = useId();
  const kindId = useId();
  const actionId = useId();
  const triggerId = useId();
  const { state, session } = encounter;
  const activeId = state.activeParticipantId;
  const active = activeId ? state.participants[activeId] : undefined;
  if (!activeId || !session || encounter.status !== "active") return null;
  const isGM = isAdministrator && (encounter.tabletop === true || encounter.adminId === currentUserId);
  const canDeclare =
    !!active?.characterId &&
    (scopedParticipantId === activeId || isGM ||
      (encounter.participantUserIds.includes(currentUserId) &&
        getEncounterParticipantUserId(active) === currentUserId));
  const pending = Object.values(state.participants).filter(
    (participant) => !!participant.readiedAction && (!scopedParticipantId || participant.id === scopedParticipantId),
  );
  const last = state.lastReady?.round === state.round &&
    (!scopedParticipantId || state.lastReady.actorId === scopedParticipantId) ? state.lastReady : null;
  if (!canDeclare && pending.length === 0 && !last) return null;
  const disabled = !!isApplying || !!state.interposeWindow;
  const usesDestination = moveOnMap && kind === "move";
  const destination =
    usesDestination &&
    x.trim() &&
    y.trim() &&
    Number.isSafeInteger(Number(x)) &&
    Number.isSafeInteger(Number(y))
      ? { x: Number(x), y: Number(y) }
      : undefined;
  const declareDisabled =
    disabled ||
    !state.actionsByParticipant[activeId]?.standard ||
    getSessionActionRestriction(session, activeId) === "stunned";
  return (
    <details
      className="min-w-0 rounded-lg border p-3"
      open={pending.length || last ? true : undefined}
    >
      <summary className="cursor-pointer text-sm font-medium">
        Preparar ação
      </summary>
      <div className="mt-2 grid min-w-0 gap-3">
        <p className="text-xs text-muted-foreground">
          Gaste uma ação padrão agora para reagir a uma situação antes do seu
          próximo turno.
        </p>
        {last && (
          <p
            className="rounded-md bg-muted/40 px-2 py-2 text-xs break-words"
            role="status"
          >
            Reação de {state.participants[last.actorId]?.label ?? "personagem"}{" "}
            registrada. A ordem de iniciativa foi atualizada.
          </p>
        )}
        {pending.length > 0 && (
          <ul className="grid min-w-0 gap-2">
            {pending.map((participant) => {
              const ready = participant.readiedAction!;
              return (
                <li
                  key={participant.id}
                  className="grid min-w-0 gap-1.5 rounded-md border p-2 text-xs"
                >
                  <p className="break-words">
                    <strong>{participant.label}</strong> ·{" "}
                    {labels[ready.actionKind]}
                  </p>
                  <p className="break-words">
                    {ready.action}
                    {ready.destination &&
                      ` (X: ${ready.destination.x}, Y: ${ready.destination.y})`}
                  </p>
                  <p className="break-words text-muted-foreground">
                    Quando: {ready.trigger}
                  </p>
                  {isGM && participant.id !== activeId && (
                    <Button
                      className="min-h-11"
                      variant="outline"
                      disabled={
                        disabled ||
                        getSessionActionRestriction(session, participant.id) ===
                          "stunned"
                      }
                      onClick={() =>
                        void onApply({
                          type: "ready-maneuver",
                          actorId: participant.id,
                          activeId,
                          operation: "confirm-adjudicated",
                          expectedVersion: encounter.version,
                        })
                      }
                    >
                      {ready.destination
                        ? "Executar movimento preparado"
                        : "Registrar reação resolvida"}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {canDeclare && !active?.readiedAction && (
          <form
            className="grid min-w-0 gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (
                !declareDisabled &&
                action.trim() &&
                trigger.trim() &&
                (!usesDestination || destination)
              )
                void onApply({
                  type: "ready-maneuver",
                  actorId: activeId,
                  operation: "declare",
                  actionKind: kind,
                  action: action.trim(),
                  trigger: trigger.trim(),
                  ...(destination ? { destination } : {}),
                  expectedVersion: encounter.version,
                }).then(() => {
                  setAction("");
                  setTrigger("");
                });
            }}
          >
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor={kindId}>Tipo de ação</Label>
              <NativeSelect
                className="border-input bg-transparent min-h-11 w-full min-w-0 rounded-md border px-2 text-sm"
                id={kindId}
                value={kind}
                disabled={declareDisabled}
                onChange={(event) =>
                  setKind(event.target.value as ReadyActionKind)
                }
              >
                {Object.entries(labels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {kind === "move" && (
              <div className="grid min-w-0 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  aria-pressed={moveOnMap}
                  disabled={declareDisabled}
                  onClick={() => setMoveOnMap(!moveOnMap)}
                >
                  {moveOnMap ? "Não mover no mapa" : "Mover no mapa ao reagir"}
                </Button>
                {usesDestination && (
                  <div className="grid min-w-0 grid-cols-2 gap-2">
                    <div className="grid min-w-0 gap-1">
                      <Label htmlFor={xId}>Destino X (pés)</Label>
                      <Input
                        id={xId}
                        type="number"
                        className="min-h-11"
                        value={x}
                        disabled={declareDisabled}
                        onChange={(e) => setX(e.target.value)}
                      />
                    </div>
                    <div className="grid min-w-0 gap-1">
                      <Label htmlFor={yId}>Destino Y (pés)</Label>
                      <Input
                        id={yId}
                        type="number"
                        className="min-h-11"
                        value={y}
                        disabled={declareDisabled}
                        onChange={(e) => setY(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor={actionId}>O que você fará?</Label>
              <Input
                id={actionId}
                className="min-h-11"
                maxLength={200}
                value={action}
                disabled={declareDisabled}
                onChange={(event) => setAction(event.target.value)}
              />
            </div>
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor={triggerId}>Quando?</Label>
              <Input
                id={triggerId}
                className="min-h-11"
                maxLength={200}
                value={trigger}
                disabled={declareDisabled}
                onChange={(event) => setTrigger(event.target.value)}
              />
            </div>
            <Button
              className="min-h-11"
              variant="outline"
              disabled={
                declareDisabled ||
                !action.trim() ||
                !trigger.trim() ||
                (usesDestination && !destination)
              }
            >
              Preparar
            </Button>
          </form>
        )}
      </div>
    </details>
  );
}
