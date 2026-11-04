# Concentration Weaken Design

**Goal:** Implement the `Concentration` extra specific to `Weaken`, including the standard-action maintenance save described in the supplied English rulebook.

## Authority and scope

- Primary source: supplied English *Mutants & Masterminds Deluxe Hero's Handbook*, Chapter 6, printed p. 187, `Weaken` extras.
- After a successful initial attack, a Concentration Weaken can be maintained by taking a standard action each turn; the target makes a new resistance check and no attack check is required.
- The existing generic modifier ID `concentracao` is a duration flaw (`–1 PP`) and cannot represent this `Weaken` extra (`+1 PP/rank`) without changing old semantics. This slice introduces `concentracao-enfraquecer`.
- The caller explicitly invokes maintenance for a turn. The engine does not infer missed turns or create a clock.

## Proposed contract

Add `concentration?: boolean` to `WeakenedTrait`, mark it on an initial `Weaken` that has `concentracao-enfraquecer`, and expose:

```ts
interface ConcentrationPowerWeakenRequest {
  power: Power;
  actorId: string;
  targetId: string;
  effectId: string;
  traitId: string;
  resistanceModifiers: readonly CheckModifier[];
}

interface ConcentrationPowerWeakenResult {
  request: ConcentrationPowerWeakenRequest;
  resistance: SavingThrowResolution;
  weakenedTrait: WeakenedTrait;
  lostPoints: number;
  status: "ended" | "maintained" | "capped";
  encounter: EncounterState;
  session: SessionState;
  action: EncounterEvent;
  events: readonly SessionEvent[];
}
```

The maintenance executor consumes one standard action from `actorId`, performs one resistance check, and updates only the linked trait. A successful resistance removes the concentration marker without restoring lost points. A failed save keeps the marker and adds the usual margin up to the trait's maximum; a failed save at the cap keeps the effect active and returns `capped`.

## Invariants and compatibility

- The request must target `enfraquecer`, use the new modifier, reference an existing active concentration ledger entry, and pass the shared object-target guard.
- Action validation happens through the existing encounter action boundary; no attack roll is performed during maintenance.
- Temporary saving modifiers are consumed once and session state remains immutable.
- Existing generic `concentracao` powers remain unchanged; the new catalog entry is effect-specific and costs `+1` per rank.

## Non-goals

- No automatic scheduling, missed-turn detection, concentration interruption by damage, UI flow, or persistence migration beyond the optional ledger field.
- No combination semantics for `Concentration + Progressive/Simultaneous` in this slice.
