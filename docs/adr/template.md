# ADR Template

Use this template for Architecture Decision Records. ADRs are for **important architectural decisions only** — not for implementation plans, task tracking, or routine choices.

## When to create an ADR

- Choices that affect multiple modules or the system boundary
- Decisions that are costly to reverse (framework, database, auth, state model)
- Cross-cutting concerns: testing strategy, CI/CD, security model, data ownership
- Decisions where alternatives were seriously evaluated and the rationale must be preserved

Do **not** create ADRs for:

- Implementation details covered by `.polis/contracts/`
- Temporary spikes or experiments
- Single-module internal refactors
- Style or formatting preferences

## Template

```markdown
# NNNN: Short Title

## Status

Proposed | Accepted | Superseded by NNNN

## Context

Brief problem statement. What forces are at play? What constraints exist?

## Decision

What we decided. Be specific enough that a future reader can evaluate whether the decision still holds.

## Consequences

### Positive

- Benefit 1
- Benefit 2

### Negative / Trade-offs

- Cost or limitation 1
- Cost or limitation 2

## Alternatives Considered

- **Alternative A** — rejected because...
- **Alternative B** — rejected because...

## Related

- ADR NNNN (if supersedes or relates)
- `.polis/contracts/<contract-name>/` (if implementation follows a contract)
```

## Naming

- File: `NNNN-kebab-case-title.md` (e.g., `0001-use-vitest-for-unit-tests.md`)
- Number sequentially from 0001
- Never renumber; mark superseded ADRs with `Status: Superseded by NNNN`

## Language

English (per `CONTRIBUTING.md` for public-facing docs).

## Location

`docs/adr/` — tracked in git, reviewed via PR like any code change.
