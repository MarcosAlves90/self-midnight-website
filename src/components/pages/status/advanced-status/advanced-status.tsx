"use client";

import { STATUS_PANEL } from "../status-layout";
import { STATUS_FIELD, StatusHeader } from "@/components/ui/status-controls";
import { useState, useCallback, useMemo, useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FormInput } from "@/components/ui/form-input";
import {
  DEFENSE_NUMBER_FIELD,
  ManualDefenseBonus,
  type ManualDefenseBonusProps,
} from "./manual-defense-bonus";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { manualDefenseBonusWritesEnabled } from "@/modules/character-defense/domain/manual-bonuses";
import { useCharacter } from "@/contexts/CharacterContext";
import type { CharacterDefenseId } from "@/modules/character-defense/domain/types";
import { Tip } from "@/components/ui/tip";
import { EffectiveValue, type AppliedValueSource } from "../effective-value";
import { useAttributesContext } from "@/contexts/AttributesContext";
import { useStatusContext } from "@/contexts/StatusContext";
import { useDefenses } from "@/contexts/DefensesContext";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import { useEditableValue } from "@/hooks/use-editable-value";
import {
  Shield,
  Info,
  Star,
  Move,
  Zap,
  Plus,
  Minus,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { EditToggle } from "@/components/ui/edit-toggle";
import DefenseWarning from "@/components/ui/custom/warning-icon";
import { rollDice } from "@/lib/dice-system";
import { DiceIcon } from "@/components/ui/icons/dice-icon";
import type { RuleViolation } from "@/modules/character-build";
import {
  getDefensePairLimitExcesses,
  projectCharacterToughness,
} from "@/modules/character-defense";

interface SingleLimitWarning {
  pair: string;
  exceed: number;
}
interface SingleDisparityWarning {
  pair: string;
  percent: number;
}

const toughnessAdjustmentHelp = {
  standard: "Pela regra padrão, a Resistência deriva de Vigor, Proteção e Rolamento Defensivo.",
  points: "Ajuste excepcional que conta no orçamento de pontos de poder (PP).",
  manual: "Ajuste excepcional que não compra graduações nem consome PP.",
};

interface DefenseCardProps {
  title: string;
  manualBonus: ManualDefenseBonusProps;
  description?: string;
  attributeValue: number;
  attributeAbbrev: string;
  attributeColor: string;
  inputValue: string;
  total: number;
  breakdown?: { baseline: number; sources: readonly AppliedValueSource[] };
  isEditMode: boolean;
  showToughnessHelp?: boolean;
  onInputChange?: (value: string) => void;
  onBlur?: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  // Backwards-compatible single flags (kept for convenience)
  isLimitExceeded?: boolean;
  hasDisparity?: boolean;
  exceedValue?: number;
  disparityPercent?: number;
  defensePair?: string;
  // New: support multiple warnings
  limitWarnings?: SingleLimitWarning[];
  disparityWarnings?: SingleDisparityWarning[];
}

function DefenseCard({
  title,
  manualBonus,
  description,
  attributeValue,
  attributeAbbrev,
  attributeColor,
  inputValue,
  total,
  breakdown,
  isEditMode,
  showToughnessHelp = false,
  onInputChange,
  onBlur,
  onKeyDown,
  isLimitExceeded = false,
  hasDisparity = false,
  exceedValue = 0,
  disparityPercent = 0,
  defensePair = "",
  limitWarnings = [],
  disparityWarnings = [],
}: DefenseCardProps) {
  const pointsId = useId();
  const adjustmentId = useId();
  const pointsHelpId = adjustmentId + "-points";
  const manualHelpId = adjustmentId + "-manual";
  const handleRollDefense = () => {
    const points = Number(inputValue) || 0;
    const manual = manualBonus?.value ?? 0;
    const projectedBonus = total - attributeValue - points - manual;
    const modifiers = [attributeValue, points, manual, projectedBonus].filter(
      (val) => val !== 0,
    );
    rollDice({
      count: 1,
      faces: 20,
      modifiers,
      notify: true,
      color: attributeColor,
    });
  };

  const hasWarnings =
    limitWarnings.length > 0 ||
    disparityWarnings.length > 0 ||
    isLimitExceeded ||
    hasDisparity;

  const nameHelp = description ? (
    <Tip content={<div className="max-w-xs text-xs">{description}</div>}
      side="top" guardedTouch={showToughnessHelp}>
      <span tabIndex={showToughnessHelp ? 0 : undefined}
        className={cn("text-xs font-medium text-foreground cursor-help decoration-dotted underline underline-offset-2 rounded focus-visible:outline-2 focus-visible:outline-ring",
          showToughnessHelp && "@max-[20rem]:text-[11px] @max-[20rem]:tracking-tighter")}>
        {title}
      </span>
    </Tip>
  ) : <span className="text-xs font-medium text-foreground">{title}</span>;

  function renderRow(bonusControl: ReactNode, feedback: ReactNode) {
    return (
      <>
        <TableRow
          data-defense-row={title}
          className="border-border/50 align-middle"
        >
          <th scope="row" className={cn("px-1 py-1 text-left font-medium", showToughnessHelp && "@max-[20rem]:pr-0")}>
            <div className="flex min-w-0 flex-col items-start gap-x-1 @min-[24rem]:flex-row @min-[24rem]:items-center">
              <button
                type="button"
                onClick={handleRollDefense}
                aria-label={`Rolar defesa ${title}`}
                className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                <DiceIcon className="size-3.5 text-muted-foreground hover:text-foreground" />
              </button>
              {showToughnessHelp ? (
                <span className="inline-flex min-w-0 items-center gap-x-0.5 @max-[20rem]:gap-x-0 @min-[24rem]:@max-[27rem]:flex-col @min-[24rem]:@max-[27rem]:items-start">
                  {nameHelp}
                  <Tip side="top" guardedTouch content={
                    <div className="max-w-60 space-y-1.5 text-xs">
                      <p>{toughnessAdjustmentHelp.standard}</p>
                      <p><strong>Graduação direta:</strong> {toughnessAdjustmentHelp.points}</p>
                      <p><strong>Bônus manual:</strong> {toughnessAdjustmentHelp.manual}</p>
                    </div>
                  }>
                    <Button type="button" variant="ghost" size="icon"
                      aria-label="Ajustes de Resistência"
                      className="size-6 -my-1 cursor-help text-muted-foreground @min-[24rem]:@max-[27rem]:my-0">
                      <Info className="size-3.5" aria-hidden="true" />
                    </Button>
                  </Tip>
                </span>
              ) : nameHelp}
            </div>
          </th>
          <TableCell className="px-0.5 py-1 text-center text-[10px] text-muted-foreground">
            <span className="block leading-tight @min-[24rem]:inline">
              {attributeAbbrev}
            </span>{" "}
            <span className="font-mono text-xs text-foreground">
              {attributeValue}
            </span>
          </TableCell>
          <TableCell className="px-0.5 py-1 text-center">
            <FormInput
              id={pointsId}
              name={attributeAbbrev}
              type="number"
              value={inputValue}
              onChange={(e) => onInputChange?.(e.target.value)}
              onBlur={onBlur}
              onKeyDown={onKeyDown}
              disabled={!isEditMode}
              aria-label={`Pontos de defesa: ${title}`}
              aria-describedby={showToughnessHelp ? pointsHelpId : undefined}
              className={DEFENSE_NUMBER_FIELD}
              placeholder="0"
            />
            {showToughnessHelp && <span id={pointsHelpId} hidden>{toughnessAdjustmentHelp.points}</span>}
          </TableCell>
          <TableCell className="px-0.5 py-1 text-center">
            {bonusControl}
            {showToughnessHelp && <span id={manualHelpId} hidden>{toughnessAdjustmentHelp.manual}</span>}
          </TableCell>
          <TableCell className="whitespace-normal px-0.5 py-1 text-center text-xs font-semibold tabular-nums text-foreground [overflow-wrap:anywhere] @min-[24rem]:text-sm [&>button]:max-w-full">
            <EffectiveValue label={title} value={total} breakdown={breakdown} />
          </TableCell>
        </TableRow>
        {(hasWarnings || feedback) && (
          <TableRow
            data-defense-detail={title}
            className="border-border/50 hover:bg-transparent"
          >
            <TableCell
              colSpan={5}
              className="space-y-1 whitespace-normal px-2 py-1.5"
            >
              {hasWarnings && (
                <div
                  role="group"
                  aria-label={`Alertas de ${title}`}
                  className="flex flex-wrap items-start gap-x-2"
                >
                  {limitWarnings && limitWarnings.length > 0 ? (
                    <DefenseWarning
                      presentation="disclosure"
                      type="defense-limit"
                      items={limitWarnings.map((w) => ({
                        label: w.pair,
                        exceed: w.exceed,
                      }))}
                    />
                  ) : isLimitExceeded ? (
                    <DefenseWarning
                      presentation="disclosure"
                      type="defense-limit"
                      label={defensePair}
                      excess={exceedValue}
                    />
                  ) : null}

                  {disparityWarnings && disparityWarnings.length > 0 ? (
                    <DefenseWarning
                      presentation="disclosure"
                      type="defense-disparity"
                      items={disparityWarnings.map((w) => ({
                        label: w.pair,
                        percent: w.percent,
                      }))}
                    />
                  ) : hasDisparity ? (
                    <DefenseWarning
                      presentation="disclosure"
                      type="defense-disparity"
                      label={defensePair}
                      percent={disparityPercent}
                    />
                  ) : null}
                </div>
              )}
              {feedback}
            </TableCell>
          </TableRow>
        )}
      </>
    );
  }

  return (
    <ManualDefenseBonus key={manualBonus.targetKey} {...manualBonus}
      describedBy={showToughnessHelp ? manualHelpId : manualBonus.describedBy}>
      {renderRow}
    </ManualDefenseBonus>
  );
}

export default function AdvancedStatus() {
  const { attributes } = useAttributesContext();
  const { powerLevel, updatePowerLevel, extraPoints, updateExtraPoints } =
    useStatusContext();

  const {
    markFieldDirty,
    buildReport,
    state: characterState,
  } = useCharacterSheet();
  const { defenses, updateDefense, updateManualDefenseBonus } = useDefenses();
  const { selectedCharacter } = useCharacter();

  const [isEditMode, setIsEditMode] = useState(false);

  // Editable values
  const nivelState = useEditableValue(
    powerLevel,
    (v) => updatePowerLevel(v),
    !isEditMode,
    { MIN_VALUE: 1 },
    () => markFieldDirty("status"),
  );
  const [deslocamento, setDeslocamento] = useState(8);
  const deslocamentoState = useEditableValue(
    deslocamento,
    setDeslocamento,
    !isEditMode,
  );

  const handleAddPoint = () => {
    if (extraPoints >= 14) {
      updateExtraPoints(0);
      updatePowerLevel(powerLevel + 1);
    } else {
      updateExtraPoints(extraPoints + 1);
    }
  };

  const handleRemovePoint = () => {
    if (extraPoints <= 0) {
      if (powerLevel > 1) {
        updateExtraPoints(14);
        updatePowerLevel(powerLevel - 1);
      }
    } else {
      updateExtraPoints(extraPoints - 1);
    }
  };

  const handleResetPoints = () => {
    updateExtraPoints(0);
  };

  const apararState = useEditableValue(
    defenses.aparar,
    (v) => updateDefense("aparar", v),
    !isEditMode,
    undefined,
    () => markFieldDirty("defenses"),
  );
  const esquivaState = useEditableValue(
    defenses.esquiva,
    (v) => updateDefense("esquiva", v),
    !isEditMode,
    undefined,
    () => markFieldDirty("defenses"),
  );
  const fortitudeState = useEditableValue(
    defenses.fortitude,
    (v) => updateDefense("fortitude", v),
    !isEditMode,
    undefined,
    () => markFieldDirty("defenses"),
  );
  const manualBonusHelpId = useId();
  const defenseHeadingId = useId();
  const editingManualBonuses = isEditMode && manualDefenseBonusWritesEnabled();
  const manualBonus = (id: CharacterDefenseId, title: string) => ({
    targetKey: selectedCharacter?.id ?? "",
    title,
    value: defenses.manualBonuses?.[id] ?? 0,
    isEditMode: editingManualBonuses,
    describedBy: manualBonusHelpId,
    onCommit: (value: number) => {
      try {
        projectCharacterToughness({
          attributes,
          defenses: { ...defenses, manualBonuses: { ...defenses.manualBonuses, [id]: value } },
          powers: characterState?.powers,
          advantages: characterState?.advantages,
        });
      } catch {
        return false;
      }
      updateManualDefenseBonus(id, value);
      return true;
    },
  });
  const resistenciaState = useEditableValue(
    defenses.resistencia,
    (v) => updateDefense("resistencia", v),
    !isEditMode,
  );
  const vontadeState = useEditableValue(
    defenses.vontade,
    (v) => updateDefense("vontade", v),
    !isEditMode,
    undefined,
    () => markFieldDirty("defenses"),
  );

  const toggleEditMode = useCallback(() => {
    setIsEditMode((prev) => !prev);
  }, []);

  const attributesById = useMemo(() => {
    const map = new Map<string, { value: number; color: string }>();
    attributes.forEach((attr) => {
      map.set(attr.id, {
        value: attr.value ?? 0,
        color: attr.color ?? "gray",
      });
    });
    return map;
  }, [attributes]);

  const getAttrValue = useCallback(
    (id: string) => attributesById.get(id)?.value ?? 0,
    [attributesById],
  );
  const getAttrColor = useCallback(
    (id: string) => attributesById.get(id)?.color ?? "gray",
    [attributesById],
  );

  // Calculated values
  const agilidade = getAttrValue("AGI");
  const luta = getAttrValue("LUT");
  const vigor = getAttrValue("VIG");
  const prontidao = getAttrValue("PRO");

  const agilidadeColor = getAttrColor("AGI");
  const lutaColor = getAttrColor("LUT");
  const vigorColor = getAttrColor("VIG");
  const prontidaoColor = getAttrColor("PRO");

  const toughnessProjection = useMemo(
    () =>
      projectCharacterToughness({
        attributes,
        defenses,
        powers: characterState?.powers,
        advantages: characterState?.advantages,
        includePermanentProtectionSources: true,
      }),
    [attributes, defenses, characterState?.powers, characterState?.advantages],
  );
  const defenseProjection = toughnessProjection.defenses;

  // Defense totals
  const apararTotal = defenseProjection.aparar.total;
  const esquivaTotal = defenseProjection.esquiva.total;
  const fortitudeTotal = defenseProjection.fortitude.total;
  const resistenciaTotal = toughnessProjection.total;
  const vontadeTotal = defenseProjection.vontade.total;

  const toughnessManualBonus = toughnessProjection.base.manualBonus;
  const protectionBreakdown = toughnessProjection.permanentProtectionSources?.length
    ? {
        baseline: toughnessProjection.base.total - toughnessManualBonus + toughnessProjection.defensiveRoll,
        sources: [
          ...toughnessProjection.permanentProtectionSources.map((source) => ({
            id: source.id,
            label: source.effect + " · " + source.power +
              (source.arrangement ? " · Arranjo " + source.arrangement : ""),
            delta: source.delta,
          })),
          ...(toughnessManualBonus === 0 ? [] : [
            { id: "manual-toughness", label: "Bônus manual", delta: toughnessManualBonus },
          ]),
        ],
      }
    : undefined;

  const budget = buildReport?.budget;
  const isBudgetUnavailable =
    budget &&
    (Number.isNaN(budget.initial) ||
      Number.isNaN(budget.totalSpent) ||
      Number.isNaN(budget.remaining));
  const totalPowerPoints = isBudgetUnavailable ? 0 : (budget?.initial ?? 0);
  const totalSpent = isBudgetUnavailable ? 0 : (budget?.totalSpent ?? 0);
  const remaining = isBudgetUnavailable ? 0 : (budget?.remaining ?? 0);
  const isOverLimit = remaining < 0;
  const violations = buildReport?.violations ?? [];
  const visibleViolations = violations.filter(
    (violation) =>
      violation.severity === "error" ||
      violation.severity === "warning" ||
      violation.severity === "not-evaluable",
  );

  // Check for 50% disparity within pairs
  const getDisparity = (value1: number, value2: number) => {
    const max = Math.max(value1, value2);
    const min = Math.min(value1, value2);
    if (max === 0) return 0;
    return ((max - min) / max) * 100;
  };

  const esquivaResistenciaDisparity = getDisparity(
    esquivaTotal,
    resistenciaTotal,
  );
  const apararResistenciaDisparity = getDisparity(
    apararTotal,
    resistenciaTotal,
  );
  const fortitudeVontadeDisparity = getDisparity(fortitudeTotal, vontadeTotal);

  const hasEsquivaResistenciaDisparity = esquivaResistenciaDisparity > 50;
  const hasApararResistenciaDisparity = apararResistenciaDisparity > 50;
  const hasFortitudeVontadeDisparity = fortitudeVontadeDisparity > 50;

  const defenseLimitWarnings = getDefensePairLimitExcesses(toughnessProjection, powerLevel)
    .map(({ path, actual, limit }) => ({
      path,
      pair: defensePairLabel(path),
      exceed: actual - limit,
    }));

  const getDefenseLimitWarnings = (defense: string) =>
    defenseLimitWarnings.filter((warning) => warning.path.includes(defense));

  return (
    <div className={cn(STATUS_PANEL, "space-y-2.5")}>
      <StatusHeader
        title="Progressão"
        actions={
          <EditToggle
            isActive={isEditMode}
            onToggle={toggleEditMode}
            label="Editar progressão"
            activeTitle="Desativar modo de edição"
            inactiveTitle="Ativar modo de edição"
          />
        }
      />
      <div aria-live="polite" className="sr-only">
        {isEditMode ? "Modo de edição ativado" : "Modo de edição desativado"}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Star className="h-3.5 w-3.5 text-muted-foreground" />
            <Tip
              content={
                <div className="max-w-xs text-xs">
                  O Nível de Poder é uma medida geral da eficiência e do poder
                  de um personagem, agindo como um limitador para as
                  características. Impõe limites rígidos sobre quão alto os
                  personagens podem desenvolver suas características (Ataque,
                  Defesa, Perícias, etc). Define também os Pontos de Poder
                  iniciais.
                </div>
              }
              side="top"
              align="start"
            >
              <label
                htmlFor="powerLevel"
                className="text-xs font-medium text-muted-foreground cursor-help decoration-dotted underline underline-offset-2"
              >
                Nível de Poder
              </label>
            </Tip>
          </div>
          <FormInput
            id="powerLevel"
            name="powerLevel"
            type="number"
            min={1}
            value={nivelState.inputValue}
            onChange={(e) => nivelState.handleChange(e.target.value)}
            onBlur={nivelState.handleBlur}
            onKeyDown={nivelState.handleKeyDown}
            disabled={!isEditMode}
            className={cn(
              STATUS_FIELD,
              "tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
            )}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Move className="h-3.5 w-3.5 text-muted-foreground" />
            <label
              htmlFor="displacement"
              className="text-xs font-medium text-muted-foreground"
            >
              Deslocamento
            </label>
          </div>
          <FormInput
            id="displacement"
            name="displacement"
            type="number"
            min={0}
            value={deslocamentoState.inputValue}
            onChange={(e) => deslocamentoState.handleChange(e.target.value)}
            onBlur={deslocamentoState.handleBlur}
            onKeyDown={deslocamentoState.handleKeyDown}
            disabled={!isEditMode}
            className={cn(
              STATUS_FIELD,
              "tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
            )}
          />
        </div>
      </div>

      <div className="relative overflow-hidden rounded-lg border bg-background/40">
        <div className="p-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className={`p-1.5 rounded-md ${isOverLimit ? "bg-red-500/10 text-red-500" : "bg-yellow-500/10 text-yellow-500"}`}
            >
              <Zap className="h-3.5 w-3.5" />
            </div>
            <div className="flex flex-col">
              <Tip
                content={
                  <div className="max-w-xs text-xs">
                    Os Pontos de Poder são a moeda de jogo usada para criar e
                    aprimorar os personagens. É o &quot;orçamento&quot; que um
                    herói possui para investir em habilidades, defesas,
                    perícias, vantagens e poderes. Ganha-se mais PP ao completar
                    aventuras.
                  </div>
                }
                side="top"
                align="start"
              >
                <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider leading-none mb-0.5 cursor-help decoration-dotted underline underline-offset-2 w-fit">
                  Pontos de Poder
                </span>
              </Tip>
              <div className="flex items-baseline gap-1 leading-none">
                <span
                  className={`font-mono font-bold text-sm ${isOverLimit ? "text-red-500" : "text-foreground"}`}
                >
                  {isBudgetUnavailable ? "—" : totalSpent}
                </span>
                <span className="text-xs text-muted-foreground">/</span>
                <span className="font-mono font-bold text-sm text-muted-foreground">
                  {isBudgetUnavailable ? "—" : totalPowerPoints}
                </span>
                {isOverLimit && (
                  <span className="ml-1 text-[9px] font-bold text-red-500 animate-pulse">
                    ({Math.abs(remaining)})
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-center gap-1 text-[10px] leading-none text-muted-foreground">
                <span>Saldo</span>
                <span
                  className={`font-mono font-bold ${remaining < 0 ? "text-red-500" : "text-emerald-400"}`}
                >
                  {isBudgetUnavailable ? "—" : `${remaining} PP`}
                </span>
              </div>
            </div>
          </div>

          {isEditMode && (
            <div className="flex items-center gap-0.5 bg-background/50 border border-border/50 p-0.5">
              <button
                onClick={handleRemovePoint}
                className="p-1 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <Minus className="w-3 h-3" />
              </button>
              <button
                onClick={handleAddPoint}
                className="p-1 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <Plus className="w-3 h-3" />
              </button>
              <button
                onClick={handleResetPoints}
                className="p-1 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors border-l border-border/50 ml-0.5 pl-1"
                title="Resetar"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Progress Bar */}
        <div className="h-0.5 w-full bg-muted/20">
          <div
            className={`h-full transition-all duration-500 ease-out ${
              isOverLimit ? "bg-red-500" : "bg-yellow-500"
            }`}
            style={{
              width: isBudgetUnavailable
                ? "0%"
                : `${Math.min((totalSpent / (totalPowerPoints || 1)) * 100, 100)}%`,
            }}
          />
        </div>
      </div>

      {isBudgetUnavailable && (
        <div
          role="status"
          aria-live="polite"
          className="text-[10px] text-muted-foreground text-center py-2 border-t border-white/5"
        >
          Orçamento indisponível: precisão insuficiente para ficha legada
        </div>
      )}

      {budget && !isBudgetUnavailable && (
        <div
          aria-label="Distribuição de pontos de poder"
          className="flex min-w-0 flex-wrap gap-2 text-xs text-muted-foreground"
        >
          <BudgetCategory
            label="Atributos"
            value={budget.spentByCategory.attributes}
          />
          <BudgetCategory
            label="Defesas"
            value={budget.spentByCategory.defenses}
          />
          <BudgetCategory
            label="Perícias"
            value={budget.spentByCategory.skills}
          />
          <BudgetCategory
            label="Vantagens"
            value={budget.spentByCategory.advantages}
          />
          <BudgetCategory
            label="Poderes"
            value={budget.spentByCategory.powers}
          />
        </div>
      )}

      {visibleViolations.length > 0 && (
        <div
          aria-label="Violações de construção"
          className="space-y-2 border border-amber-500/20 bg-amber-500/5 p-3"
        >
          <h3 className="text-[10px] font-black uppercase tracking-widest text-amber-300">
            Alertas de construção
          </h3>
          <ul className="space-y-1.5">
            {visibleViolations.map((violation) => (
              <li
                key={`${violation.code}-${violation.path}`}
                className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted-foreground"
              >
                <span className={violationClassName(violation.severity)}>
                  {violationSeverityLabel(violation.severity)}
                </span>
                <span>{violation.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-1.5">
        <h3
          id={defenseHeadingId}
          className="text-sm font-semibold text-foreground flex items-center gap-2"
        >
          <Shield className="h-4 w-4 text-blue-400" />
          Defesas
        </h3>
        <p
          id={manualBonusHelpId}
          className={cn(
            "text-xs text-muted-foreground",
            !editingManualBonuses && "sr-only",
          )}
        >
          Bônus manuais ficam na ficha até serem removidos. Não são pontos
          investidos nem substituem a progressão normal.
        </p>
        <Table
          aria-labelledby={defenseHeadingId}
          className="table-fixed"
          containerProps={{
            className: "@container rounded-md border bg-background/35",
          }}
        >
          <TableHeader>
            <TableRow className="border-border/50 text-xs hover:bg-transparent">
              <TableHead
                scope="col"
                className="h-auto whitespace-normal px-1 py-1.5 text-muted-foreground"
              >
                Defesa
              </TableHead>
              <TableHead
                scope="col"
                className="h-auto w-[14%] whitespace-normal px-0.5 py-1.5 text-center text-muted-foreground"
              >
                <span className="@min-[24rem]:hidden" aria-hidden="true">
                  Atr.
                </span>
                <span className="sr-only @min-[24rem]:not-sr-only">
                  Atributo
                </span>
              </TableHead>
              <TableHead
                scope="col"
                className="h-auto w-[19%] whitespace-normal px-0.5 py-1.5 text-center text-muted-foreground"
              >
                Pontos
              </TableHead>
              <TableHead
                scope="col"
                className="h-auto w-[19%] whitespace-normal px-0.5 py-1.5 text-center text-muted-foreground"
              >
                Bônus manual
              </TableHead>
              <TableHead
                scope="col"
                className="h-auto w-[14%] whitespace-normal px-0.5 py-1.5 text-center text-muted-foreground"
              >
                Total
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <DefenseCard
              title="Aparar"
              manualBonus={manualBonus("aparar", "Aparar")}
              description="Baseada em Luta. Mede a habilidade de bloquear ou evadir golpes em combate corpo-a-corpo. É a defesa visada por ataques corpo-a-corpo."
              attributeValue={luta}
              attributeAbbrev="LUT"
              attributeColor={lutaColor}
              inputValue={apararState.inputValue}
              total={apararTotal}
              isEditMode={isEditMode}
              onInputChange={apararState.handleChange}
              onBlur={apararState.handleBlur}
              onKeyDown={apararState.handleKeyDown}
              limitWarnings={getDefenseLimitWarnings("aparar")}
              hasDisparity={hasApararResistenciaDisparity}
              disparityPercent={apararResistenciaDisparity}
              defensePair="Aparar + Resistência"
            />
            <DefenseCard
              title="Esquiva"
              manualBonus={manualBonus("esquiva", "Esquiva")}
              description="Baseada na Agilidade. Mede o tempo de reação, rapidez e coordenação geral. É a defesa visada por ataques à distância e outras ameaças que exigem reflexos e velocidade."
              attributeValue={agilidade}
              attributeAbbrev="AGI"
              attributeColor={agilidadeColor}
              inputValue={esquivaState.inputValue}
              total={esquivaTotal}
              isEditMode={isEditMode}
              onInputChange={esquivaState.handleChange}
              onBlur={esquivaState.handleBlur}
              onKeyDown={esquivaState.handleKeyDown}
              limitWarnings={getDefenseLimitWarnings("esquiva")}
              hasDisparity={hasEsquivaResistenciaDisparity}
              disparityPercent={esquivaResistenciaDisparity}
              defensePair="Esquiva + Resistência"
            />
            <DefenseCard
              title="Fortitude"
              manualBonus={manualBonus("fortitude", "Fortitude")}
              description="Baseada no Vigor. Mede a saúde e a resiliência física geral. Usada para resistir a efeitos que visam a saúde do personagem, como venenos ou doenças."
              attributeValue={vigor}
              attributeAbbrev="VIG"
              attributeColor={vigorColor}
              inputValue={fortitudeState.inputValue}
              total={fortitudeTotal}
              isEditMode={isEditMode}
              onInputChange={fortitudeState.handleChange}
              onBlur={fortitudeState.handleBlur}
              onKeyDown={fortitudeState.handleKeyDown}
              limitWarnings={getDefenseLimitWarnings("fortitude")}
              hasDisparity={hasFortitudeVontadeDisparity}
              disparityPercent={fortitudeVontadeDisparity}
              defensePair="Fortitude + Vontade"
            />
            <DefenseCard
              title="Resistência"
              manualBonus={manualBonus("resistencia", "Resistência")}
              description="Usada para resistir a dano."
              attributeValue={vigor}
              attributeAbbrev="VIG"
              attributeColor={vigorColor}
              inputValue={resistenciaState.inputValue}
              total={resistenciaTotal}
              breakdown={protectionBreakdown}
              isEditMode={isEditMode}
              showToughnessHelp
              onInputChange={resistenciaState.handleChange}
              onBlur={resistenciaState.handleBlur}
              onKeyDown={resistenciaState.handleKeyDown}
              limitWarnings={getDefenseLimitWarnings("resistencia")}
              disparityWarnings={[
                ...(hasEsquivaResistenciaDisparity
                  ? [
                      {
                        pair: "Esquiva + Resistência",
                        percent: esquivaResistenciaDisparity,
                      },
                    ]
                  : []),
                ...(hasApararResistenciaDisparity
                  ? [
                      {
                        pair: "Aparar + Resistência",
                        percent: apararResistenciaDisparity,
                      },
                    ]
                  : []),
              ]}
              defensePair={
                getDefenseLimitWarnings("esquiva").length > 0 ||
                hasEsquivaResistenciaDisparity
                  ? "Esquiva + Resistência"
                  : "Aparar + Resistência"
              }
            />
            <DefenseCard
              title="Vontade"
              manualBonus={manualBonus("vontade", "Vontade")}
              description="Baseada na Prontidão. Mede a estabilidade mental, lucidez, determinação e força de vontade. Usada para resistir a ataques mentais ou espirituais."
              attributeValue={prontidao}
              attributeAbbrev="PRO"
              attributeColor={prontidaoColor}
              inputValue={vontadeState.inputValue}
              total={vontadeTotal}
              isEditMode={isEditMode}
              onInputChange={vontadeState.handleChange}
              onBlur={vontadeState.handleBlur}
              onKeyDown={vontadeState.handleKeyDown}
              limitWarnings={getDefenseLimitWarnings("vontade")}
              hasDisparity={hasFortitudeVontadeDisparity}
              disparityPercent={fortitudeVontadeDisparity}
              defensePair="Fortitude + Vontade"
            />
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function BudgetCategory({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0 grow basis-[calc(33.333%-0.34rem)] rounded-md border bg-background/40 px-2.5 py-2 @min-[24rem]:basis-0">
      <span className="block wrap-anywhere">{label}</span>
      <span className="text-sm font-semibold tabular-nums text-foreground">
        {value}
      </span>
    </div>
  );
}

function defensePairLabel(path: string): string {
  if (path.includes("esquiva+resistencia")) return "Esquiva + Resistência";
  if (path.includes("aparar+resistencia")) return "Aparar + Resistência";
  if (path.includes("fortitude+vontade")) return "Fortitude + Vontade";
  return "Defesa";
}

function violationSeverityLabel(severity: RuleViolation["severity"]): string {
  if (severity === "error") return "Erro";
  if (severity === "warning") return "Aviso";
  return "Não avaliável";
}

function violationClassName(severity: RuleViolation["severity"]): string {
  if (severity === "error") {
    return "border border-red-500/30 bg-red-500/10 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-red-300";
  }

  if (severity === "warning") {
    return "border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-300";
  }

  return "border border-zinc-500/30 bg-zinc-500/10 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-zinc-300";
}
