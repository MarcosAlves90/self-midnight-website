export const REACTION_TRIGGER_KINDS = [
  "attacked",
  "touched",
  "damaged",
] as const;

export type EncounterReactionTriggerKind =
  (typeof REACTION_TRIGGER_KINDS)[number];

export interface EncounterReactionTriggerDefinition {
  kind: EncounterReactionTriggerKind;
  label: string;
  description: string;
}

export type EncounterReactionTriggerCatalog = Readonly<
  Record<string, EncounterReactionTriggerDefinition | undefined>
>;

export const ATTACKED_REACTION_TRIGGER_KIND: EncounterReactionTriggerKind =
  "attacked";
export const TOUCHED_REACTION_TRIGGER_KIND: EncounterReactionTriggerKind =
  "touched";
export const DAMAGED_REACTION_TRIGGER_KIND: EncounterReactionTriggerKind =
  "damaged";

const definitions: readonly EncounterReactionTriggerDefinition[] = [
  Object.freeze({
    kind: ATTACKED_REACTION_TRIGGER_KIND,
    label: "Ao ser atacado",
    description: "O participante é alvo de um ataque.",
  }),
  Object.freeze({
    kind: TOUCHED_REACTION_TRIGGER_KIND,
    label: "Ao ser tocado",
    description: "O participante é tocado por outra entidade ou efeito.",
  }),
  Object.freeze({
    kind: DAMAGED_REACTION_TRIGGER_KIND,
    label: "Ao sofrer dano",
    description: "O participante sofre dano.",
  }),
];

export const encounterReactionTriggerCatalog: EncounterReactionTriggerCatalog =
  Object.freeze(
    Object.fromEntries(
      definitions.map((definition) => [definition.kind, definition]),
    ),
  );

export function getEncounterReactionTriggerDefinition(
  kind: string,
): EncounterReactionTriggerDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(
    encounterReactionTriggerCatalog,
    kind,
  )
    ? encounterReactionTriggerCatalog[kind]
    : undefined;
}

export function isKnownEncounterReactionTriggerKind(
  kind: string,
): kind is EncounterReactionTriggerKind {
  return getEncounterReactionTriggerDefinition(kind) !== undefined;
}
