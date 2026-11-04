# Design: Absent Ability Session Contract

## Context

The English Mutants & Masterminds PDF distinguishes an absent ability from a
rank of `-5`: a creature automatically fails checks requiring that ability and
has additional ability-specific consequences (Chapter 3, pp. 108–109). The
session runtime already stores optional base ranks and derives `Debilitated`,
but it has no explicit representation for an ability that is not present.

This slice adds only the durable session contract. It does not infer absent
abilities from a character label, a zero rank, `Debilitated`, participant kind,
or `Insubstantial`.

## Contract

`ParticipantSessionState` gains optional `absentAbilities`, an ordered list of
the canonical `AbilityId` values already used by the session runtime:
`FOR`, `VIG`, `AGI`, `DES`, `LUT`, `INT`, `PRO`, and `PRE`.

`register-participant` accepts the same optional list. Registration validates
IDs, rejects duplicates, normalizes the list to canonical order, clones it,
and treats the first explicit value as immutable participant metadata:

- a repeated equivalent registration is idempotent;
- a legacy participant can be backfilled once;
- an omitted value never clears existing metadata;
- a conflicting explicit value fails before mutation.

Public queries:

```ts
getSessionAbsentAbilityIds(
  session: SessionState,
  participantId: string,
): readonly AbsentAbilityId[];

hasSessionAbsentAbility(
  session: SessionState,
  participantId: string,
  abilityId: AbsentAbilityId,
): boolean;
```

They are participant-scoped, deterministic, immutable, and return `[]` for a
legacy or unknown participant.

## Explicit limits

This contract does not yet project automatic check failure, defense values,
attack restrictions, immunity, object damage, fatigue, or interaction-skill
behavior. Those effects require their own adapters and the relevant PDF rules;
they must consume the explicit query rather than re-infer absence.

## Compatibility and invariants

- Existing sessions and events without `absentAbilities` remain valid.
- An empty explicit list is valid and means no ability is absent.
- All input lists and returned lists are cloned.
- State/event journal serialization remains version `1`; the event payload is
  backward-compatible because the field is optional.
- No character-document schema or Firebase adapter is changed in this slice.
