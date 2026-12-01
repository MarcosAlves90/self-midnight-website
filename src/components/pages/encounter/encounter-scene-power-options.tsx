"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { SceneControlOption } from "@/modules/encounter-session-state/application/scene-control-options";
import type { SummonOrder } from "@/modules/encounter-session-state/application/execute-scene-summon";

const orderLabels = { attack: "Atacar", defend: "Defender", stay: "Aguardar", move: "Mover" } as const;

type Props = {
  option: SceneControlOption;
  actorId: string;
  version: number;
  disabled: boolean;
  onApply: (event: EncounterEventCommand) => void;
};

export function EncounterScenePowerOption({ option, actorId, version, disabled, onApply }: Props) {
  const [choices, setChoices] = useState<readonly string[]>([]);
  const [order, setOrder] = useState<SummonOrder>("defend");
  const [recovered, setRecovered] = useState(false);
  const common = { participantId: actorId, powerId: option.powerId, expectedVersion: version };
  if (option.kind === "environment") return <li className="grid min-w-0 gap-2 px-3 py-2.5">
    <p className="break-words text-sm font-medium">{option.name}</p>
    <p className="text-xs text-muted-foreground">{option.mode} · {option.radius} pés · {option.current ? "Ativo" : "Ação padrão"}</p>
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" disabled={disabled} onClick={() => onApply({
        ...common, type: "manage-scene-environment", operation: option.current ? "maintain" : "activate",
      })}>{option.current ? "Manter ambiente" : "Ativar ambiente"}</Button>
      {option.current && <Button type="button" size="sm" variant="outline" disabled={disabled}
        onClick={() => onApply({ ...common, type: "manage-scene-environment", operation: "end" })}>Encerrar ambiente</Button>}
    </div>
  </li>;

  if (option.kind === "summon") return <li className="grid min-w-0 gap-2 px-3 py-2.5">
    <p className="break-words text-sm font-medium">{option.name}</p>
    <p className="text-xs text-muted-foreground">Capanga do modelo da campanha · {option.current ? "Em cena" : "Fora de cena"}</p>
    {option.current && option.order && Object.hasOwn(orderLabels, option.order) &&
      <p className="text-xs text-muted-foreground">Última ordem: {orderLabels[option.order as SummonOrder]}.</p>}
    {option.canConfirmRecovery ? <>
      <label className="flex items-start gap-2 text-sm"><Checkbox checked={recovered} onCheckedChange={(state) => setRecovered((state === true))} /> O capanga se recuperou completamente.</label>
      <Button type="button" size="sm" disabled={disabled || !recovered} onClick={() =>
        onApply({ ...common, type: "manage-scene-summon", operation: "confirm-recovery", confirmed: true })}>Confirmar recuperação</Button>
    </> : !option.current ? (
      <Button type="button" size="sm" disabled={disabled} onClick={() =>
        onApply({ ...common, type: "manage-scene-summon", operation: "activate" })}>Invocar capanga</Button>
    ) : <>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() =>
          onApply({ ...common, type: "manage-scene-summon", operation: "maintain" })}>Manter invocação</Button>
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() =>
          onApply({ ...common, type: "manage-scene-summon", operation: "end" })}>Dispensar capanga</Button>
      </div>
      <label className="grid min-w-0 gap-1 text-sm">Ordem para o capanga
        <NativeSelect value={order} className="min-h-10 w-full min-w-0 rounded-md border bg-background px-2" onChange={({ target }) => {
          if (target.value === "attack" || target.value === "stay" || target.value === "move") setOrder(target.value);
          else setOrder("defend");
        }}>
          <option value="defend">Defender</option><option value="stay">Aguardar</option>
          <option value="move">Mover</option><option value="attack">Atacar</option>
        </NativeSelect>
      </label>
      <Button type="button" size="sm" disabled={disabled} onClick={() =>
        onApply({ ...common, type: "manage-scene-summon", operation: "order", task: order })}>Dar ordem · ação de movimento</Button>
    </>}
  </li>;

  const cost = option.choices.reduce((total, item) => choices.includes(item.id) ? total + item.cost : total, 0);
  return <li className="grid min-w-0 gap-2 px-3 py-2.5">
    <p className="break-words text-sm font-medium">{option.name}</p>
    {option.current && <p className="break-words text-xs text-muted-foreground">Configuração ativa{option.activeNames?.length ? ": " + option.activeNames.join(", ") : ""}.</p>}
    <p className="text-xs text-muted-foreground">Nova configuração: {cost} de {option.pool} PP selecionados · ação padrão.</p>
    <fieldset className="grid min-w-0 gap-2 rounded-md border p-2 sm:grid-cols-2">
      <legend className="px-1 text-xs font-medium">Aumentos permitidos pelo escopo</legend>
      {option.choices.map((item) => <label key={item.id} className="flex min-w-0 items-start gap-2 text-sm">
        <Checkbox checked={choices.includes(item.id)} onCheckedChange={(state) => {
          const trait = item.id.split(":")[0];
          setChoices((current) => (state === true) ? [...current.filter((key) => key.split(":")[0] !== trait), item.id]
            : current.filter((key) => key !== item.id));
        }} />
        {item.name} · {item.cost} PP
      </label>)}
    </fieldset>
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" disabled={disabled || cost === 0 || cost > option.pool}
        onClick={() => onApply({ ...common, type: "manage-scene-variable", operation: "configure", choices })}>Aplicar configuração</Button>
      {option.current && <>
        <Button type="button" size="sm" variant="outline" disabled={disabled}
          onClick={() => onApply({ ...common, type: "manage-scene-variable", operation: "maintain" })}>Manter configuração</Button>
        <Button type="button" size="sm" variant="outline" disabled={disabled}
          onClick={() => onApply({ ...common, type: "manage-scene-variable", operation: "end" })}>Encerrar configuração</Button>
      </>}
    </div>
  </li>;
}
