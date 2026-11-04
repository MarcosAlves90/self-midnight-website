# Plano: ações disponíveis por turno

> Execute com SDD/TDD. Cada tarefa começa em RED, usa implementador novo, passa por revisão independente e termina em commit pequeno.

## Task 1: orçamento e consumo de ações

**Arquivos:**

- Modificar `src/modules/encounter-state/domain/types.ts`.
- Modificar `src/modules/encounter-state/domain/encounter-state.ts`.
- Modificar `src/modules/encounter-state/domain/encounter-state.test.ts`.

**Produz:** `EncounterActionType`, `ActionBudget`, `actionsByParticipant` e o evento `spend-action`.

**Casos TDD:**

- estado criado com mapa de ações vazio;
- início cria orçamento para todos;
- gasto de cada tipo reduz apenas seu slot;
- gasto fora do turno, sem saldo, com ID inválido e com tipo inválido falha;
- avanço reinicia somente o novo ativo e preserva a rodada;
- orçamento nunca fica negativo;
- estado, evento e dados de participantes não são mutados;
- IDs especiais e objetos runtime inválidos seguem seguros.

**Validação:**

```bash
npm test -- --run src/modules/encounter-state/domain/encounter-state.test.ts
```

**Commit:** `feat(encounter-state): track turn action budgets`

## Task 2: barrel público e documentação

**Arquivos:**

- Modificar `src/modules/encounter-state/index.ts`.
- Modificar `src/modules/encounter-state/index.test.ts`.
- Atualizar `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`.
- Atualizar `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`.
- Atualizar `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`.

**Commit de código:** `feat(encounter-state): expose action budget API`

**Commit de notas:** `docs(encounter-state): record action budget slice`

## Verificação final

```bash
npm run type
npm run lint
npm test -- --run
npm run build
git diff --check origin/release/general..HEAD
```

Publicar a fatia após a verificação, conforme a autorização contínua do usuário.
