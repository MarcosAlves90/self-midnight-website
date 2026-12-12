import { EncounterAreaOriginBoard } from "./encounter-area-origin-board";
import { canPlayEncounterParticipant } from "./encounter-ui";
import { checkDirectDamageRange } from "@/modules/encounter-session-state/application/check-direct-damage-range";
import { isLineOfEffectBlocked, isValidEncounterPosition, type EncounterPosition } from "@/modules/encounter-state";
import type { EncounterPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import { findEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import { getEncounterParticipantUserId } from "@/modules/encounter-state/domain/participant-identity";
import { getSessionActionRestriction } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type GrabCommand = Extract<EncounterEventCommand, { type: "grab-maneuver" }>;
const outcomeLabels = {
  missed: "O ataque errou.",
  holding: "O alvo foi agarrado.",
  resisted: "O alvo resistiu ao agarrão.",
  escaped: "O personagem escapou.",
  stayed: "O personagem continua agarrado.",
  maintained: "O agarrão continua ativo.",
  released: "O alvo foi solto.",
  dragged: "O alvo foi arrastado.",
  "grab-damage-immune": "A Resistência Impenetrável impediu o Dano.",
  "grab-damage-resisted": "O alvo resistiu ao Dano.",
  "grab-damage-applied": "O alvo sofreu Dano.",
  "drag-resisted": "O alvo resistiu. Solte-o para se mover neste turno.",
} as const;

export function canOpenMapGrab(encounter: EncounterDocument, actorId: string, targetId: string) {
  const { state, session } = encounter;
  const actor = state.participants[actorId], target = state.participants[targetId];
  return !!(encounter.status === "active" && state.started && session && state.activeParticipantId === actorId &&
    actor?.characterId && target?.characterId && actorId !== targetId && actor.kind !== "object" && target.kind !== "object" &&
    !state.interposeWindow && !findEncounterGrabHold(state, actorId) && (state.actionsByParticipant[actorId]?.standard ?? 0) > 0 &&
    getSessionActionRestriction(session, actorId) !== "stunned" &&
    isValidEncounterPosition(actor.position) && isValidEncounterPosition(target.position) &&
    checkDirectDamageRange(actor.position, target.position, { range: "close", rank: 0 }).eligible &&
    !isLineOfEffectBlocked(actor.position, target.position, state.lineOfEffectBlockers));
}

export function EncounterGrabAction({
  encounter,
  currentUserId,
  isAdministrator,
  scopedParticipantId,
  isApplying,
  onApply,
  onLoadPowers,
  locked,
}: {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  scopedParticipantId?: string;
  isApplying?: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
  locked?: { actorId: string; targetId: string };
  onLoadPowers?: (actorId?: string) => Promise<EncounterPersonalPowerOptions>;
}) {
  const [selected, setSelected] = useState("");
  const [limbs, setLimbs] = useState<EncounterPersonalPowerOptions>();
  const [limbsError, setLimbsError] = useState<boolean>(false);
  const [loadingLimbs, setLoadingLimbs] = useState(false);
  const [limbsId, setLimbsId] = useState("");
  const [allLimbs, setAllLimbs] = useState(false);
  const [dexterityForActor, setDexterityForActor] = useState<string>();
  const [selectedHolder, setSelectedHolder] = useState("");
  const [skill, setSkill] = useState<"athletics" | "acrobatics">("athletics");
  const [movement, setMovement] = useState<"drag" | "retreat" | null>(null);
  const [boardDestination, setBoardDestination] = useState<{ version: number; point: EncounterPosition }>();
  const [x, setX] = useState("");
  const [y, setY] = useState("");
  const targetLabelId = useId();
  const destinationXId = useId();
  const destinationYId = useId();
  const holderLabelId = useId();
  const skillLabelId = useId();
  const { state, session } = encounter;
  const actorId = state.activeParticipantId;
  const actor = actorId ? state.participants[actorId] : undefined;
  if (
    !actorId ||
    !actor?.characterId ||
    !session ||
    encounter.status !== "active"
  )
    return null;
  const canControl = encounter.tabletop
    ? (scopedParticipantId === actorId || canPlayEncounterParticipant(actor, currentUserId, isAdministrator)) &&
      (!locked || locked.actorId === actorId)
    : (isAdministrator && encounter.adminId === currentUserId) ||
    (encounter.participantUserIds.includes(currentUserId) &&
      getEncounterParticipantUserId(actor) === currentUserId);
  const hold = locked ? undefined : findEncounterGrabHold(state, actorId);
  const holders = locked ? [] : Object.values(state.participants).filter(
    (participant) =>
      findEncounterGrabHold(state, participant.id)?.targetId === actorId,
  );
  const targets = Object.values(state.participants).filter(
    (participant) =>
      participant.id !== actorId &&
      participant.kind !== "object" &&
      !!participant.characterId,
  );
  const target = targets.find((candidate) => candidate.id === (locked?.targetId ?? selected));
  const grabTarget = target?.id ?? "";
  const canBegin = !encounter.tabletop || !!locked;
  const canReachBoundTarget = !locked || (locked.actorId === actorId && canOpenMapGrab(encounter, actorId, locked.targetId));
  if (encounter.tabletop && !locked && !hold && !holders.length) return null;
  const holderId =
    holders.find((candidate) => candidate.id === selectedHolder)?.id ??
    holders[0]?.id;
  const last =
    state.lastGrab?.actorId === actorId && state.lastGrab.round === state.round &&
      (!locked || state.lastGrab.participantId === locked.targetId)
      ? state.lastGrab
      : null;
  if (!canControl && !hold && holders.length === 0 && !last) return null;
  const disabled =
    !!isApplying ||
    !!state.interposeWindow ||
    getSessionActionRestriction(session, actorId) === "stunned";
  const submit = (command: GrabCommand) => {
    if (!disabled) void onApply(command);
  };
  const activeLimbs = limbs?.actorId === actorId && limbs.version === encounter.version ? limbs.extraLimbs ?? [] : [];
  const extraLimbs = activeLimbs.some((option) => option.powerId === limbsId)
    ? { powerId: limbsId, allocation: allLimbs ? "all" as const : "spare" as const } : undefined;
  const loadLimbs = async () => {
    if (!onLoadPowers || loadingLimbs) return;
    setLoadingLimbs(true);
    setLimbsError(false);
    try { setLimbs(await onLoadPowers(actorId)); }
    catch { setLimbsError(true); }
    finally { setLoadingLimbs(false); }
  };
  const commandBase = {
    type: "grab-maneuver",
    actorId,
    expectedVersion: encounter.version,
  } as const;
  const budget = state.actionsByParticipant[actorId];
  const moveDisabled =
    disabled ||
    !budget?.move ||
    getSessionActionRestriction(session, actorId) === "dazed";
  const destination =
    encounter.tabletop ? (boardDestination?.version === encounter.version ? boardDestination.point : undefined) :
    x.trim() &&
    y.trim() &&
    Number.isSafeInteger(Number(x)) &&
    Number.isSafeInteger(Number(y))
      ? { x: Number(x), y: Number(y) }
      : undefined;
  const showMovement = (mode: "drag" | "retreat") => {
    setBoardDestination(undefined);
    setX("");
    setY("");
    setMovement(movement === mode ? null : mode);
  };
  const destinationFields = movement && encounter.tabletop ? (actor.position ? (
    <>
    <p className="text-xs text-muted-foreground">Escolha o destino. A mesa verifica a distância que sua ficha pode percorrer.</p>
    <EncounterAreaOriginBoard purpose="destination" center={actor.position} origin={destination} radiusFeet={0}
      key={JSON.stringify([encounter.id, encounter.version, actorId, movement])}
      pieces={Object.values(state.participants).flatMap(({ id, label, position }) => position ? [{ id, label, position }] : [])}
      disabled={moveDisabled} onSelect={(point) => setBoardDestination({ version: encounter.version, point })}
      isSelectable={(point) => {
        const from = actor.position;
        if (!from || (point.x === from.x && point.y === from.y) || isLineOfEffectBlocked(from, point, state.lineOfEffectBlockers)) return false;
        if (movement !== "drag" || !hold) return true;
        const dragged = state.participants[hold.targetId]?.position;
        if (!isValidEncounterPosition(dragged)) return false;
        const draggedTo = { x: dragged.x + (point.x - from.x), y: dragged.y + (point.y - from.y) };
        return isValidEncounterPosition(draggedTo) && !isLineOfEffectBlocked(dragged, draggedTo, state.lineOfEffectBlockers);
      }} />
    </>
  ) : <p role="status">Posicione esta ficha no mapa para escolher um destino.</p>) : movement && (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="text-xs font-medium">
        {movement === "drag" ? "Destino do arrasto" : "Destino após escapar"}
      </legend>
      <p className="text-xs text-muted-foreground">
        Use as coordenadas do mapa, até 15 pés.
      </p>
      <div className="grid min-w-0 grid-cols-2 gap-2">
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={destinationXId}>X (pés)</Label>
          <Input
            id={destinationXId}
            type="number"
            className="min-h-11 min-w-0"
            value={x}
            onChange={(event) => setX(event.target.value)}
            disabled={moveDisabled}
          />
        </div>
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={destinationYId}>Y (pés)</Label>
          <Input
            id={destinationYId}
            type="number"
            className="min-h-11 min-w-0"
            value={y}
            onChange={(event) => setY(event.target.value)}
            disabled={moveDisabled}
          />
        </div>
      </div>
    </fieldset>
  );
  const selectClass =
    "border-input bg-transparent min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";
  return (
    <details
      className="min-w-0 rounded-lg border p-3"
      open={locked || hold || holderId || last ? true : undefined}
    >
      <summary className="cursor-pointer text-sm font-medium">
        Agarrar e escapar
      </summary>
      <div className="mt-2 grid min-w-0 gap-3">
        {canControl && (canBegin || hold) && onLoadPowers && <details>
          <summary className="cursor-pointer text-xs">Membros Extras</summary>
          <div className="mt-2 grid gap-2">
            <Button type="button" variant="outline" size="sm" disabled={disabled || loadingLimbs}
              onClick={() => void loadLimbs()}>
              {loadingLimbs ? "Consultando…" : "Consultar a ficha"}
            </Button>
            {limbsError && <p role="alert" className="text-xs">Não foi possível consultar os Membros Extras.</p>}
            {limbs?.version === encounter.version && (activeLimbs.length ? <>
              <label className="grid gap-1 text-xs">Poder utilizado
                <NativeSelect value={extraLimbs?.powerId ?? ""} onChange={({ target }) => setLimbsId(target.value)}>
                  <option value="">Não usar Membros Extras</option>
                  {activeLimbs.map(({ powerId, label, rank, distracting }) => <option value={powerId} key={powerId}>
                    {label} · graduação {rank}{distracting ? " · Distração" : ""}
                  </option>)}
                </NativeSelect>
              </label>
              {extraLimbs && <label className="flex gap-2 text-xs">
                <Checkbox checked={allLimbs} onCheckedChange={(state) => setAllLimbs(state === true)} />
                Usar todos os membros em Agarrar para ganhar o bônus de circunstância
              </label>}
            </> : <p className="text-xs">Nenhum Membro Extra disponível automaticamente.</p>)}
          </div>
        </details>}
        {hold && (
          <div className="grid min-w-0 gap-2">
            <p className="text-xs break-words">
              Segurando {state.participants[hold.targetId].label} (
              {hold.degree === 2 ? "amarrado" : "restringido"}).
            </p>
            {canControl && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={disabled || hold.maintainedRound === state.round}
                  onClick={() => submit({ ...commandBase, kind: "maintain" })}
                >
                  Manter
                </Button>
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={disabled}
                  onClick={() => submit({ ...commandBase, kind: "release" })}
                >
                  Soltar
                </Button>
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={
                    disabled ||
                    !budget?.standard ||
                    hold.startedRound === state.round
                  }
                  onClick={() =>
                    submit({
                      ...commandBase,
                      kind: "grab",
                      targetId: hold.targetId,
                      ...(extraLimbs ? { extraLimbs } : {}),
                    })
                  }
                >
                  Apertar agarrão
                </Button>
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={
                    disabled ||
                    !budget?.standard ||
                    hold.startedRound === state.round ||
                    hold.maintainedRound !== state.round
                  }
                  onClick={() => submit({ ...commandBase, kind: "damage" })}
                >
                  Aplicar dano de Força
                </Button>
                {actor.position &&
                  state.participants[hold.targetId].position && (
                    <Button
                      variant="outline"
                      className="min-h-11"
                      disabled={
                        moveDisabled || hold.dragBlockedRound === state.round
                      }
                      aria-expanded={movement === "drag"}
                      onClick={() => showMovement("drag")}
                    >
                      Arrastar
                    </Button>
                  )}
              </div>
            )}
            {canControl && movement === "drag" && (
              <>
                {destinationFields}
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={
                    moveDisabled ||
                    !destination ||
                    hold.dragBlockedRound === state.round
                  }
                  onClick={() => {
                    if (destination)
                      submit({ ...commandBase, kind: "drag", destination });
                  }}
                >
                  Confirmar arrasto
                </Button>
              </>
            )}
          </div>
        )}
        {canControl && canBegin && !hold && (locked || targets.length > 0) && (
          <form
            className="grid min-w-0 gap-2 sm:grid-cols-[1fr_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              if (grabTarget && budget?.standard && canReachBoundTarget)
                submit({
                  ...commandBase,
                  kind: "grab",
                  targetId: grabTarget,
                  ...(extraLimbs ? { extraLimbs } : {}),
                  ...(dexterityForActor === actorId
                    ? { useDexterity: true }
                    : {}),
                });
            }}
          >
            {locked ? <p className="break-words text-sm">{target ? "Alvo: " + target.label : "O alvo saiu da mesa."}{target && !canReachBoundTarget ? " Agarrar indisponível para este alvo." : ""}</p> : (
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor={targetLabelId}>Alvo próximo</Label>
              <NativeSelect
                id={targetLabelId}
                className={selectClass}
                disabled={disabled}
                value={grabTarget}
                onChange={(event) => setSelected(event.target.value)}
              >
                <option value="">Selecione um personagem</option>
                {targets.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </div>)}
            <Button
              type="submit"
              variant="outline"
              className="min-h-11"
              disabled={disabled || !grabTarget || !budget?.standard || !canReachBoundTarget}
            >
              Agarrar
            </Button>
            <label className="flex items-start gap-2 text-xs sm:col-span-2">
              <Checkbox
                className="mt-0.5"
                disabled={disabled}
                checked={dexterityForActor === actorId}
                onCheckedChange={(state) => setDexterityForActor(
                    (state === true) ? actorId : undefined,
                  )
                }
              />
              Usar Destreza para manter o agarrão (requer Finesse de Agarrar)
            </label>
            <details className="sm:col-span-2">
              <summary className="cursor-pointer text-xs text-muted-foreground">
                Com a vantagem Agarrar Rápido
              </summary>
              <p className="my-2 text-xs text-muted-foreground">
                Faça um ataque desarmado. Se acertar, cause Dano e tente agarrar
                sem gastar outra ação.
              </p>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={disabled || !grabTarget || !budget?.standard || !canReachBoundTarget}
                onClick={() => {
                  if (grabTarget && canReachBoundTarget)
                    submit({
                      ...commandBase,
                      kind: "fast-grab",
                      targetId: grabTarget,
                      ...(extraLimbs?.allocation === "spare" ? { extraLimbs } : {}),
                      ...(dexterityForActor === actorId
                        ? { useDexterity: true }
                        : {}),
                    });
                }}
              >
                Atacar e agarrar
              </Button>
            </details>
          </form>
        )}
        {holderId && (
          <div className="grid min-w-0 gap-2">
            <p className="text-xs break-words">
              Agarrado por {holders.map(({ label }) => label).join(", ")}.
            </p>
            {canControl && (
              <>
                {holders.length > 1 && (
                  <div className="grid min-w-0 gap-1.5">
                    <Label htmlFor={holderLabelId}>Escapar de</Label>
                    <NativeSelect
                      id={holderLabelId}
                      className={selectClass}
                      disabled={disabled}
                      value={holderId}
                      onChange={(event) =>
                        setSelectedHolder(event.target.value)
                      }
                    >
                      {holders.map(({ id, label }) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                )}
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor={skillLabelId}>Perícia para escapar</Label>
                  <NativeSelect
                    id={skillLabelId}
                    className={selectClass}
                    disabled={disabled}
                    value={skill}
                    onChange={(event) =>
                      setSkill(
                        event.target.value === "acrobatics"
                          ? "acrobatics"
                          : "athletics",
                      )
                    }
                  >
                    <option value="athletics">Atletismo</option>
                    <option value="acrobatics">Acrobacia</option>
                  </NativeSelect>
                </div>
                {actor.position && holders.length === 1 && (
                  <Button
                    variant="outline"
                    className="min-h-11"
                    disabled={moveDisabled}
                    aria-expanded={movement === "retreat"}
                    onClick={() => showMovement("retreat")}
                  >
                    {movement === "retreat"
                      ? "Não recuar"
                      : "Recuar se escapar"}
                  </Button>
                )}
                {movement === "retreat" && destinationFields}
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={
                    moveDisabled || (movement === "retreat" && !destination)
                  }
                  onClick={() =>
                    submit({
                      ...commandBase,
                      kind: "escape",
                      holderId,
                      skill,
                      ...(movement === "retreat" && destination
                        ? { destination }
                        : {}),
                    })
                  }
                >
                  Escapar
                </Button>
              </>
            )}
          </div>
        )}
        {last && (
          <p className="text-xs" role="status">
            {last.fastDamage ? `${outcomeLabels[last.fastDamage]} ` : null}
            {outcomeLabels[last.outcome]}
          </p>
        )}
      </div>
    </details>
  );
}
