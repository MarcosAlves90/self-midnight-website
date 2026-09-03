# SDD ledger — extra effort teamwork

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-teamwork-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-teamwork.md`
- Scope: apply the extra-effort `bonus` benefit to one participant in a teamwork check.

## Task matrix

| Task | Status |
| --- | --- |
| Domain composition and invariants | complete |
| Public barrel API and regression | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Use a serializable participant selector: `{ role: "leader" }` or `{ role: "helper", index }`.
- Require the selected actor to match both `participantId` and the session effort participant.
- Reuse `resolveCharacterTeamworkCheck` for individual checks, helper contribution and effective leader projection.
- Add the modifier to a copied selected participant; never add it to non-selected participants or a second time to the total.
- Do not consume encounter actions; this is a session/check composition.

## Evidence

- Contract phase: design fixes unilateral selection, index validation and delegation boundaries.
- Green: focused run passed 2 files and 19 tests, including 5 new domain cases and 1 public barrel regression.
- Implementation commit: `447a94c feat(extra-effort): integrate bonus with teamwork`.

## Verification

- Full test suite: 96 files, 618 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with the repository's configured zero-warning gate.
- Build: `npm run build` passed.
- Diff: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
