# Affliction Sleep runtime — Design Specification

## Authority

The supplied English _Mutants & Masterminds Deluxe Hero's Handbook_ is the
normative source. Chapter 1, printed pp. 17–18, defines `Stunned` as no
actions, `Defenseless` as zero active defenses, and `Asleep` as the combined
condition `Defenseless`, `Stunned`, and `Unaware`. A hearing Perception check
with three or more degrees, sudden movement, or an effect allowing a
resistance check wakes the character and removes the sleep-derived
conditions.

## Current-code evidence

- `createAfflictionStages` already emits `conditionId: "adormecido"` when
  `sonifero` replaces the third-degree `incapacitado` choice.
- `getSessionActionRestriction` already feeds action guards, but recognizes
  only Dazed and Stunned identifiers.
- `getActiveDefenseCondition` already projects Defenseless into active-defense
  zero, but does not derive it from Asleep.
- Session conditions are immutable event-backed records; there is no current
  Perception/sensory model or automatic wake hook for resistance effects.

## Goal

Close the runtime gap without duplicating derived condition records:

1. Treat `adormecido` (and the existing English compatibility identifier
   `asleep`) as a Stunned action restriction.
2. Project the same identifiers as Defenseless for active defenses.
3. Expose an `Unaware` projection for consumers that need to block
   interaction/Perception-dependent actions.
4. Provide an explicit, immutable wake operation that accepts only one of the
   three rule-defined evidence reasons and removes sleep condition instances.

## Contract

`wakeSessionParticipant(session, request)` validates a session participant and
the reason. `hearing-perception` requires an integer `hearingDegrees >= 3`;
`sudden-movement` and `resistance-check` require no extra evidence. An awake
participant is an idempotent no-op. When asleep, every `adormecido`/`asleep`
condition instance for that participant is removed in stable order and the
result returns the immutable session plus the generated remove events.

The action restriction remains the existing `"stunned"` value so all current
guards (standard, move, full, free, reaction, and extra action) inherit the
rule without a second policy table.

## Invariants

- Sleep is derived at read time; no duplicate `indefeso`, `atordoado`, or
  `desatento` condition records are created.
- Waking removes only sleep condition instances, preserving independent
  conditions and their origins.
- Invalid wake evidence fails before changing state.
- The input session and condition objects are never mutated.
- Legacy action/defense behavior for non-sleep conditions is unchanged.

## Explicit non-goals

- No Perception roller, hearing range, line of effect, sudden-movement actor,
  or automatic wake from every saving-throw executor.
- No new duration, recovery clock, UI, persistence adapter, replay protocol,
  or condition-catalog migration.

## Acceptance criteria

- Asleep blocks all encounter action types through the existing stunned guard.
- Asleep projects active defenses as zero and awareness as `unaware`.
- Hearing with fewer than three degrees is rejected; three or more wakes.
- Sudden movement and resistance evidence wake; repeated wake is a no-op.
- Independent conditions survive waking and all public contracts are exported.
- Focused RED/GREEN, regression, typecheck, lint, formatting, diff check, and
  build pass.
