"use client";

import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { memo, useId, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  ActionType,
  DurationType,
  Effect,
  EffectOptions,
  RangeType,
} from "../types";
import { FormInput } from "@/components/ui/form-input";
import { ACTION_LABELS, DURATION_LABELS, RANGE_LABELS } from "@/lib/powers";
import EffectSpecificOptions from "../effect-specific-options";
import { Settings2, SlidersHorizontal } from "lucide-react";
import { EFFECT_OPTIONS_REGISTRY } from "../effect-options/registry";
import {
  encounterReactionTriggerCatalog,
  REACTION_TRIGGER_KINDS,
} from "@/modules/encounter-state";
import type { ReactionTriggerDefinition } from "../../domain/types";

interface QuickEffectOptionsProps {
  effect: Effect;
  options: EffectOptions;
  effectiveAction?: ActionType;
  rank: number;
  onUpdate: (opts: EffectOptions) => void;
  extraConditionCount?: number;
  maxAfflictionDegree?: number;
}

function EffectSettingsDialog({
  button,
  title,
  effectName,
  children,
}: {
  button: ReactNode;
  title: string;
  effectName: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="toolbar"
          className="h-auto min-h-11 w-full justify-start whitespace-normal text-left"
        >
          {button}
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[calc(100dvh-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
      >
        <DialogHeader className="shrink-0 border-b px-4 py-3 text-left sm:px-5">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{effectName}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 min-w-0 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {children}
        </div>
        <DialogFooter className="shrink-0 border-t px-4 py-2">
          <Button type="button" size="toolbar" onClick={() => setOpen(false)}>
            Concluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const QuickEffectOptions = memo(
  ({
    effect,
    options,
    effectiveAction: providedEffectiveAction,
    rank,
    onUpdate,
    extraConditionCount = 0,
    maxAfflictionDegree = 3,
  }: QuickEffectOptionsProps) => {
    const prefix = useId();
    const hasSpecificOptions = Boolean(
      EFFECT_OPTIONS_REGISTRY[effect.id]?.component,
    );
    const effectiveAction =
      providedEffectiveAction ?? options.action ?? effect.action;
    const controls = [
      {
        key: "action",
        label: "Ação",
        value: options.action || effect.action,
        values: ACTION_LABELS,
      },
      {
        key: "range",
        label: "Alcance",
        value: options.range || effect.range,
        values: RANGE_LABELS,
      },
      {
        key: "duration",
        label: "Duração",
        value: options.duration || effect.duration,
        values: DURATION_LABELS,
      },
    ] as const;

    return (
      <div className="space-y-2">
        <EffectSettingsDialog
          button={
            <>
              <Settings2 aria-hidden="true" /> Configuração do efeito
            </>
          }
          title="Configuração do efeito"
          effectName={effect.name}
        >
          <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
            <div className="min-w-0 space-y-2">
              <Label htmlFor={prefix + "-name"}>Nome do efeito</Label>
              <FormInput
                id={prefix + "-name"}
                variant="default"
                placeholder={effect.name}
                value={options.customName || ""}
                className="h-11 text-base sm:text-sm"
                onChange={(event) =>
                  onUpdate({ ...options, customName: event.target.value })
                }
              />
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor={prefix + "-rank"}>Graduação</Label>
              <FormInput
                id={prefix + "-rank"}
                variant="default"
                type="number"
                min={0}
                value={options.rank === 0 ? "" : (options.rank ?? rank)}
                disabled={options.enhancedTraitRows !== undefined}
                className="h-11 text-base sm:text-sm"
                onChange={(event) =>
                  onUpdate({
                    ...options,
                    rank:
                      event.target.value === ""
                        ? 0
                        : parseInt(event.target.value),
                  })
                }
              />
              {options.enhancedTraitRows !== undefined && <p className="text-xs text-muted-foreground">
                Total dos aumentos. Edite cada graduação em Configurações específicas.
              </p>}
            </div>
            <div className="grid min-w-0 gap-3 sm:col-span-2 sm:grid-cols-3">
              {controls.map(({ key, label, value, values }) => (
                <div key={key} className="min-w-0 space-y-2">
                  <Label htmlFor={prefix + key}>{label}</Label>
                  <NativeSelect
                    id={prefix + key}
                    value={value}
                    className="h-11 w-full text-base sm:text-sm"
                    onChange={(event) =>
                      onUpdate({
                        ...options,
                        [key]: event.target.value as
                          | ActionType
                          | RangeType
                          | DurationType,
                      })
                    }
                  >
                    {Object.entries(values).map(([code, text]) => (
                      <option key={code} value={code}>
                        {text}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              ))}
            </div>
            {effectiveAction === "reacao" && (
              <div className="min-w-0 sm:col-span-2">
                <ReactionTriggerFields
                  trigger={options.reactionTrigger}
                  onChange={(reactionTrigger) =>
                    onUpdate({ ...options, reactionTrigger })
                  }
                />
              </div>
            )}
            <div className="min-w-0 space-y-2 sm:col-span-2">
              <Label htmlFor={prefix + "-description"}>
                Descrição narrativa
              </Label>
              <Textarea
                id={prefix + "-description"}
                value={(options.description as string) || ""}
                placeholder="Descreva como o efeito aparece na história."
                className="min-h-20 text-base sm:text-sm"
                onChange={(event) =>
                  onUpdate({ ...options, description: event.target.value })
                }
              />
            </div>
          </div>
        </EffectSettingsDialog>
        {hasSpecificOptions && (
          <EffectSettingsDialog
            button={
              <>
                <SlidersHorizontal aria-hidden="true" /> Configurações
                específicas
              </>
            }
            title="Configurações específicas"
            effectName={effect.name}
          >
            <EffectSpecificOptions
              effectId={effect.id}
              options={options}
              rank={options.rank ?? rank}
              onChange={onUpdate}
              extraConditionCount={extraConditionCount}
              maxAfflictionDegree={maxAfflictionDegree}
            />
          </EffectSettingsDialog>
        )}
      </div>
    );
  },
);

QuickEffectOptions.displayName = "QuickEffectOptions";
interface ReactionTriggerFieldsProps {
  trigger?: ReactionTriggerDefinition;
  onChange: (trigger: ReactionTriggerDefinition) => void;
}

const getTriggerSelectValue = (
  trigger: ReactionTriggerDefinition | undefined,
): string => {
  if (!trigger) return "";
  return Object.prototype.hasOwnProperty.call(
    encounterReactionTriggerCatalog,
    trigger.kind,
  )
    ? trigger.kind
    : "custom";
};

export const ReactionTriggerFields = memo(
  ({ trigger, onChange }: ReactionTriggerFieldsProps) => {
    const prefix = useId();
    const selectValue = getTriggerSelectValue(trigger);
    const isCustom = selectValue === "custom";

    return (
      <div className="space-y-4 rounded-md border bg-muted/30 p-3">
        <div className="space-y-1.5">
          <h5 className="text-sm font-semibold">Gatilho da Reação</h5>
          <p className="text-sm text-muted-foreground">
            A reação acontece automaticamente quando esta circunstância ocorre,
            mesmo fora do turno do personagem.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={prefix + "-kind"}>Tipo de ocorrência</Label>
            <NativeSelect
              id={prefix + "-kind"}
              value={selectValue}
              onChange={(event) => {
                if (event.target.value === "custom") {
                  onChange({
                    kind: isCustom ? (trigger?.kind ?? "") : "",
                    description: trigger?.description ?? "",
                  });
                  return;
                }

                const definition =
                  encounterReactionTriggerCatalog[event.target.value];
                if (!definition) return;
                onChange({
                  kind: definition.kind,
                  description: trigger?.description || definition.description,
                });
              }}
              className="h-11 w-full text-base sm:text-sm"
            >
              <option value="">Selecione um gatilho</option>
              {REACTION_TRIGGER_KINDS.map((kind) => {
                const definition = encounterReactionTriggerCatalog[kind];
                return definition ? (
                  <option key={kind} value={kind}>
                    {definition.label}
                  </option>
                ) : null;
              })}
              <option value="custom">Outro evento...</option>
            </NativeSelect>
          </div>

          {isCustom && (
            <div className="space-y-1.5">
              <Label htmlFor={prefix + "-custom"}>
                Identificador do evento
              </Label>
              <FormInput
                id={prefix + "-custom"}
                value={trigger?.kind ?? ""}
                placeholder="Ex: alguém pronuncia o nome"
                onChange={(event) =>
                  onChange({
                    kind: event.target.value,
                    description: trigger?.description ?? "",
                  })
                }
                className="h-11 w-full text-base sm:text-sm"
              />
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={prefix + "-circumstance"}>
            Circunstância específica
          </Label>
          <Textarea
            id={prefix + "-circumstance"}
            value={trigger?.description ?? ""}
            onChange={(event) =>
              onChange({
                kind: trigger?.kind ?? "",
                description: event.target.value,
              })
            }
            placeholder="Descreva exatamente o evento que ativa a reação..."
            className="h-11 w-full text-base sm:text-sm"
          />
        </div>
      </div>
    );
  },
);

ReactionTriggerFields.displayName = "ReactionTriggerFields";
