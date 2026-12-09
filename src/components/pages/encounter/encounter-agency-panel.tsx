"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import React, { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { getActiveSceneTransformation, type SceneAgencyCommand, type SceneImposedAction } from "@/modules/encounter-session-state/application/execute-scene-agency";
import { getAgencyConditionKind, getImposedActionConditions, getTransformationConditions } from "@/modules/session-state/domain/session-agency";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type Props = {
  encounter: EncounterDocument;
  userId: string;
  isAdministrator: boolean;
  disabled: boolean;
  apply: (command: SceneAgencyCommand) => void | Promise<void>;
};
const actionLabels: Readonly<Record<SceneImposedAction, string>> = {
  defend: "Defender", standard: "Ação padrão adjudicada", move: "Movimento adjudicado", free: "Ação livre adjudicada",
};
const field = "min-h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm";

export function EncounterAgencyPanel({ encounter, userId, isAdministrator, disabled, apply }: Props) {
  const heading = useId();
  const [selected, selectParticipant] = useState("");
  const [source, setSource] = useState("");
  const [controller, setController] = useState("");
  const [action, setAction] = useState<SceneImposedAction>("defend");
  const [formSource, setFormSource] = useState("");
  const [appearance, setAppearance] = useState("");
  const { state, session } = encounter;
  if (!session || !state.started || encounter.status !== "active") return null;
  const gm = isAdministrator && (encounter.tabletop === true || userId === encounter.adminId);
  const eligible = Object.values(state.participants).filter((value) => value.kind !== "object" && !!value.characterId);
  const activeId = state.activeParticipantId ?? "";
  const candidates = eligible.filter(({ id }) =>
    getTransformationConditions(session, id).length > 0 || (id === activeId && getImposedActionConditions(session, id).length > 0));
  if (!candidates.length) return null;
  const subject = candidates.find(({ id }) => id === selected) ??
    candidates.find(({ id }) => id === activeId) ?? candidates[0];
  const participantId = subject.id;
  const controlOptions = participantId === activeId ? getImposedActionConditions(session, participantId) : [];
  const control = controlOptions.find(({ id }) => id === source) ?? (controlOptions.length === 1 ? controlOptions[0] : undefined);
  const controls = control && getAgencyConditionKind(control.conditionId);
  const recordedController = control?.controlAfflictionResistance?.actorId;
  const availableControllers = eligible.filter(({ id }) => id !== participantId);
  const controllerId = recordedController ?? controller;
  const controllerAvailable = availableControllers.some(({ id }) => id === controllerId);
  const transformed = getTransformationConditions(session, participantId);
  const visibleAppearance = getActiveSceneTransformation(state, session, participantId);
  const formCondition = transformed.find(({ id }) => id === (visibleAppearance?.conditionInstanceId ?? formSource)) ??
    (transformed.length === 1 ? transformed[0] : undefined);
  const receipt = state.lastImposedAction;
  return <section aria-labelledby={heading} className="grid min-w-0 gap-3 rounded-lg border bg-card/40 p-3 text-sm">
    <div className="grid gap-1">
      <h2 id={heading} className="font-medium">Controle e transformação</h2>
      {gm && candidates.length > 1 ?
        <label className="grid gap-1">Personagem
          <NativeSelect className={field} value={participantId} onChange={({ target }) => {
            selectParticipant(target.value); setSource(""); setController(""); setFormSource(""); setAppearance("");
          }}>
            {candidates.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </NativeSelect>
        </label> : <p className="break-words text-muted-foreground">{subject.label}</p>}
    </div>
    {!!controlOptions.length && <div className="grid min-w-0 gap-2">
      <p className="text-muted-foreground">{controls === "controlled" || controlOptions.some(({ conditionId }) => getAgencyConditionKind(conditionId) === "controlled")
        ? "Controle: o controlador escolhe as ações deste turno."
        : "Compulsão: uma ação padrão ou de movimento, além das ações livres escolhidas pelo controlador."}</p>
      {gm && <>
        {controlOptions.length > 1 && <label className="grid gap-1">Origem da ação
          <NativeSelect className={field} value={control?.id ?? ""} onChange={({ target }) => { setSource(target.value); setController(""); }}>
            <option value="">Escolha a condição</option>
            {controlOptions.map(({ id, label }, index) => <option key={id} value={id}>{label} · origem {index + 1}</option>)}
          </NativeSelect>
        </label>}
        <div className="grid min-w-0 gap-2 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1">Controlador
            <NativeSelect className={field} value={controllerAvailable ? controllerId : ""} disabled={!!recordedController}
              onChange={({ target }) => setController(target.value)}>
              <option value="">Selecione um personagem</option>
              {availableControllers.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
          <label className="grid min-w-0 gap-1">Ação deste turno
            <NativeSelect className={field} value={action} onChange={({ target }) => {
              const next = Object.keys(actionLabels).find((key) => key === target.value) as SceneImposedAction | undefined;
              if (next) setAction(next);
            }}>
              {Object.entries(actionLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
        </div>
        {action !== "defend" && <p className="text-xs text-muted-foreground">Confirme após resolver na mesa. Isto consome a ação, sem mover o token ou rolar um ataque.</p>}
        <Button type="button" size="sm" className="justify-self-start" disabled={disabled || !controllerAvailable || !control}
          onClick={() => { if (control) void apply({ type: "confirm-imposed-scene-action", participantId,
            conditionInstanceId: control.id, expectedVersion: encounter.version, controllerId, action }); }}>
          Confirmar ação imposta
        </Button>
      </>}
      {receipt?.participantId === participantId && receipt.round === state.round &&
        <p role="status" className="break-words">Confirmada: {actionLabels[receipt.action]} · {state.participants[receipt.controllerId]?.label ?? "Controlador"}.</p>}
    </div>}
    {!!transformed.length && <div className="grid min-w-0 gap-2 border-t pt-2">
      <p className="break-words">{visibleAppearance ? "Aparência temporária: " + visibleAppearance.appearance : "Transformado, sem aparência temporária registrada."}</p>
      {gm && <>
        {!visibleAppearance && transformed.length > 1 && <label className="grid gap-1">Origem da transformação
          <NativeSelect className={field} value={formCondition?.id ?? ""} onChange={({ target }) => setFormSource(target.value)}>
            <option value="">Escolha a condição</option>
            {transformed.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </NativeSelect>
        </label>}
        <label className="grid min-w-0 gap-1">Aparência temporária
          <Input className={field} value={appearance} maxLength={80} onChange={({ target }) => setAppearance(target.value)}
            placeholder="Ex.: estátua de pedra" />
        </label>
        <p className="text-xs text-muted-foreground">Só muda a aparência nesta cena. A ficha e os pontos continuam iguais.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={disabled || !formCondition || !appearance.trim()}
            onClick={() => {
              if (!formCondition) return;
              void apply({ type: "manage-scene-transformation", operation: "show", participantId,
                conditionInstanceId: formCondition.id, expectedVersion: encounter.version, appearance: appearance.trim() });
            }}>Registrar aparência</Button>
          {visibleAppearance && <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() =>
            void apply({ type: "manage-scene-transformation", operation: "end", participantId,
              conditionInstanceId: visibleAppearance.conditionInstanceId, expectedVersion: encounter.version })}>
            Encerrar aparência
          </Button>}
        </div>
      </>}
    </div>}
  </section>;
}
