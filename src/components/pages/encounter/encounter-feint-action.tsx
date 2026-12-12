import { canPlayEncounterParticipant } from "./encounter-ui";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { FeintMethod } from "@/modules/encounter-session-state/application/execute-feint";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import { getEncounterParticipantUserId } from "@/modules/encounter-state/domain/participant-identity";
import { getSessionActionRestriction } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterFeintAction({
  encounter,
  currentUserId,
  isAdministrator,
  scopedParticipantId,
  isApplying,
  onApply,
  locked,
}: {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  scopedParticipantId?: string;
  isApplying?: boolean;
  locked?: { actorId: string; targetId: string };
  onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [selected, setSelected] = useState("");
  const [allies, setAllies] = useState<string[]>([]);
  const [methodChoice, setMethodChoice] = useState<{
    actorId: string;
    method: FeintMethod;
  }>();
  const selectId = useId();
  const { session, state } = encounter;
  const actorId = state.activeParticipantId;
  const method =
    methodChoice?.actorId === actorId ? methodChoice.method : "deception";
  const actor = actorId ? state.participants[actorId] : undefined;
  if (
    !actor ||
    !actorId ||
    actor.kind === "object" ||
    encounter.status !== "active" ||
    !session
  )
    return null;
  const canControl = scopedParticipantId === actorId ? !locked || locked.actorId === actorId
    : locked
      ? locked.actorId === actorId && canPlayEncounterParticipant(actor, currentUserId, isAdministrator)
      : (isAdministrator && encounter.adminId === currentUserId) ||
        (encounter.participantUserIds.includes(currentUserId) && getEncounterParticipantUserId(actor) === currentUserId);
  const last = state.lastFeint;
  const showResult = last?.actorId === actorId && last.round === state.round &&
    (!locked || (canControl && last.targetId === locked.targetId));
  if (!canControl && !showResult) return null;

  const targets = Object.values(state.participants).filter(
    (target) =>
      target.id !== actorId &&
      target.kind !== "object" &&
      !!target.characterId &&
      session.participants[target.id]?.kind === "character",
  );
  const requestedTargetId = locked?.targetId ?? selected;
  const target = targets.find(({ id }) => id === requestedTargetId);
  const targetId = target?.id ?? "";
  const canConfirmSetUp =
    isAdministrator && (encounter.tabletop || encounter.adminId === currentUserId);
  const allyCandidates =
    canConfirmSetUp && targetId
      ? targets.filter(({ id }) => id !== targetId)
      : [];
  const selectedAllies = allies.filter((id) =>
    allyCandidates.some((candidate) => candidate.id === id),
  );
  const disabled =
    isApplying ||
    !!state.interposeWindow ||
    (state.actionsByParticipant[actorId]?.standard ?? 0) < 1 ||
    getSessionActionRestriction(session, actorId) === "stunned";
  return (
    <section
      aria-label="Manobra Fintar"
      className="grid min-w-0 gap-2 rounded-lg border p-3"
    >
      <p className="text-sm font-medium">Fintar</p>
      <p className="text-xs text-muted-foreground">
        Gasta uma ação padrão. Se vencer, o alvo fica Vulnerável contra o seu
        próximo ataque, ou contra os aliados escolhidos com Preparar Aliado.
      </p>
      {canControl && actor.characterId && (
        <form
          className="grid min-w-0 gap-2 sm:grid-cols-[1fr_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (!disabled && targetId)
              void onApply({
                type: "feint",
                actorId,
                targetId,
                expectedVersion: encounter.version,
                ...(method === "deception" ? {} : { method }),
                ...(selectedAllies.length
                  ? { setUpAllyIds: selectedAllies }
                  : {}),
              });
          }}
        >
          {locked ? <p className="break-words text-sm">{target ? "Alvo: " + target.label : "O alvo saiu da mesa."}</p> : (
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor={selectId}>Alvo da finta</Label>
            <NativeSelect
              id={selectId}
              value={targetId}
              disabled={disabled}
              onChange={(event) => {
                setSelected(event.target.value);
                setAllies([]);
              }}
              className="border-input bg-transparent min-h-11 w-full min-w-0 rounded-md border px-2 text-sm"
            >
              <option value="">Selecione um personagem</option>
              {targets.map((target) => (
                <option key={target.id} value={target.id}>
                  {target.label}
                </option>
              ))}
            </NativeSelect>
          </div>)}
          <Button
            type="submit"
            variant="outline"
            className="min-h-11"
            disabled={disabled || !targetId}
          >
            Fintar
          </Button>
          {targetId && (
            <details className="min-w-0 rounded-md border p-2 sm:col-span-2">
              <summary className="cursor-pointer text-sm font-medium">
                Usar outra perícia ou movimento
              </summary>
              <div className="mt-2 grid gap-1.5">
                <Label htmlFor={selectId + "-method"}>Método da finta</Label>
                <NativeSelect
                  id={selectId + "-method"}
                  value={method}
                  disabled={disabled}
                  onChange={(event) =>
                    setMethodChoice({
                      actorId,
                      method: event.target.value as FeintMethod,
                    })
                  }
                  className="border-input bg-transparent min-h-11 w-full min-w-0 rounded-md border px-2 text-sm"
                >
                  <option value="deception">Enganação</option>
                  <option value="agile-acrobatics">
                    Acrobacia (Finta Ágil)
                  </option>
                  <option value="agile-ground">
                    Movimento terrestre (Finta Ágil)
                  </option>
                  <option value="agile-flight">Voo ativo (Finta Ágil)</option>
                  <option value="startle">Intimidação (Sobressaltar)</option>
                </NativeSelect>
              </div>
            </details>
          )}
          {targetId && selectedAllies.length === 0 && method !== "startle" && (
            <details className="min-w-0 rounded-md border p-2 sm:col-span-2">
              <summary className="cursor-pointer text-sm font-medium">
                Enganar para Redirecionar
              </summary>
              <p className="mt-2 text-xs text-muted-foreground">
                Só com Redirecionar. Gasta uma ação padrão e prepara a reação se
                esse adversário errar um ataque contra você.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                disabled={disabled}
                onClick={() =>
                  void onApply({
                    type: "feint",
                    actorId,
                    targetId,
                    expectedVersion: encounter.version,
                    redirectTrick: true,
                    ...(method === "deception" ? {} : { method }),
                  })
                }
              >
                Enganar
              </Button>
            </details>
          )}
          {allyCandidates.length > 0 && (
            <details className="min-w-0 rounded-md border p-2 sm:col-span-2">
              <summary className="cursor-pointer text-sm font-medium">
                Preparar Aliado
              </summary>
              <fieldset className="mt-2 grid min-w-0 gap-1" disabled={disabled}>
                <legend className="text-xs text-muted-foreground">
                  Com a vantagem, escolha até um aliado por graduação. Marque
                  apenas quem pode perceber a finta.
                </legend>
                {allyCandidates.map(({ id, label }) => (
                  <label
                    key={id}
                    className="flex min-w-0 items-start gap-2 text-sm"
                  >
                    <Checkbox
                      className="mt-1 shrink-0"
                      checked={selectedAllies.includes(id)}
                      disabled={
                        selectedAllies.length >= 16 &&
                        !selectedAllies.includes(id)
                      }
                      onCheckedChange={(state) => setAllies(
                          (state === true)
                            ? [...selectedAllies, id]
                            : selectedAllies.filter((ally) => ally !== id),
                        )
                      }
                    />
                    <span className="min-w-0 break-words">{label}</span>
                  </label>
                ))}
              </fieldset>
            </details>
          )}
        </form>
      )}
      {showResult && (
        <p className="text-xs" role="status">
          {last.redirectTrick
            ? last.outcome === "success"
              ? "Redirecionar preparado"
              : last.backfired
                ? "Enganar falhou; você ficou Vulnerável contra esse adversário"
                : "Enganar não teve efeito"
            : last.outcome === "success"
              ? "Finta bem-sucedida"
              : last.outcome === "failed"
                ? "Finta resistida"
                : "Finta sem efeito"}
          {last.checkTotal !== undefined && last.resistanceTotal !== undefined
            ? ` (${last.checkTotal} contra ${last.resistanceTotal})`
            : ""}
          .
          {last.setUpAllyIds?.length
            ? " Benefício transferido para " +
              last.setUpAllyIds
                .map((id) => state.participants[id]?.label ?? "aliado")
                .join(", ") +
              "."
            : ""}
        </p>
      )}
    </section>
  );
}
