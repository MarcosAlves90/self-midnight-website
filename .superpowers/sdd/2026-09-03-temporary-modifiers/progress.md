# SDD ledger — plan: docs/superpowers/plans/2026-09-03-temporary-modifiers.md

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Domínio, projeção e testes | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- `temporaryModifiers` vive no estado transitório da sessão e não altera o build.
- `appliesTo` ausente aplica a todos os `CheckKind`; a consulta reutiliza `CheckModifier`.
- Duração e histórico ficam fora desta fatia para manter o contrato pequeno e testável.

## Task 1 result

- Implemented immutable temporary modifier transitions, safe legacy normalization, validation, and `CheckModifier` projection by `CheckKind`.
- `npm test -- --run src/modules/session-state/domain/session-state.test.ts`: 49 passed.
- `npm run type`: passed.

## Task 2 result

- RED: `npm test -- --run src/modules/session-state/index.test.ts` falhou com `collectTemporaryModifiers is not a function`, confirmando que a API pública ainda não expunha a projeção de modificadores temporários.
- GREEN: `npm test -- --run src/modules/session-state/index.test.ts` passou com 1 teste após exportar `collectTemporaryModifiers`.
- GREEN: `npm run type` passou após exportar `TemporaryModifier` e `CheckKind` pelo barrel público de `session-state`.
