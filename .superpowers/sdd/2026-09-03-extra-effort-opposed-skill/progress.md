# SDD ledger — extra effort opposed skill

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-opposed-skill-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-opposed-skill.md`
- Scope: apply the extra-effort `bonus` benefit to one side of an opposed skill check.

## Task matrix

| Task | Status |
| --- | --- |
| Domain composition and invariants | complete |
| Public barrel API and regression | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Add an explicit `side` selector so the modifier cannot accidentally affect both participants.
- Require `participantId` to match both the effort participant and the selected side's `actorId`.
- Reuse `resolveOpposedCharacterSkillCheck` for projection, rolling, winner selection and tie-break behavior.
- Build a new selected-side request; do not mutate either original side or its modifiers.
- Do not consume encounter actions; this slice is a session/check composition.

## Evidence

- Contract phase: the design fixes unilateral application, selected actor identity and delegation boundaries.
- Green: focused run passed 2 files and 17 tests, including 4 new domain cases and 1 public barrel regression.
- Implementation commit: `aebbf39 feat(extra-effort): integrate bonus with opposed skills`.

## Verification

- Full test suite: 95 files, 612 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with the repository's configured zero-warning gate.
- Build: `npm run build` passed.
- Diff: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
