# Homing Effects Design

## Context

The supplied English _Mutants & Masterminds Deluxe Hero's Handbook_ defines `Homing` in Chapter 6, printed page 193 (PDF physical page 194): a ranged attack effect gets additional chances to hit after a failed attack check. The retry occurs at the start of the user's next turn, costs only a free action to maintain, allows other actions, permits one check per round, and grants one additional check per rank of the extra.

The same rule also ends the lock when the miss is caused by concealment, when the effect is countered before hitting, or when it hits a different target. The current attack domain has no concealment, counter, or target-lock model, so those signals must remain explicit limits of this first slice.

## Decision

Add Homing to the shared attack layer and expose an explicit retry request:

1. `executePowerAttack` validates that `teleguiado` is applied only to a ranged (`distancia`) effect;
2. a failed attack returns a retry request with the configured number of remaining checks and the next turn key;
3. `executeHomingPowerAttack` validates that the actor is at the start of the requested turn, consumes only a free action, and executes one attack check;
4. `advanceEncounterTurn` accepts an explicit Homing schedule keyed by the actor whose turn begins and returns the executed retry results;
5. a failed retry carries the next request with one fewer remaining check; a hit or exhausted sequence ends the chain.

## Scope and limits

- The retry operates at the shared attack layer. Damage, Affliction, and Weaken consequence orchestrators can consume the returned attack request, but automatic re-execution of their extra resistance/consequence pipelines is a later composition slice.
- The schedule is caller-provided, matching the existing explicit scheduling model for Secondary Effect and Progressive maintenance. No hidden persistence or inferred queue is introduced.
- Concealment, Countered, and “different target” lock loss are not represented by current requests; those cases remain pending rather than being guessed.
- No geometry, senses, UI, replay, persistence, or automatic range validation beyond the explicit effect profile is added.

## Compatibility invariants

- Powers without `teleguiado` have no extra result field and preserve existing attack behavior.
- A Homing retry always uses the same power/effect/target and changes only its action to `free`.
- Invalid range, schedule, turn key, or attempt count fails before rolling or consuming action.
- The number of retries cannot exceed the configured Homing applications.
