"use client";
import { useState, useCallback, useMemo } from "react";
import { FormInput } from "@/components/ui/form-input";
import { Tip } from "@/components/ui/tip";
import { useAttributesContext } from "@/contexts/AttributesContext";
import { useSkillsContext } from "@/contexts/SkillsContext";
import { useStatusContext } from "@/contexts/StatusContext";
import { useDefenses } from "@/contexts/DefensesContext";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import { useEditableValue } from "@/hooks/use-editable-value";
import {
  Shield,
  Star,
  Move,
  Zap,
  Plus,
  Minus,
  RotateCcw,
} from "lucide-react";
import { EditToggle } from "@/components/ui/edit-toggle";
import DefenseWarning from "@/components/ui/custom/warning-icon";
import { rollDice } from "@/lib/dice-system";
import { DiceIcon } from "@/components/ui/icons/dice-icon";
import { calculatePowerTotalCost } from "@/lib/powers/utils";

interface SingleLimitWarning {
  pair: string;
  exceed: number;
}
interface SingleDisparityWarning {
  pair: string;
  percent: number;
}

interface DefenseCardProps {
  title: string;
  description?: string;
  attributeValue: number;
  attributeAbbrev: string;
  attributeColor: string;
  inputValue: string;
  total: number;
  isEditMode: boolean;
  onInputChange: (value: string) => void;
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
  description,
  attributeValue,
  attributeAbbrev,
  attributeColor,
  inputValue,
  total,
  isEditMode,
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
  const handleRollDefense = () => {
    const points = Number(inputValue) || 0;
    const modifiers = [attributeValue, points].filter((val) => val !== 0);
    rollDice({
      count: 1,
      faces: 20,
      modifiers,
      notify: true,
      color: attributeColor,
    });
  };

  return (
    <div className="bg-background/30 p-2 border border-muted/20 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <button
          onClick={handleRollDefense}
          aria-label={`Rolar defesa ${title}`}
          className="p-1 hover:bg-muted/80 rounded transition-colors cursor-pointer"
        >
          <DiceIcon className="w-3.5 h-3.5 text-muted-foreground hover:text-foreground" />
        </button>

        {/* aggregate limit warnings */}
        {limitWarnings && limitWarnings.length > 0 ? (
          <DefenseWarning
            type="defense-limit"
            items={limitWarnings.map((w) => ({
              label: w.pair,
              exceed: w.exceed,
            }))}
          />
        ) : isLimitExceeded ? (
          <DefenseWarning
            type="defense-limit"
            label={defensePair}
            excess={exceedValue}
          />
        ) : null}

        {/* aggregate disparity warnings */}
        {disparityWarnings && disparityWarnings.length > 0 ? (
          <DefenseWarning
            type="defense-disparity"
            items={disparityWarnings.map((w) => ({
              label: w.pair,
              percent: w.percent,
            }))}
          />
        ) : hasDisparity ? (
          <DefenseWarning
            type="defense-disparity"
            label={defensePair}
            percent={disparityPercent}
          />
        ) : null}

        {description ? (
          <Tip
            content={<div className="max-w-xs text-xs">{description}</div>}
            side="top"
          >
            <span className="text-xs font-medium text-foreground cursor-help decoration-dotted underline underline-offset-2">
              {title}
            </span>
          </Tip>
        ) : (
          <span className="text-xs font-medium text-foreground">{title}</span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <span>{attributeAbbrev}</span>
          <span className="font-mono text-foreground text-xs">
            {attributeValue}
          </span>
        </div>
        <div className="h-3 w-px bg-border/50" />
        <FormInput
          id={attributeAbbrev}
          name={attributeAbbrev}
          type="number"
          value={inputValue}
          onChange={(e) => onInputChange(e.target.value)}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
          disabled={!isEditMode}
          className="w-10 h-5 text-center text-xs font-mono bg-primary/10 rounded focus:bg-primary/15 border-0 outline-none transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none p-0"
          placeholder="0"
        />
        <div className="h-3 w-px bg-border/50" />
        <span className="text-sm font-bold bg-gradient-to-r from-blue-400 to-blue-500 bg-clip-text text-transparent min-w-[1.5rem] text-right">
          {total}
        </span>
      </div>
    </div>
  );
}

export default function AdvancedStatus() {
  const { attributes } = useAttributesContext();
  const { skills } = useSkillsContext();
  const { powerLevel, updatePowerLevel, extraPoints, updateExtraPoints } =
    useStatusContext();

  const [isEditMode, setIsEditMode] = useState(false);

  // Editable values
  const nivelState = useEditableValue(
    powerLevel,
    (v) => updatePowerLevel(v),
    !isEditMode,
    { MIN_VALUE: 1 },
    () => markFieldDirty("status"),
  );
  const deslocamentoState = useEditableValue(8, () => {}, !isEditMode); // Keeping it local for now as it's not in context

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

  const totalPowerPoints = powerLevel * 15 + extraPoints;

  // Defense points (persisted via DefensesContext)
  const { markFieldDirty, state } = useCharacterSheet();
  const { defenses, updateDefense } = useDefenses();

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
  const resistenciaState = useEditableValue(
    defenses.resistencia,
    (v) => updateDefense("resistencia", v),
    !isEditMode,
    undefined,
    () => markFieldDirty("defenses"),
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

  // Defense totals
  const apararTotal = luta + apararState.value;
  const esquivaTotal = agilidade + esquivaState.value;
  const fortitudeTotal = vigor + fortitudeState.value;
  const resistenciaTotal = vigor + resistenciaState.value;
  const vontadeTotal = prontidao + vontadeState.value;

  // Calculate spent points (Attributes: 2 per rank, Defenses: 1 per rank, Skills: 1 per 2 ranks)
  const attributesSpent = useMemo(
    () => attributes.reduce((acc, attr) => acc + attr.value * 2, 0),
    [attributes],
  );
  const defensesSpent = useMemo(
    () =>
      apararState.value +
      esquivaState.value +
      fortitudeState.value +
      resistenciaState.value +
      vontadeState.value,
    [
      apararState.value,
      esquivaState.value,
      fortitudeState.value,
      resistenciaState.value,
      vontadeState.value,
    ],
  );
  const skillsSpent = useMemo(
    () =>
      Math.ceil(
        skills.reduce((acc, skill) => acc + (skill.value || 0), 0) / 2,
      ),
    [skills],
  );
  const powersSpent = useMemo(() => {
    const powers = state?.powers || [];
    return powers.reduce(
      (acc, power) => acc + calculatePowerTotalCost(power),
      0,
    );
  }, [state?.powers]);

  const totalSpent = useMemo(
    () => attributesSpent + defensesSpent + skillsSpent + powersSpent,
    [attributesSpent, defensesSpent, skillsSpent, powersSpent],
  );
  const isOverLimit = useMemo(
    () => totalSpent > totalPowerPoints,
    [totalSpent, totalPowerPoints],
  );

  // Defense pair limits validation (each pair cannot exceed 2 × powerLevel)
  const defenseLimit = powerLevel * 2;

  const esquivaResistenciaTotal = esquivaTotal + resistenciaTotal;
  const apararResistenciaTotal = apararTotal + resistenciaTotal;
  const fortitudeVontadeTotal = fortitudeTotal + vontadeTotal;

  const isEsquivaResistenciaExceeded = esquivaResistenciaTotal > defenseLimit;
  const isApararResistenciaExceeded = apararResistenciaTotal > defenseLimit;
  const isFortitudeVontadeExceeded = fortitudeVontadeTotal > defenseLimit;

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

  return (
    <div className="bg-muted/50 rounded-none p-6 border border-white/5 space-y-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-semibold">Progressão</h2>
        <EditToggle 
          isActive={isEditMode} 
          onToggle={toggleEditMode}
          activeTitle="Desativar modo de edição"
          inactiveTitle="Ativar modo de edição"
        />
      </div>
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
            className="text-center text-sm font-mono bg-primary/10 rounded-md focus:bg-primary/15 border-0 outline-none transition-colors h-8 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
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
            className="text-center text-sm font-mono bg-primary/10 rounded-md focus:bg-primary/15 border-0 outline-none transition-colors h-8 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
        </div>
      </div>

      <div className="bg-background/40 border border-muted/20 overflow-hidden relative">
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
                  {totalSpent}
                </span>
                <span className="text-xs text-muted-foreground">/</span>
                <span className="font-mono font-bold text-sm text-muted-foreground">
                  {totalPowerPoints}
                </span>
                {isOverLimit && (
                  <span className="ml-1 text-[9px] font-bold text-red-500 animate-pulse">
                    ({totalSpent - totalPowerPoints})
                  </span>
                )}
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
            className={`h-full transition-all duration-500 ease-out ${isOverLimit ? "bg-red-500" : "bg-yellow-500"}`}
            style={{
              width: `${Math.min((totalSpent / (totalPowerPoints || 1)) * 100, 100)}%`,
            }}
          />
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Shield className="h-4 w-4 text-blue-400" />
          Defesas
        </h3>
        <div className="grid grid-cols-1 gap-2">
          <DefenseCard
            title="Aparar"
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
            isLimitExceeded={isApararResistenciaExceeded}
            hasDisparity={hasApararResistenciaDisparity}
            exceedValue={Math.max(0, apararResistenciaTotal - defenseLimit)}
            disparityPercent={apararResistenciaDisparity}
            defensePair="Aparar + Resistência"
          />
          <DefenseCard
            title="Esquiva"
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
            isLimitExceeded={isEsquivaResistenciaExceeded}
            hasDisparity={hasEsquivaResistenciaDisparity}
            exceedValue={Math.max(0, esquivaResistenciaTotal - defenseLimit)}
            disparityPercent={esquivaResistenciaDisparity}
            defensePair="Esquiva + Resistência"
          />
          <DefenseCard
            title="Fortitude"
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
            isLimitExceeded={isFortitudeVontadeExceeded}
            hasDisparity={hasFortitudeVontadeDisparity}
            exceedValue={Math.max(0, fortitudeVontadeTotal - defenseLimit)}
            disparityPercent={fortitudeVontadeDisparity}
            defensePair="Fortitude + Vontade"
          />
          <DefenseCard
            title="Resistência"
            description="Baseada em Vigor. É o salvamento primário contra dano ou ferimentos diretos. Não pode ser aumentada diretamente com pontos de poder, apenas por vantagens (como Rolamento Defensivo) e poderes (como Proteção)."
            attributeValue={vigor}
            attributeAbbrev="VIG"
            attributeColor={vigorColor}
            inputValue={resistenciaState.inputValue}
            total={resistenciaTotal}
            isEditMode={isEditMode}
            onInputChange={resistenciaState.handleChange}
            onBlur={resistenciaState.handleBlur}
            onKeyDown={resistenciaState.handleKeyDown}
            // pass arrays so both pairs show if needed
            limitWarnings={[
              ...(isEsquivaResistenciaExceeded
                ? [
                    {
                      pair: "Esquiva + Resistência",
                      exceed: esquivaResistenciaTotal - defenseLimit,
                    },
                  ]
                : []),
              ...(isApararResistenciaExceeded
                ? [
                    {
                      pair: "Aparar + Resistência",
                      exceed: apararResistenciaTotal - defenseLimit,
                    },
                  ]
                : []),
            ]}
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
              isEsquivaResistenciaExceeded || hasEsquivaResistenciaDisparity
                ? "Esquiva + Resistência"
                : "Aparar + Resistência"
            }
          />
          <DefenseCard
            title="Vontade"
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
            isLimitExceeded={isFortitudeVontadeExceeded}
            hasDisparity={hasFortitudeVontadeDisparity}
            exceedValue={Math.max(0, fortitudeVontadeTotal - defenseLimit)}
            disparityPercent={fortitudeVontadeDisparity}
            defensePair="Fortitude + Vontade"
          />
        </div>
      </div>
    </div>
  );
}
