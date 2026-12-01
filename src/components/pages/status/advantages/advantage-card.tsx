"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { DAZE_SKILLS, DAZE_SKILL_LABELS, isDazeFocusSelection, type DazeSkillId } from "@/modules/advantages/domain/daze-focus";
import { FascinateFocusEditor } from "./fascinate-focus-editor";
import { FavoredEnvironmentField } from "@/components/shared/favored-environment-field";
import { FAVORED_ENVIRONMENTS, parseFavoredEnvironmentFocus, type FavoredEnvironmentFocus } from "@/modules/advantages/domain/favored-environment";
import { FavoredFoeFocusField } from "@/components/shared/favored-foe-focus-field";
import { FAVORED_FOE_CATEGORIES, parseFavoredFoeFocus, type FavoredFoeFocus } from "@/modules/advantages/domain/favored-foe";
import { BenefitProfileEditor } from "./benefit-profile-editor";
import type { BenefitSelection } from "@/modules/advantages/domain/benefit-profile";
import { SecondChanceFocusEditor } from "./second-chance-focus-editor";
import type { SecondChanceFocus } from "@/modules/advantages/domain/second-chance";
import { UltimateEffortFocusEditor } from "./ultimate-effort-focus";
import type { UltimateEffortFocus } from "@/modules/advantages/domain/fortune-advantage-profile";
import { useState } from "react";
import { getAdditionalLanguageCapacity, getLanguageSelectionKey, isLanguageSelectionList } from "@/modules/advantages";
import type { RuleViolation } from "@/modules/character-build";
import type {
  AdvantageDefinition,
  AdvantageInstance,
} from "@/modules/advantages";
import type { Skill } from "@/lib/types/character";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CombatAdvantageFocus } from "./combat-advantage-focus";
import type { Power } from "@/modules/powers";
import type { ImprovedCriticalAttack, PreciseAttackFocus } from "@/modules/advantages/domain/combat-advantage-profile";

const categoryLabels: Record<AdvantageDefinition["category"], string> = {
  combate: "Combate",
  pericia: "Perícia",
  sorte: "Sorte",
  geral: "Geral",
};

export function getAdvantageCategoryLabel(
  category: AdvantageDefinition["category"],
): string {
  return categoryLabels[category];
}

interface AdvantageCardProps {
  advantage: AdvantageInstance;
  skills: readonly Skill[];
  powers?: readonly Power[];
  onCriticalAttack?: (attack: ImprovedCriticalAttack | undefined) => void;
  onFascinateSkills?: (ids: string[]) => void;
  onFavoredEnvironment?: (focus: FavoredEnvironmentFocus | undefined) => void;
  onFavoredFoe?: (focus: FavoredFoeFocus | undefined) => void;
  onBenefitSelections?: (selection: BenefitSelection[]) => void;
  onSecondChanceFocuses?: (focuses: SecondChanceFocus[]) => void;
  onDazeSkills?: (skills: DazeSkillId[]) => void;
  onUltimateFocuses?: (focuses: UltimateEffortFocus[]) => void;
  onPreciseFocuses?: (focuses: PreciseAttackFocus[]) => void;
  definition: AdvantageDefinition | undefined;
  violations: RuleViolation[];
  isEditMode: boolean;
  rankLimit: number | undefined;
  onRanksChange: (ranks: number) => void;
  onNotesChange: (notes: string) => void;
  onMasteredSkillIdsChange: (skillIds: Array<string | null>) => void;
  onAdditionalLanguagesChange: (languages: string[]) => void;
  onRemove: () => void;
}

export default function AdvantageCard({
  advantage,
  skills,
  powers = [],
  onCriticalAttack,
  onPreciseFocuses,
  onUltimateFocuses,
  onDazeSkills,
  onSecondChanceFocuses,
  onBenefitSelections,
  onFavoredFoe,
  onFavoredEnvironment,
  onFascinateSkills,
  definition,
  violations,
  isEditMode,
  rankLimit,
  onRanksChange,
  onNotesChange,
  onMasteredSkillIdsChange,
  onAdditionalLanguagesChange,
  onRemove,
}: AdvantageCardProps) {
  const [languageDraft, setLanguageDraft] = useState("");
  const selections = isLanguageSelectionList(advantage.additionalLanguages) ? advantage.additionalLanguages : [];
  const capacity = getAdditionalLanguageCapacity(advantage.ranks);
  const languageKey = getLanguageSelectionKey(languageDraft);
  const duplicate = selections.some((name) => getLanguageSelectionKey(name) === languageKey);
  const canAddLanguage = !!languageKey && !duplicate && selections.length < capacity;
  const addLanguage = () => {
    if (!canAddLanguage) return;
    onAdditionalLanguagesChange([...selections, languageDraft.trim()]);
    setLanguageDraft("");
  };
  const displayName = definition?.name ?? advantage.advantageId;
  const category = definition
    ? getAdvantageCategoryLabel(definition.category)
    : "Desconhecida";
  const ranksText = `${advantage.ranks} ${
    advantage.ranks === 1 ? "grau" : "graus"
  }`;
  const costText = definition ? `${advantage.ranks} PP` : "Custo não avaliado";
  const dazeSkills = isDazeFocusSelection(advantage.dazeSkillIds, advantage.ranks) ? advantage.dazeSkillIds : [];
  const environment = parseFavoredEnvironmentFocus(advantage.favoredEnvironmentFocus);
  const favoredFoe = parseFavoredFoeFocus(advantage.favoredFoeFocus);
  const isRankLocked = Boolean(definition && !definition.ranked);

  return (
    <article
      aria-label={`Vantagem ${displayName}`}
      className="min-w-0 border border-white/5 bg-background/35 p-3 space-y-3"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 break-words text-sm font-semibold text-foreground">
              {definition?.name ??
                `Vantagem desconhecida: ${advantage.advantageId}`}
            </h3>
            <span className="border border-white/10 bg-muted/40 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              {category}
            </span>
          </div>
          <p className="break-words text-xs leading-relaxed text-muted-foreground">
            {definition?.summary ??
              "Vantagem não encontrada no catálogo; a instância foi preservada para revisão."}
          </p>
        </div>
        <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2 text-xs font-mono">
          <span className="text-muted-foreground">{ranksText}</span>
          <span className="border border-blue-500/30 bg-blue-500/10 px-2 py-1 font-bold text-blue-300">
            {costText}
          </span>
        </div>
      </div>

      {violations.length > 0 && (
        <div className="space-y-1" aria-label={`Avisos de ${displayName}`}>
          {violations.map((violation) => (
            <p
              key={`${violation.code}-${violation.path}`}
              className="flex gap-2 text-[11px] leading-relaxed text-amber-300"
            >
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{violation.message}</span>
            </p>
          ))}
        </div>
      )}

      {advantage.notes && !isEditMode && (
        <p className="break-words border-l border-white/10 pl-3 text-xs text-muted-foreground">
          {advantage.notes}
        </p>
      )}

      {advantage.advantageId === "maestria_em_pericia" && !isEditMode && (
        <p className="break-words border-l border-white/10 pl-3 text-xs text-muted-foreground">
          Perícias dominadas:{" "}
          {advantage.masteredSkillIds
            ?.filter((id): id is string => id !== null)
            .map((id) => skills.find((skill) => skill.id === id)?.name ?? id)
            .join(", ") || "não configuradas"}
        </p>
      )}

      {advantage.advantageId === "atordoar" && (
        isEditMode ? (
          <fieldset className="space-y-2 text-xs">
            <legend className="font-semibold">Perícias de Atordoar</legend>
            <p className="text-muted-foreground">Escolha uma perícia diferente por grau.</p>
            {DAZE_SKILLS.map((skillId) => {
              const checked = dazeSkills.includes(skillId);
              return (
                <label key={skillId} className="flex min-h-9 items-center gap-2">
                  <Checkbox checked={checked}
                    disabled={!checked && dazeSkills.length >= advantage.ranks}
                    onCheckedChange={(state) => onDazeSkills?.((state === true)
                      ? [...dazeSkills, skillId] : dazeSkills.filter((id) => id !== skillId))} />
                  {DAZE_SKILL_LABELS[skillId]}
                </label>
              );
            })}
          </fieldset>
        ) : (
          <p className="text-xs text-muted-foreground">
            Perícias de Atordoar: {dazeSkills.map((id) => DAZE_SKILL_LABELS[id]).join(", ") || "não configuradas"}.
          </p>
        )
      )}
      {advantage.advantageId === "segunda_chance" && (
        <SecondChanceFocusEditor advantage={advantage} skills={skills} editing={isEditMode} update={onSecondChanceFocuses} />
      )}
      {advantage.advantageId === "beneficio" && (
        <BenefitProfileEditor advantage={advantage} editing={isEditMode} update={onBenefitSelections} />
      )}
      {advantage.advantageId === "inimigo_favorito" && (
        isEditMode ? <FavoredFoeFocusField value={favoredFoe} legend="Categoria de Inimigo Favorito"
          onChange={(focus) => onFavoredFoe?.(focus)} />
          : <p className="text-xs text-muted-foreground">
            Categoria: {favoredFoe ? favoredFoe.category === "custom" ? favoredFoe.label
              : FAVORED_FOE_CATEGORIES[favoredFoe.category] : "não configurada"}.
          </p>
      )}
      {advantage.advantageId === "ambiente_favorito" && (
        isEditMode ? <FavoredEnvironmentField value={environment} label="Ambiente escolhido"
          onChange={(focus) => onFavoredEnvironment?.(focus)} />
          : <p className="text-xs text-muted-foreground">
            Ambiente: {environment ? environment.environment === "custom" ? environment.label
              : FAVORED_ENVIRONMENTS[environment.environment] : "não configurado"}.
          </p>
      )}
      {advantage.advantageId === "fascinar" && (
        <FascinateFocusEditor advantage={advantage} skills={skills} editing={isEditMode} update={onFascinateSkills} />
      )}
      <CombatAdvantageFocus
        advantage={advantage}
        powers={powers}
        isEditMode={isEditMode}
        onCriticalAttack={onCriticalAttack}
        onPreciseFocuses={onPreciseFocuses}
      />
      {advantage.advantageId === "esforco_supremo" && (
        <UltimateEffortFocusEditor advantage={advantage} skills={skills} editing={isEditMode} update={onUltimateFocuses} />
      )}
      {advantage.advantageId === "linguista" && (
        <fieldset className="space-y-2 text-xs text-muted-foreground">
          <legend className="font-semibold text-foreground">Idiomas adicionais</legend>
          <p>{selections.length} de {capacity <= Number.MAX_SAFE_INTEGER ? capacity : `2^${advantage.ranks - 1}`} registrados; não inclua o idioma nativo.</p>
          {selections.length > 0 && (
            <ul className="space-y-1">
              {selections.map((name, index) => (
                <li key={`${name}-${index}`} className="flex items-center gap-2">
                  <span>{name}</span>
                  {isEditMode && (
                    <Button type="button" variant="ghost" size="sm"
                      aria-label={`Remover idioma ${name}`}
                      onClick={() => onAdditionalLanguagesChange(selections.filter((_, slot) => slot !== index))}>
                      Remover
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {isEditMode && (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                aria-label="Novo idioma adicional"
                className="h-9 min-w-0 rounded border bg-background px-2 text-foreground"
                value={languageDraft}
                onChange={(event) => setLanguageDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addLanguage();
                  }
                }}
              />
              <Button type="button" variant="outline" size="sm" disabled={!canAddLanguage}
                onClick={addLanguage}>
                Adicionar idioma
              </Button>
              {duplicate && <span role="status">Esse idioma já foi registrado.</span>}
            </div>
          )}
        </fieldset>
      )}

      {isEditMode && (
        <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)_auto] sm:items-end">
          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor={`${advantage.id}-ranks`}
              className="text-[10px] font-black uppercase tracking-widest text-muted-foreground"
            >
              Graus
            </label>
            <Input
              id={`${advantage.id}-ranks`}
              type="number"
              min={1}
              max={rankLimit}
              value={advantage.ranks}
              disabled={isRankLocked}
              onChange={(event) => onRanksChange(Number(event.target.value))}
              aria-label={`Graus de ${displayName}`}
              className="h-9 w-full border border-white/5 bg-zinc-900/50 px-3 text-sm font-mono text-foreground outline-none transition-colors focus:border-blue-500/50 disabled:opacity-50"
            />
          </div>
          {advantage.advantageId === "maestria_em_pericia" && (
            <fieldset className="min-w-0 space-y-1.5 sm:col-span-2">
              <legend className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Perícias dominadas
              </legend>
              {Array.from({ length: advantage.ranks }, (_, index) => {
                const selectedSkillId =
                  advantage.masteredSkillIds?.[index] ?? "";
                const selectedElsewhere = new Set(
                  advantage.masteredSkillIds?.filter(
                    (id, otherIndex): id is string =>
                      id !== null && otherIndex !== index,
                  ),
                );
                return (
                  <NativeSelect
                    key={index}
                    value={selectedSkillId}
                    onChange={(event) => {
                      const nextIds = Array.from(
                        { length: advantage.ranks },
                        (_, rankIndex) =>
                          advantage.masteredSkillIds?.[rankIndex] ?? null,
                      );
                      nextIds[index] = event.target.value || null;
                      onMasteredSkillIdsChange(nextIds);
                    }}
                    aria-label={`Perícia dominada (grau ${index + 1})`}
                    className="h-9 min-w-0 w-full border border-white/5 bg-zinc-900/50 px-3 text-xs text-foreground outline-none transition-colors focus:border-blue-500/50"
                  >
                    <option value="">Escolha uma perícia</option>
                    {skills
                      .filter(
                        (skill) =>
                          !skill.isTemplate &&
                          (!selectedElsewhere.has(skill.id) ||
                            skill.id === selectedSkillId),
                      )
                      .map((skill) => (
                        <option key={skill.id} value={skill.id}>
                          {skill.name}
                        </option>
                      ))}
                  </NativeSelect>
                );
              })}
              <p className="text-xs text-muted-foreground">
                Cada grau escolhe uma perícia diferente. A maestria não libera
                testes de rotina que a perícia não permitiria normalmente.
              </p>
            </fieldset>
          )}
          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor={`${advantage.id}-notes`}
              className="text-[10px] font-black uppercase tracking-widest text-muted-foreground"
            >
              Notas
            </label>
            <Textarea
              id={`${advantage.id}-notes`}
              value={advantage.notes ?? ""}
              onChange={(event) => onNotesChange(event.target.value)}
              aria-label={`Notas de ${displayName}`}
              rows={2}
              className="min-h-9 min-w-0 max-w-full w-full resize-y border border-white/5 bg-zinc-900/50 px-3 py-2 text-xs text-foreground outline-none transition-colors focus:border-blue-500/50"
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onRemove}
            aria-label={`Remover ${displayName}`}
            className="h-9 w-9 text-zinc-500 hover:text-red-400"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      )}
    </article>
  );
}
