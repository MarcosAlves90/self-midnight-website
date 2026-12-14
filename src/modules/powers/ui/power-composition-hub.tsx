"use client";

import { Input } from "@/components/ui/input";
import { memo, useCallback, useId, useMemo, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { pruneBuilderEffect } from "./prune-builder-effect";
import { PowerSummaryHeader } from "./components/summary-header";
import { HubGlobalConfig } from "./components/hub-global-config";
import { EffectSelector, type EffectPickerFocusScopeChange } from "./effect-selector";
import { PowerBuilderProvider } from "./context/PowerBuilderContext";
import { PowerBuilderPreview } from "./power-builder-preview";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import type { ReactNode } from "react";
import {
  Effect,
  EffectOptions,
  Modifier,
  ModifierInstance,
  Power,
} from "./types";
import {
  COMMON_EXTRAS,
  COMMON_FLAWS,
  EFFECT_SPECIFIC_EXTRAS,
  EFFECT_SPECIFIC_FLAWS,
} from "@/lib/powers";
import {
  calculateArrayMemberBudget,
  calculateArrayPurchaseCost,
  isRemovableModifier,
} from "../domain/power-cost";
import { filterModifiers } from "@/modules/powers";
import { uniqueDescriptors } from "../domain/effect-descriptors";
import { HubEffectItem } from "./components/hub-effect-item";
import { useCustomDescriptors } from "@/contexts/CustomDescriptorsContext";

type BuilderStep = "base" | "effects" | "alternatives" | "review";

interface PowerCompositionHubProps {
  hideCover?: boolean;
  equipmentQuote?: number | null;
  onEffectPickerFocusScopeChange?: EffectPickerFocusScopeChange;
  deviceSettings?: ReactNode;
  previewPower: Power;
  name: string;
  onNameChange: (val: string) => void;
  primaryArrangementName: string;
  onPrimaryArrangementNameChange: (val: string) => void;
  selectedEffects: Effect[];
  onToggleEffect: (effect: Effect) => void;
  effectOptions: Record<string, EffectOptions>;
  onUpdateEffectOptions: (id: string, opts: EffectOptions) => void;
  rank: number;
  selectedModifierInstances: ModifierInstance[];
  onAddModifier: (m: Modifier, effectId: string) => void;
  onRemoveModifier: (id: string) => void;
  onUpdateModifierOptions: (id: string, opts: Record<string, unknown>) => void;
  availableExtras: Modifier[];
  availableFlaws: Modifier[];
  selectedDescriptors: string[];
  onDescriptorsChange: (descriptors: string[]) => void;
  onUpdateEffectDescriptors: (effectId: string, values: string[]) => void;
  notes: string;
  onNotesChange: (n: string) => void;
  alternatives: Power[];
  onAddAlternative: () => void;
  onRemoveAlternative: (id: string) => void;
  onUpdateAlternative: (id: string, updates: Partial<Power>) => void;
  onSwapAlternativeWithPrimary: (id: string) => void;
  image?: { url: string; publicId: string };
  onImageChange: (image: { url: string; publicId: string } | undefined) => void;
  pendingImageFile?: File;
  onPendingImageChange: (file: File | undefined) => void;
}

export const PowerCompositionHub = memo(
  ({
    name,
    onNameChange,
    primaryArrangementName,
    onPrimaryArrangementNameChange,
    selectedEffects,
    onToggleEffect,
    effectOptions,
    onUpdateEffectOptions,
    rank,
    selectedModifierInstances,
    onAddModifier,
    onRemoveModifier,
    onUpdateModifierOptions,
    availableExtras,
    availableFlaws,
    selectedDescriptors,
    onDescriptorsChange,
    onUpdateEffectDescriptors,
    notes,
    onNotesChange,
    alternatives,
    onAddAlternative,
    onRemoveAlternative,
    onUpdateAlternative,
    onSwapAlternativeWithPrimary,
    image,
    hideCover,
    equipmentQuote,
    onEffectPickerFocusScopeChange,
    onImageChange,
    pendingImageFile,
    onPendingImageChange,
    deviceSettings,
    previewPower,
  }: PowerCompositionHubProps) => {
    const { customDescriptors } = useCustomDescriptors();
    const [activeStep, setActiveStep] = useState<BuilderStep>("base");
    const arrangementId = useId();
    const panelId = useId();
    const stepScroll = useRef<HTMLDivElement>(null);
    const selectStep = useCallback((next: BuilderStep) => {
      setActiveStep(next);
      if (stepScroll.current) stepScroll.current.scrollTop = 0;
    }, []);
    const [expandedEffectId, setExpandedEffectId] = useState<string | null>(
      null,
    );
    const [expandedAltEffects, setExpandedAltEffects] = useState<
      Record<string, string | null>
    >({});
    const [selectorOpen, setSelectorOpen] = useState(false);
    const [targetGroup, setTargetGroup] = useState<
      "primary" | { alternativeId: string }
    >("primary");

    const basePowerCost = useMemo(() => {
      return calculateArrayMemberBudget(
        selectedEffects,
        selectedModifierInstances,
        effectOptions,
        rank,
      );
    }, [
      selectedEffects,
      selectedModifierInstances,
      effectOptions,
      rank,
    ]);

    const totalCost = useMemo(
      () =>
        calculateArrayPurchaseCost(
          selectedEffects,
          selectedModifierInstances,
          effectOptions,
          rank,
          alternatives,
        ),
      [
        selectedEffects,
        selectedModifierInstances,
        effectOptions,
        rank,
        alternatives,
      ],
    );

    const steps = [
      { id: "base", label: "Base", done: Boolean(name.trim()) },
      { id: "effects", label: "Efeitos", done: selectedEffects.length > 0 },
      { id: "alternatives", label: "Variações", done: false },
      { id: "review", label: "Revisão", done: false },
    ] as const;
    const stepIndex = steps.findIndex(({ id }) => id === activeStep);
    const excludeIds = useMemo(() => {
      if (targetGroup === "primary") {
        return selectedEffects.map((e) => e.id);
      }

      const altId = (targetGroup as { alternativeId: string }).alternativeId;
      return (
        alternatives.find((a) => a.id === altId)?.effects.map((e) => e.id) || []
      );
    }, [targetGroup, selectedEffects, alternatives]);

    const handleEffectSelect = useCallback(
      (effect: Effect) => {
        if (targetGroup === "primary") {
          onToggleEffect(effect);
        } else {
          const altId =
            typeof targetGroup === "object" ? targetGroup.alternativeId : null;
          if (altId) {
            const alt = alternatives.find((a) => a.id === altId);
            if (alt) {
              onUpdateAlternative(alt.id, {
                effects: [...alt.effects, effect],
              });
            }
          }
        }
        setSelectorOpen(false);
      },
      [targetGroup, alternatives, onToggleEffect, onUpdateAlternative],
    );

    return (
      <PowerBuilderProvider
        availableExtras={availableExtras}
        availableFlaws={availableFlaws}
        rank={rank}
        effectOptions={effectOptions}
        selectedModifierInstances={selectedModifierInstances}
        onToggleEffect={onToggleEffect}
        onUpdateEffectOptions={onUpdateEffectOptions}
        onAddModifier={onAddModifier}
        onRemoveModifier={onRemoveModifier}
        onUpdateModifierOptions={onUpdateModifierOptions}
        onUpdateAlternative={onUpdateAlternative}
        onRemoveAlternative={onRemoveAlternative}
      >
        <div className="flex h-full min-h-0 min-w-0 flex-col">
          <nav
            aria-label="Etapas do editor de poder"
            className="grid shrink-0 grid-cols-4 gap-1 border-b bg-muted/25 px-2 py-1.5 sm:gap-2 sm:px-4"
          >
            {steps.map((step, index) => (
              <Button
                key={step.id}
                type="button"
                variant={activeStep === step.id ? "secondary" : "ghost"}
                aria-current={activeStep === step.id ? "step" : undefined}
                aria-controls={panelId}
                size="toolbar"
                onClick={() => selectStep(step.id)}
                className="min-w-0 gap-1 px-1 text-xs sm:text-sm"
              >
                <span
                  className="hidden text-muted-foreground sm:inline"
                  aria-hidden="true"
                >
                  {index + 1}.
                </span>
                {step.label}
                {step.done && (
                  <>
                    <Check
                      className="hidden size-3.5 text-primary sm:inline"
                      aria-hidden="true"
                    />
                    <span className="sr-only"> (concluída)</span>
                  </>
                )}
              </Button>
            ))}
          </nav>

          <div
            ref={stepScroll}
            id={panelId}
            role="region"
            aria-label={steps[stepIndex].label}
            className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 sm:p-5"
          >
            <PowerSummaryHeader
              name={name}
              onNameChange={onNameChange}
              showName={activeStep === "base"}
              totalCost={totalCost}
              equipmentQuote={equipmentQuote}
              rank={rank}
            />

            {equipmentQuote !== undefined && (
              <p className="text-xs text-muted-foreground">
                Os valores em PP nos controles compartilhados são referência do editor. Equipamentos são cobrados só em PE, quando há um custo confirmado.
              </p>
            )}

            {activeStep === "base" && (
              <section className="space-y-4">
                <Card className="gap-3 py-4">
                  <CardHeader className="px-4">
                    <CardTitle>Arranjo principal</CardTitle>
                    <CardDescription>
                      Identifique a versão principal do poder.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 px-4">
                    <Label htmlFor={arrangementId}>
                      Nome do arranjo (opcional)
                    </Label>
                    <Input
                      id={arrangementId}
                      value={primaryArrangementName}
                      onChange={(event) =>
                        onPrimaryArrangementNameChange(event.target.value)
                      }
                      placeholder="Ex.: Rajada, Armadura ou Teleporte"
                      className="h-11 text-base sm:text-sm"
                    />
                  </CardContent>
                </Card>
                <HubGlobalConfig
                  selectedDescriptors={selectedDescriptors}
                  isArray={alternatives.length > 0}
                  onDescriptorsChange={onDescriptorsChange}
                  notes={notes}
                  onNotesChange={onNotesChange}
                  customDescriptors={customDescriptors}
                  image={image}
                  hideCover={hideCover}
                  onImageChange={onImageChange}
                  pendingImageFile={pendingImageFile}
                  onPendingImageChange={onPendingImageChange}
                />
              </section>
            )}

            {activeStep === "effects" && (
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold">
                      Efeitos do Arranjo Principal
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Adicione efeitos base e configure graduações e
                      modificadores.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="toolbar"
                    onClick={() => {
                      setTargetGroup("primary");
                      setSelectorOpen(true);
                    }}
                  >
                    <Plus className="h-3 w-3" />
                    Adicionar efeito
                  </Button>
                </div>

                {deviceSettings}
                {selectedEffects.length === 0 ? (
                  <Empty className="gap-2 border p-5">
                    <EmptyHeader>
                      <EmptyTitle>Nenhum efeito adicionado</EmptyTitle>
                      <EmptyDescription>
                        Escolha um efeito para começar a montar o poder.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="space-y-3">
                    {selectedEffects.map((eff) => (
                      <HubEffectItem
                        key={eff.id}
                        effect={eff}
                        inheritedDescriptors={uniqueDescriptors(selectedDescriptors, previewPower.primaryArrangementDescriptors)}
                        effectDescriptors={previewPower.effectDescriptors?.[eff.id]}
                        onEffectDescriptorsChange={(values) => onUpdateEffectDescriptors(eff.id, values)}
                        isExpanded={expandedEffectId === eff.id}
                        onToggle={() =>
                          setExpandedEffectId((prev) =>
                            prev === eff.id ? null : eff.id,
                          )
                        }
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {activeStep === "alternatives" && (
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold">
                      Arranjos Alternativos
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Variações do poder principal (1 PP por slot).
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="toolbar"
                    onClick={onAddAlternative}
                  >
                    <Plus className="h-3 w-3" />
                    Adicionar variação
                  </Button>
                </div>

                {alternatives.length === 0 ? (
                  <Empty className="gap-2 border p-5">
                    <EmptyHeader>
                      <EmptyTitle>Nenhuma variação</EmptyTitle>
                      <EmptyDescription>
                        Se o poder só tem um arranjo, você pode seguir para a
                        revisão.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="space-y-4">
                    {alternatives.map((alt) => (
                      <AlternativeSlotCard
                        key={alt.id}
                        alt={alt}
                        sharedDescriptors={selectedDescriptors}
                        basePowerLimit={basePowerCost}
                        expandedEffectId={expandedAltEffects[alt.id] || null}
                        onToggleEffect={(effectId) =>
                          setExpandedAltEffects((prev) => ({
                            ...prev,
                            [alt.id]:
                              prev[alt.id] === effectId ? null : effectId,
                          }))
                        }
                        onSelectAlternative={(id) => {
                          setTargetGroup({ alternativeId: id });
                          setSelectorOpen(true);
                        }}
                        onUpdateAlternative={onUpdateAlternative}
                        onRemoveAlternative={onRemoveAlternative}
                        onSwapAlternativeWithPrimary={
                          onSwapAlternativeWithPrimary
                        }
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {activeStep === "review" && (
              <ReviewPanel
                name={name}
                selectedEffects={selectedEffects}
                selectedModifiers={selectedModifierInstances}
                alternatives={alternatives}
                descriptors={selectedDescriptors}
                notes={notes}
                calculateCost={() => totalCost}
                equipmentQuote={equipmentQuote}
                previewPower={previewPower}
              />
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              {stepIndex > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="toolbar"
                  onClick={() => selectStep(steps[stepIndex - 1].id)}
                >
                  Voltar
                </Button>
              )}
              {stepIndex < steps.length - 1 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="toolbar"
                  className="ml-auto"
                  onClick={() => selectStep(steps[stepIndex + 1].id)}
                >
                  {
                    ["Ir para efeitos", "Ir para variações", "Revisar poder"][
                      stepIndex
                    ]
                  }
                </Button>
              )}
            </div>
          </div>

          {selectorOpen && (
            <EffectSelector
              onClose={() => setSelectorOpen(false)}
              onSelect={handleEffectSelect}
              excludeIds={excludeIds}
              onFocusScopeChange={onEffectPickerFocusScopeChange}
            />
          )}
        </div>
      </PowerBuilderProvider>
    );
  },
);

PowerCompositionHub.displayName = "PowerCompositionHub";

interface AlternativeSlotCardProps {
  sharedDescriptors: string[];
  alt: Power;
  basePowerLimit: number;
  expandedEffectId: string | null;
  onToggleEffect: (id: string) => void;
  onSelectAlternative: (id: string) => void;
  onUpdateAlternative: (id: string, updates: Partial<Power>) => void;
  onRemoveAlternative: (id: string) => void;
  onSwapAlternativeWithPrimary: (id: string) => void;
}

const AlternativeSlotCard = memo(
  ({
    alt,
    sharedDescriptors,
    basePowerLimit,
    expandedEffectId,
    onToggleEffect,
    onSelectAlternative,
    onUpdateAlternative,
    onRemoveAlternative,
    onSwapAlternativeWithPrimary,
  }: AlternativeSlotCardProps) => {
    const altCost = useMemo(
      () =>
        calculateArrayMemberBudget(
          alt.effects || [],
          alt.modifiers || [],
          alt.effectOptions || {},
          alt.rank || 1,
        ),
      [alt.effects, alt.modifiers, alt.effectOptions, alt.rank],
    );

    const labelId = useId();
    const isOverLimit = altCost > basePowerLimit;
    const hasMemberRemovable = alt.modifiers.some(isRemovableModifier);

    const availableExtras = useMemo(() => {
      const common = filterModifiers(COMMON_EXTRAS, "", alt.effects || []);
      const specific = filterModifiers(
        EFFECT_SPECIFIC_EXTRAS || [],
        "",
        alt.effects || [],
      );

      const map = new Map<string, Modifier>();
      [...common, ...specific].forEach((m) => map.set(m.id, m));
      return Array.from(map.values());
    }, [alt.effects]);

    const availableFlaws = useMemo(() => {
      const common = filterModifiers(COMMON_FLAWS, "", alt.effects || []);
      const specific = filterModifiers(
        EFFECT_SPECIFIC_FLAWS || [],
        "",
        alt.effects || [],
      );

      const map = new Map<string, Modifier>();
      [...common, ...specific].forEach((m) => map.set(m.id, m));
      return Array.from(map.values());
    }, [alt.effects]);

    const handleRemoveEffect = useCallback(
      (effect: Effect) => {
        onUpdateAlternative(alt.id, pruneBuilderEffect(alt, effect.id));
      },
      [alt, onUpdateAlternative],
    );

    const handleUpdateEffectOptions = useCallback(
      (effectId: string, opts: EffectOptions) => {
        onUpdateAlternative(alt.id, {
          effectOptions: {
            ...(alt.effectOptions || {}),
            [effectId]: opts,
          },
        });
      },
      [alt.id, alt.effectOptions, onUpdateAlternative],
    );

    const handleAddModifier = useCallback(
      (m: Modifier, effectId: string) => {
        const newModifierInstance: ModifierInstance = {
          id: crypto.randomUUID(),
          modifierId: m.id,
          modifier: m,
          options: m.isFlat ? undefined : { rank: 1 },
          appliesTo: [effectId],
        };
        onUpdateAlternative(alt.id, {
          modifiers: [...(alt.modifiers || []), newModifierInstance],
        });
      },
      [alt.id, alt.modifiers, onUpdateAlternative],
    );

    const handleRemoveModifier = useCallback(
      (id: string) => {
        onUpdateAlternative(alt.id, {
          modifiers: (alt.modifiers || []).filter((m) => m.id !== id),
        });
      },
      [alt.id, alt.modifiers, onUpdateAlternative],
    );

    const handleUpdateModifierOptions = useCallback(
      (id: string, opts: Record<string, unknown>) => {
        onUpdateAlternative(alt.id, {
          modifiers: (alt.modifiers || []).map((m) =>
            m.id === id
              ? { ...m, options: { ...(m.options || {}), ...opts } }
              : m,
          ),
        });
      },
      [alt.id, alt.modifiers, onUpdateAlternative],
    );

    return (
      <Card className="min-w-0 gap-4 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <Label htmlFor={labelId}>Nome da variação</Label>
            <Input
              id={labelId}
              value={alt.name || ""}
              onChange={(e) =>
                onUpdateAlternative(alt.id, { name: e.target.value })
              }
              placeholder="Ex: Versão furtiva, Versão explosiva..."
              className="h-11 text-base sm:text-sm"
            />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="rounded-md bg-muted px-2 py-1 text-sm font-medium tabular-nums">
              {altCost} PP
            </span>
            {isOverLimit && (
              <Button
                type="button"
                variant="outline"
                size="toolbar"
                disabled={hasMemberRemovable}
                onClick={() => onSwapAlternativeWithPrimary(alt.id)}
              >
                Tornar Principal
              </Button>
            )}
            <Button
              type="button"
              variant="destructive"
              size="toolbar"
              onClick={() => onRemoveAlternative(alt.id)}
            >
              Remover
            </Button>
          </div>
        </div>

        {hasMemberRemovable && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2">
            <p className="text-sm text-muted-foreground">
              Removível vale para o conjunto inteiro. Remova a falha desta
              variação e ajuste a removibilidade na aba Efeitos.
            </p>
            <Button
              type="button"
              variant="outline"
              size="toolbar"
              onClick={() => onUpdateAlternative(alt.id, {
                modifiers: alt.modifiers.filter((entry) => !isRemovableModifier(entry)),
              })}
            >
              Remover falha da variação
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm text-muted-foreground">
            {alt.effects.length} efeito(s) selecionado(s)
          </div>
          <Button
            variant="outline"
            size="toolbar"
            onClick={() => onSelectAlternative(alt.id)}
          >
            <Plus className="h-3 w-3" />
            Adicionar efeito
          </Button>
        </div>

        {alt.effects.length === 0 ? (
          <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
            Nenhum efeito ainda.
          </div>
        ) : (
          <div className="space-y-3">
            {alt.effects.map((eff) => (
              <HubEffectItem
                key={eff.id}
                effect={eff}
                inheritedDescriptors={uniqueDescriptors(sharedDescriptors, alt.descriptors)}
                effectDescriptors={alt.effectDescriptors?.[eff.id]}
                onEffectDescriptorsChange={(values) => onUpdateAlternative(alt.id, {
                  effectDescriptors: { ...(alt.effectDescriptors ?? {}), [eff.id]: values },
                })}
                isExpanded={expandedEffectId === eff.id}
                onToggle={() => onToggleEffect(eff.id)}
                overrideHandlers={{
                  rank: alt.rank || 1,
                  effectOptions: alt.effectOptions || {},
                  selectedModifierInstances: alt.modifiers || [],
                  onToggleEffect: handleRemoveEffect,
                  onUpdateEffectOptions: handleUpdateEffectOptions,
                  onAddModifier: handleAddModifier,
                  onRemoveModifier: handleRemoveModifier,
                  onUpdateModifierOptions: handleUpdateModifierOptions,
                  availableExtras,
                  availableFlaws,
                }}
              />
            ))}
          </div>
        )}
      </Card>
    );
  },
);

AlternativeSlotCard.displayName = "AlternativeSlotCard";

interface ReviewPanelProps {
  name: string;
  selectedEffects: Effect[];
  selectedModifiers: ModifierInstance[];
  alternatives: Power[];
  descriptors: string[];
  notes: string;
  calculateCost: () => number;
  equipmentQuote?: number | null;
  previewPower: Power;
}

const ReviewPanel = memo(
  ({
    name,
    selectedEffects,
    selectedModifiers,
    alternatives,
    descriptors,
    notes,
    calculateCost,
    equipmentQuote,
    previewPower,
  }: ReviewPanelProps) => {
    const alternativeEffects = alternatives.reduce(
      (sum, alt) => sum + (alt.effects?.length || 0),
      0,
    );
    const alternativeModifiers = alternatives.reduce(
      (sum, alt) => sum + (alt.modifiers?.length || 0),
      0,
    );

    return (
      <section className="space-y-4">
        <Card className="gap-3 py-4">
          <CardHeader className="px-4">
            <CardTitle>Resumo do poder</CardTitle>
            <CardDescription>
              Confira seus dados antes de salvar.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 px-4 text-sm">
            <dl className="grid grid-cols-2 gap-3">
              {[
                ["Nome", name || "Não definido"],
                [
                  "Descritores",
                  descriptors.length ? descriptors.join(", ") : "Nenhum",
                ],
                [
                  "Efeitos",
                  `${selectedEffects.length} principal • ${alternativeEffects} em variações`,
                ],
                [
                  "Modificadores",
                  `${selectedModifiers.length} principal • ${alternativeModifiers} em variações`,
                ],
              ].map(([label, value]) => (
                <div className="min-w-0 rounded-md border p-3" key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-1 wrap-anywhere font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <div>
              <p className="text-muted-foreground">Notas</p>
              <p className="mt-1 whitespace-pre-wrap wrap-anywhere">
                {notes.trim() || "Nenhuma nota adicional."}
              </p>
            </div>
          </CardContent>
        </Card>
        <div className="lg:hidden">
          {equipmentQuote === undefined ? <PowerBuilderPreview
            power={previewPower}
            calculateCost={calculateCost}
            selectedModifierInstances={selectedModifiers}
            selectedEffects={selectedEffects}
            compact
          /> : <p role="status" className="text-sm text-muted-foreground">{
            equipmentQuote === null ? "Componente sem preço confirmado." : `Preço do componente: ${equipmentQuote} PE.`
          }</p>}
        </div>
      </section>
    );
  },
);

ReviewPanel.displayName = "ReviewPanel";
