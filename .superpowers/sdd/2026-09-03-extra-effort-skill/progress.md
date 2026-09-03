# SDD ledger — extra effort skill

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-skill-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-skill.md`
- Scope: compose the extra-effort `bonus` benefit with a character skill check.

## Task matrix

| Task | Status |
| --- | --- |
| Domain composition and invariants | complete |
| Public barrel API and regression | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Use `resolveCharacterSkillCheck` so attribute, rank, other-bonus and circumstance projection remain centralized.
- Include `participantId` in the orchestration request because the existing character-skill contract has no actor identity.
- Require `extraEffort.participantId === participantId` before consuming the session resource.
- Append the contextual modifier to a fresh list and do not persist it on the character skill request.
- Do not consume encounter actions; this slice composes the check resource and session benefit only.

## Evidence

- Contract phase: design and plan specify actor identity, no-action semantics and atomicity before closure.
- Green: focused run passed 2 files and 15 tests, including 4 new domain cases and 1 public barrel regression.
- Implementation commit: `f28443f feat(extra-effort): integrate bonus with skills`.

## Verification

- Full test suite: 93 files, 602 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with the repository's configured zero-warning gate.
- Build: `npm run build` passed.
- Diff: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
