# Plano — Recuperação explícita de fadiga

> SDD/TDD: representar descanso como contexto explícito, sem relógio oculto
> nem alteração do ledger numérico de esforço extra.

- [x] 1. TDD: adicionar testes de aliases, limiar de uma hora, conforto,
     escopo, imutabilidade, idempotência e validação de input.
- [x] 2. GREEN/REFACTOR: implementar `recoverSessionFatigue` no domínio e
     expor seu contrato pelo barrel público.
- [x] 3. Verificação: executar suíte focada, regressão completa, typecheck,
     lint, build, Prettier direcionado e `git diff --check`.
- [x] 4. Handoff: atualizar Obsidian, fechar este plano e publicar em
     `origin/release/general` sem tocar `origin/main`.
