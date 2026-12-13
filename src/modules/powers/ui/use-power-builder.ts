import {
  ENHANCED_TRAIT_ID,
  enhancedTraitScopeKey,
  REDUCED_TRAIT_ID,
  readEnhancedBuildRows,
} from "../domain/enhanced-trait-build";
import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  Power,
  Effect,
  Modifier,
  ModifierInstance,
  EffectOptions,
  PowerImage,
} from "./types";
import {
  COMMON_EXTRAS,
  COMMON_FLAWS,
  EFFECT_SPECIFIC_EXTRAS,
  EFFECT_SPECIFIC_FLAWS,
} from "@/lib/powers";
import { filterModifiers } from "@/modules/powers";
import {
  calculateArrayPurchaseCost,
  getModifierEffectPricingDomain,
  REMOVABLE_MODIFIER_ID,
  isRemovableModifier,
} from "../domain/power-cost";
import { pruneBuilderEffectSettings, rankForBuilderEffects } from "./prune-builder-effect";
import { getPowerReactionActionViolations } from "../domain/power-validation";

export function usePowerBuilder(editingPower?: Power) {
  // Form State
  const [name, setName] = useState(editingPower?.name || "");
  const [primaryArrangementName, setPrimaryArrangementName] = useState(
    editingPower?.primaryArrangementName ?? editingPower?.name ?? "",
  );
  const [selectedEffects, setSelectedEffects] = useState<Effect[]>(
    editingPower?.effects || [],
  );
  const [primaryArrangementDescriptors, setPrimaryArrangementDescriptors] = useState(editingPower?.primaryArrangementDescriptors);
  const [fallbackRank, setFallbackRank] = useState(editingPower?.rank || 1);
  const [selectedModifierInstances, setSelectedModifierInstances] = useState<
    ModifierInstance[]
  >(editingPower?.modifiers || []);
  const [effectDescriptors, setEffectDescriptors] = useState(editingPower?.effectDescriptors ?? {});
  const [selectedDescriptors, setSelectedDescriptors] = useState<string[]>(
    editingPower?.descriptors || [],
  );
  const [notes, setNotes] = useState(editingPower?.notes || "");
  const [effectOptions, setEffectOptions] = useState<
    Record<string, EffectOptions>
  >(editingPower?.effectOptions || {});
  const [alternatives, setAlternatives] = useState<Power[]>(
    editingPower?.alternatives || [],
  );
  const [image, setImage] = useState<PowerImage | undefined>(
    editingPower?.image,
  );
  const [pendingImage, setPendingImage] = useState<{ file: File; url: string }>();
  const pendingImageUrlRef = useRef<string | undefined>(undefined);
  const pendingImageFile = pendingImage?.file;
  const pendingImageUrl = pendingImage?.url;
  const setPendingImageFile = useCallback((file: File | undefined) => {
    const previous = pendingImageUrlRef.current;
    const url = file ? URL.createObjectURL(file) : undefined;
    pendingImageUrlRef.current = url;
    if (previous) URL.revokeObjectURL(previous);
    setPendingImage(file && url ? { file, url } : undefined);
  }, []);

  const rank = useMemo(() => rankForBuilderEffects(selectedEffects, effectOptions, fallbackRank),
    [selectedEffects, effectOptions, fallbackRank]);

  // Filtered Lists
  const filteredExtras = useMemo(() => {
    const common = filterModifiers(COMMON_EXTRAS, "", selectedEffects);
    const specific = filterModifiers(
      EFFECT_SPECIFIC_EXTRAS || [],
      "",
      selectedEffects,
    );

    const map = new Map<string, Modifier>();
    [...common, ...specific].forEach((m) => map.set(m.id, m));
    return Array.from(map.values());
  }, [selectedEffects]);

  const filteredFlaws = useMemo(() => {
    const common = filterModifiers(COMMON_FLAWS, "", selectedEffects);
    const specific = filterModifiers(
      EFFECT_SPECIFIC_FLAWS || [],
      "",
      selectedEffects,
    );

    const map = new Map<string, Modifier>();
    [...common, ...specific].forEach((m) => map.set(m.id, m));
    return Array.from(map.values());
  }, [selectedEffects]);

  // Handlers
  const toggleEffect = useCallback((effect: Effect) => {
    const isSelected = selectedEffects.some(({ id }) => id === effect.id);
    if (!isSelected) {
      setSelectedEffects((prev) => prev.some(({ id }) => id === effect.id) ? prev : [...prev, effect]);
      return;
    }
    const remaining = new Set(selectedEffects.filter(({ id }) => id !== effect.id).map(({ id }) => id));
    setSelectedEffects((prev) => prev.filter(({ id }) => id !== effect.id));
    setEffectOptions((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => remaining.has(id))));
    setEffectDescriptors((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => remaining.has(id))));
    setSelectedModifierInstances((prev) => pruneBuilderEffectSettings(prev, remaining));
  }, [selectedEffects]);

  const addModifierInstance = useCallback(
    (modifier: Modifier, effectId?: string) => {
      const selectedEffect = effectId
        ? selectedEffects.find((effect) => effect.id === effectId)
        : undefined;
      const pricing = selectedEffect
        ? getModifierEffectPricingDomain(selectedEffect, modifier)
        : {
            isFlat: modifier.isFlat ?? false,
            rankBasis: "modifier" as const,
          };
      const newInstance: ModifierInstance = {
        id: crypto.randomUUID(),
        modifierId: modifier.id,
        modifier,
        customDescription: undefined,
        options:
          modifier.id === "fonte"
            ? { source: "" }
            : pricing.isFlat || pricing.rankBasis === "effect"
              ? undefined
              : { rank: 1 },
        appliesTo: effectId ? [effectId] : undefined,
      };
      setSelectedModifierInstances((prev) => [...prev, newInstance]);
    },
    [selectedEffects],
  );

  const setRemovability = useCallback(
    (mode: "normal" | "easy" | null, indestructible: boolean) => {
      const modifier = COMMON_FLAWS.find(
        ({ id }) => id === REMOVABLE_MODIFIER_ID,
      );
      if (!modifier) return;
      const newId = crypto.randomUUID();
      setSelectedModifierInstances((previous) => {
        const remaining = previous.filter(
          (entry) => !isRemovableModifier(entry),
        );
        if (mode === null) return remaining;
        const previousId = previous.find(isRemovableModifier)?.id;
        return [
          ...remaining,
          {
            id: previousId ?? newId,
            modifierId: REMOVABLE_MODIFIER_ID,
            modifier,
            options: { removableMode: mode, indestructible },
          },
        ];
      });
    },
    [],
  );

  const removeModifierInstance = useCallback((instanceId: string) => {
    setSelectedModifierInstances((prev) =>
      prev.filter((m) => m.id !== instanceId),
    );
  }, []);

  useEffect(() => () => {
    if (pendingImageUrlRef.current) URL.revokeObjectURL(pendingImageUrlRef.current);
  }, []);

  const updateModifierOptions = useCallback(
    (instanceId: string, options: Record<string, unknown>) => {
      setSelectedModifierInstances((prev) =>
        prev.map((m) => (m.id === instanceId ? { ...m, options } : m)),
      );
    },
    [],
  );

  const updateEffectDescriptors = useCallback((effectId: string, descriptors: string[]) => {
    setEffectDescriptors((previous) => descriptors.length
      ? { ...previous, [effectId]: descriptors }
      : Object.fromEntries(Object.entries(previous).filter(([id]) => id !== effectId)));
  }, []);

  const updateEffectOptions = useCallback(
    (effectId: string, opts: EffectOptions) => {
      setEffectOptions((prev) => ({ ...prev, [effectId]: opts }));
    },
    [],
  );

  const calculateCost = useCallback(() => {
    return calculateArrayPurchaseCost(
      selectedEffects,
      selectedModifierInstances,
      effectOptions,
      rank,
      alternatives,
    );
  }, [
    selectedEffects,
    selectedModifierInstances,
    effectOptions,
    rank,
    alternatives,
  ]);

  const previewPower: Power = useMemo(
    () => ({
      id: editingPower?.id || "temp-preview-id",
      name: name.trim() || "Novo Poder",
      primaryArrangementName: primaryArrangementName.trim() || undefined,
      effects: selectedEffects,
      ...(primaryArrangementDescriptors?.length ? { primaryArrangementDescriptors } : {}),
      rank,
      descriptors: selectedDescriptors,
      ...(Object.keys(effectDescriptors).length ? { effectDescriptors } : {}),
      modifiers: selectedModifierInstances,
      notes: notes.trim() || "",
      effectOptions,
      alternatives,
      image: pendingImageUrl
        ? { url: pendingImageUrl, publicId: "temp", position: image?.position }
        : image,
    }),
    [
      editingPower?.id,
      name,
      primaryArrangementName,
      primaryArrangementDescriptors,
      selectedEffects,
      rank,
      selectedDescriptors,
      effectDescriptors,
      selectedModifierInstances,
      notes,
      effectOptions,
      alternatives,
      image,
      pendingImageUrl,
    ],
  );

  const addAlternative = useCallback(() => {
    const newAlt: Power = {
      id: crypto.randomUUID(),
      name: "",
      effects: [],
      rank: 1,
      descriptors: [],
      modifiers: [],
    };
    setAlternatives((prev) => [...prev, newAlt]);
  }, []);

  const removeAlternative = useCallback((id: string) => {
    setAlternatives((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const updateAlternative = useCallback(
    (id: string, updates: Partial<Power>) => {
      setAlternatives((prev) =>
        prev.map((a) => (a.id === id ? { ...a, ...updates } : a)),
      );
    },
    [],
  );

  const swapAlternativeWithPrimary = useCallback(
    (id: string) => {
      const target = alternatives.find((alt) => alt.id === id);
      if (!target || target.modifiers.some(isRemovableModifier)) return;

      const previousPrimary = {
        name: primaryArrangementName,
        descriptors: primaryArrangementDescriptors ?? [],
        effectDescriptors,
        effects: selectedEffects,
        modifiers: selectedModifierInstances.filter(
          (entry) => !isRemovableModifier(entry),
        ),
        effectOptions,
        rank,
      };

      setSelectedEffects(target.effects || []);
      setPrimaryArrangementDescriptors(target.descriptors);
      setEffectDescriptors(target.effectDescriptors ?? {});
      // Removable describes the entire device, not the promoted member.
      setSelectedModifierInstances([
        ...selectedModifierInstances.filter(isRemovableModifier),
        ...target.modifiers,
      ]);
      setEffectOptions(target.effectOptions || {});
      setFallbackRank(target.rank || 1);
      setPrimaryArrangementName(target.name || "");

      setAlternatives((prev) =>
        prev.map((alt) =>
          alt.id === id
            ? {
                ...alt,
                name: previousPrimary.name,
                descriptors: previousPrimary.descriptors,
                effectDescriptors: previousPrimary.effectDescriptors,
                effects: previousPrimary.effects,
                modifiers: previousPrimary.modifiers,
                effectOptions: previousPrimary.effectOptions,
                rank: previousPrimary.rank,
              }
            : alt,
        ),
      );
    },
    [
      alternatives,
      primaryArrangementName,
      primaryArrangementDescriptors,
      effectDescriptors,
      selectedEffects,
      selectedModifierInstances,
      effectOptions,
      rank,
    ],
  );

  const canProceed = useCallback(() => {
    const hasConfiguredSources = selectedModifierInstances.every((instance) => {
      if (instance.modifierId !== "fonte") return true;
      const source = instance.options?.source;
      return typeof source === "string" && source.trim() !== "";
    });
    const enhanceOptions = effectOptions[ENHANCED_TRAIT_ID];
    const upgraded =
      selectedEffects.some(({ id }) => id === ENHANCED_TRAIT_ID) &&
      enhanceOptions?.enhancedTraitRows !== undefined;
    const rows = upgraded ? readEnhancedBuildRows(enhanceOptions) : undefined;
    const configuredTraits =
      !upgraded ||
      (!!rows &&
        selectedModifierInstances.every((instance) => {
          const targets = instance.appliesTo ?? instance.modifier.appliesTo;
          if (targets?.length && !targets.includes(ENHANCED_TRAIT_ID))
            return true;
          const scope = instance.options?.enhancedTraitId;
          if (
            typeof scope === "string" &&
            scope &&
            !rows.some((row) => scope === enhancedTraitScopeKey(row))
          )
            return false;
          if (instance.modifierId === "limitado") {
            const condition = instance.options?.enhancedTraitCondition;
            return typeof condition === "string" && condition.trim() !== "";
          }
          return instance.modifierId !== REDUCED_TRAIT_ID;
        }));
    return (
      selectedEffects.length > 0 &&
      !!name.trim() &&
      hasConfiguredSources &&
      configuredTraits &&
      getPowerReactionActionViolations(previewPower).length === 0
    );
  }, [
    effectOptions,
    selectedEffects,
    name,
    selectedModifierInstances,
    previewPower,
  ]);

  return {
    name,
    setName,
    primaryArrangementName,
    setPrimaryArrangementName,
    selectedEffects,
    toggleEffect,
    rank,
    selectedModifierInstances,
    addModifierInstance,
    setRemovability,
    removeModifierInstance,
    updateModifierOptions,
    selectedDescriptors,
    setSelectedDescriptors,
    updateEffectDescriptors,
    notes,
    setNotes,
    effectOptions,
    updateEffectOptions,
    alternatives,
    addAlternative,
    removeAlternative,
    updateAlternative,
    swapAlternativeWithPrimary,
    filteredExtras,
    filteredFlaws,
    calculateCost,
    previewPower,
    canProceed,
    image,
    setImage,
    pendingImageFile,
    setPendingImageFile,
  };
}
