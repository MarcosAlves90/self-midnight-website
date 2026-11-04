# Plano: fila persistente de Homing + Dano multi-alvo

> Executar em TDD, mantendo Aflição e Enfraquecer multi-alvo fora desta fatia.

- [x] Expor um validador reutilizável da request especializada de Dano.
- [x] Criar `homing-multi-target-damage-schedule.ts` com identidade, alvo,
      validação, enqueue e consume.
- [x] Adicionar fila, eventos, clone e validação de participantes ao
      `EncounterState`.
- [x] Adicionar testes RED/GREEN do contrato, reducer e replay do journal.
- [x] Integrar `advanceEncounterTurn` com hidratação compatível, consumo,
      execução e requeue condicional pelo alvo ainda pendente.
- [x] Adicionar testes da virada para miss, hit e continuidade sem repassar
      options.
- [x] Rodar suíte completa, typecheck, lint, Prettier, build e diff check.
- [x] Atualizar Obsidian, fechar o plano com commit e publicar em
      `origin/release/general`.

## Resultado

- Implementação: `89799d0` (`feat: persist homing multi-target damage retries`).
- Validação: 200 arquivos/2.000 testes; typecheck, lint, Prettier, build e
  `git diff --check` aprovados.
- Documentação dinâmica atualizada em `6.1 [AI SYSTEM]`.
- `origin/main` permaneceu intocada; próxima decisão é comparar os envelopes
  especializados ou formalizar o lock observável de Homing.
