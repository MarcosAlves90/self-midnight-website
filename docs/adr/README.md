# Architecture Decision Records (ADRs)

This directory holds Architecture Decision Records for the Midnight project.

## When to create an ADR

Create an ADR only for **significant architectural or site-level decisions** that:

- Affect multiple modules, services, or the overall system structure
- Are difficult or expensive to reverse
- Involve cross-cutting concerns (auth, data, infra, security, major UX flows)
- Require team alignment or stakeholder sign-off

Do **not** create ADRs for:

- Routine implementation choices
- Localized component decisions
- Reversible configuration changes
- Day-to-day tactical fixes

## Template

Use [`template.md`](template.md) as the starting point. Keep entries concise — one page maximum.

## Process

1. Draft the ADR using the template
2. Open a PR for discussion and review
3. On acceptance, merge and update `Status` to `Accepted`
4. If later superseded, mark `Superseded` and link the replacement

## Existing ADRs

| ID                                   | Title                              | Status   |
| ------------------------------------ | ---------------------------------- | -------- |
| [0001](0001-negative-skill-ranks.md) | Negative Skill Ranks as House Rule | Proposed |
