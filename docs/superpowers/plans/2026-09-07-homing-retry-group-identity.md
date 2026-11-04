# Plano: identidade de grupo para retries Homing multi-alvo

## Fatia

Separar ações Homing multi-alvo tecnicamente idênticas sem romper o orçamento
compartilhado entre os alvos da mesma ação.

## TDD

1. RED: adicionar testes dos três schedules para aceitar e preservar um
   `groupId` não vazio; rejeitar `groupId` vazio quando presente.
2. RED: adicionar teste do scheduler em que dois schedules com `groupId`
   diferentes geram dois resultados independentes, mantendo o teste existente
   que comprova orçamento compartilhado com o mesmo grupo/legado.
3. GREEN: adicionar o campo opcional aos contratos, validators e constructors.
4. GREEN: transportar o campo por entries, agrupamento, mapa de identidade e
   requeue de Dano, Aflição e Enfraquecer.
5. REFACTOR: manter compatibilidade posicional dos constructors e revisar
   mensagens/formatting sem alterar comportamento não relacionado.

## Validação

- testes focados dos três schedules e `advance-encounter-turn`;
- regressão dos módulos de power-uses, encounter-state e
  encounter-session-state;
- `npm test`, `npm run type`, `npm run lint`, `npm run build` e
  `git -c core.whitespace=cr-at-eol diff --check`;
- confirmar que `origin/main` não mudou e publicar apenas em
  `origin/release/general`.

## Documentação

Após a implementação, atualizar o README, índice, mapa de cobertura, backlog,
tarefas e diário no vault Obsidian `6.1 [AI SYSTEM]`, registrando evidência do
PDF, commit, testes e o próximo limite conhecido.
