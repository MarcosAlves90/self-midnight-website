# Progressive Simultaneous Weaken Design

**Goal:** Resolve the `Progressive + Simultaneous Weaken` combination with one shared resistance check and apply its margin to every explicitly affected active trait.

## Authority and scope

- Primary source: supplied English *Mutants & Masterminds Deluxe Hero's Handbook*, Chapter 6, printed p. 187, `Weaken` extras.
- `Simultaneous` makes a Broad Weaken affect all traits in its set at the same time.
- `Progressive` calls for a new resistance check at the end of each turn; failure weakens the affected trait(s) further, while success ends Progressive Weaken. Existing lost ranks continue recovering at one point per turn.
- The current single-trait maintenance operation is insufficient for the plural affected set: scheduling one request per ledger would incorrectly perform one save per trait.

## Proposed contract

Add an explicit maintenance operation:

```ts
interface ProgressiveSimultaneousPowerWeakenRequest {
  power: Power;
  actorId: string;
  targetId: string;
  effectId: string;
  traitIds: readonly string[];
  resistanceModifiers: readonly CheckModifier[];
}

interface ProgressiveSimultaneousPowerWeakenResult {
  request: ProgressiveSimultaneousPowerWeakenRequest;
  resistance: SavingThrowResolution;
  weakenedTraits: readonly WeakenedTrait[];
  lostPoints: number;
  status: "ended" | "progressed" | "capped";
  session: SessionState;
  events: readonly SessionEvent[];
}
```

The request names the affected active ledgers explicitly. One resistance check is resolved, and its margin is applied independently to each ledger, capped by that ledger's maximum. On success, only the `progressive` marker is removed from every affected ledger; points already lost are not restored immediately.

`advanceEncounterTurn` receives a separate explicit schedule for grouped maintenance and returns grouped results. Existing single-trait schedules remain unchanged.

## Invariants and compatibility

- The power must use `enfraquecer`, `amplo`, `simultaneo`, and `progressiva`.
- `traitIds` are non-empty and unique; every corresponding active ledger must exist and carry `progressive`.
- Validation happens before temporary-modifier consumption or the resistance roller.
- The grouped operation consumes no action and does exactly one resistance roll.
- Existing single-trait `Progressive Weaken` requests and schedules remain valid.
- Events preserve the request's trait order for deterministic replay.

## Non-goals

- No automatic discovery of the Broad set, no implicit schedule, and no turn tracking beyond the explicit scheduler input.
- No new UI, persistence migration, reaction/interruption semantics, Area/Selective behavior, or automatic combination with unrelated extras.
