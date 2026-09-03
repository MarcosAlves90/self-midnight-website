# SDD ledger — extra effort skill mastery

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-skill-mastery-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-skill-mastery.md`
- Scope: compose the extra-effort `bonus` benefit with a mastered character skill.

## Task matrix

| Task | Status |
| --- | --- |
| Domain composition and invariants | complete |
| Public barrel API and regression | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Reuse `resolveCharacterSkillMasteryCheck` so projection, mastery membership and fixed d20 rules stay centralized.
- Include `participantId` because the existing character-skill mastery request carries no actor identity.
- Require `extraEffort.participantId === participantId` before consuming the session resource.
- Add the contextual modifier to a fresh nested skill request; do not mutate the mastery ids or original request.
- Do not consume encounter actions; this operation is a session/check composition.

## Evidence

- Contract phase: the design fixes the no-action semantics, actor identity and atomicity boundaries.
- Green: focused run passed 2 files and 16 tests, including 4 new domain cases and 1 public barrel regression.
- Implementation commit: `8b37f7a feat(extra-effort): integrate bonus with skill mastery`.

## Verification

- Full test suite: 94 files, 607 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with the repository's configured zero-warning gate.
- Build: `npm run build` passed.
- Diff: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
