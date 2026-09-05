# Fighting and Perception Condition Scopes

## Status

Accepted for implementation on `release/general`.

## Rule source

The primary source is the supplied English _Mutants & Masterminds Deluxe Hero's
Handbook_ PDF, Chapter 1, page 17. `Disabled` imposes a -5 circumstance penalty
on checks and `Impaired` imposes a -2 circumstance penalty. The book names
scoped forms such as `Attack Disabled`, `Fighting Disabled`, `Perception
Disabled`, `Attack Impaired`, `Fighting Impaired`, and `Perception Impaired`.
The same page establishes that `Disabled` supersedes `Impaired` when they apply
to the same trait(s).

## Problem

The session condition projector recognizes generic and attack-specific forms,
but cannot represent the `Fighting` and `Perception` scopes. The skill adapter
also projects weakened traits but not session condition penalties, so a
Perception check can lose the rule entirely. The power attack adapter has no
explicit way to declare that its attack check is using the Fighting scope.

## Contract

- Add the explicit `CheckTrait` values `fighting` and `perception`.
- Add canonical condition IDs and predicates:
  `fighting-disabled`, `fighting-impaired`, `perception-disabled`, and
  `perception-impaired`.
- Extend condition projection with an optional `checkTrait` qualifier. Generic
  conditions remain global; attack-specific conditions remain restricted to
  `CheckKind` `ataque`; Fighting and Perception conditions require the matching
  explicit qualifier. No label, translation, component, skill name, or range
  inference is allowed.
- Preserve Disabled-over-Impaired precedence inside the selected scope.
- Expose `checkTrait` on skill and power-attack requests and carry it into their
  low-level check result for auditability.
- Character skill adapters with a session project generic conditions and the
  explicit Perception scope. Opposed and teamwork skill adapters preserve the
  same declaration for each participant.
- Power attacks pass the explicit scope to the attacker condition projector;
  target conditions must not leak into the attacker's check.

## Compatibility and boundaries

- All new fields are optional; existing callers keep their current behavior.
- A missing `checkTrait` deliberately does not activate named Fighting or
  Perception conditions.
- The slice does not infer combat ability from effect range, automatically
  classify arbitrary custom skills, add localized aliases, or create condition
  producers, recovery, duration, persistence, replay, or UI.
- Existing generic and attack-specific IDs and precedence remain unchanged.

## Acceptance criteria

1. Catalogs and predicates recognize only their canonical scoped IDs.
2. Fighting and Perception variants project only with their matching explicit
   scope and never cross-contaminate one another.
3. Generic Disabled suppresses applicable Impaired; scoped Disabled suppresses
   applicable scoped or generic Impaired in the same check scope.
4. Session-backed character skill checks include generic conditions and the
   declared Perception penalty.
5. Session-backed power attacks include the declared Fighting penalty and keep
   the scope in the resulting check request.
6. Existing behavior, immutability, focused tests, full tests, typecheck, lint,
   formatting, build, and diff checks remain green.
