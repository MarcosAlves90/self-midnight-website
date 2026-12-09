import {
  EFFECTS,
  COMMON_EXTRAS,
  COMMON_FLAWS,
  EFFECT_SPECIFIC_EXTRAS,
  EFFECT_SPECIFIC_FLAWS,
} from "@/lib/powers";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { Power } from "@/modules/powers/domain/types";

const catalogEffects = new Set(EFFECTS.map(({ id }) => id));
const catalogModifiers = new Set(
  [
    ...COMMON_EXTRAS,
    ...COMMON_FLAWS,
    ...EFFECT_SPECIFIC_EXTRAS,
    ...EFFECT_SPECIFIC_FLAWS,
  ].map(({ id }) => id),
);

export type PowerIdKind = "power" | "effect" | "modifier" | "modifier-instance";
export type PowerIdFactory = (kind: PowerIdKind) => string;

export interface PowerReferences {
  powerIds: Map<string, string>;
  effectIdsByPower: Map<string, Map<string, string>>;
}

export function createPowerReferences(): PowerReferences {
  return { powerIds: new Map(), effectIdsByPower: new Map() };
}

export function rekeyPower(
  power: Power,
  createId: PowerIdFactory,
  references: PowerReferences,
): Power {
  const { image: _image, ...portable } = structuredClone(power);
  const powerId = createId("power");
  // Catalog IDs are rules keys, not object identities.
  const effectIds = new Map(
    portable.effects.map(({ id }) => [
      id,
      catalogEffects.has(id) ? id : createId("effect"),
    ]),
  );
  const effectKey = (id: string) => effectIds.get(id) ?? id;
  const usedEffectIds = new Set(effectIds.values());
  const rekeyEffectRecord = <T>(record: Record<string, T>) =>
    Object.fromEntries(
      Object.entries(record)
        .filter(([id]) => effectIds.has(id) || !usedEffectIds.has(id))
        .map(([id, value]) => [effectKey(id), value]),
    );

  references.powerIds.set(portable.id, powerId);
  references.effectIdsByPower.set(portable.id, effectIds);
  return {
    ...portable,
    id: powerId,
    effects: portable.effects.map((effect) => ({
      ...effect,
      id: effectKey(effect.id),
    })),
    modifiers: portable.modifiers.map((instance) => {
      const modifierId = catalogModifiers.has(instance.modifierId)
        ? instance.modifierId
        : createId("modifier");
      const { modifier } = instance;
      return {
        ...instance,
        id: createId("modifier-instance"),
        modifierId,
        ...(instance.appliesTo === undefined
          ? {}
          : { appliesTo: instance.appliesTo.map(effectKey) }),
        modifier: {
          ...modifier,
          id: modifierId,
          ...(modifier.appliesTo === undefined
            ? {}
            : { appliesTo: modifier.appliesTo.map(effectKey) }),
          ...(modifier.pricingByEffect === undefined
            ? {}
            : { pricingByEffect: rekeyEffectRecord(modifier.pricingByEffect) }),
        },
      };
    }),
    ...(portable.effectOptions === undefined
      ? {}
      : { effectOptions: rekeyEffectRecord(portable.effectOptions) }),
    ...(portable.alternatives === undefined
      ? {}
      : {
          alternatives: portable.alternatives.map((entry) =>
            rekeyPower(entry, createId, references),
          ),
        }),
  };
}

export function rekeyPowerAdvantages(
  advantages: AdvantageInstance[],
  references: PowerReferences,
): AdvantageInstance[] {
  return structuredClone(advantages).map((entry) => {
    const attack = entry.improvedCriticalAttack;
    if (!attack) return entry;
    const { powerId, effectId } = attack;
    return {
      ...entry,
      improvedCriticalAttack: {
        powerId: references.powerIds.get(powerId) ?? powerId,
        effectId:
          references.effectIdsByPower.get(powerId)?.get(effectId) ?? effectId,
      },
    };
  });
}
