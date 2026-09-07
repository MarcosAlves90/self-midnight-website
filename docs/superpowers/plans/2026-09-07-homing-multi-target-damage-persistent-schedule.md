# Plano: fila persistente de Homing + Dano multi-alvo

> Executar em TDD, mantendo Aflição e Enfraquecer multi-alvo fora desta fatia.

- [ ] Expor um validador reutilizável da request especializada de Dano.
- [ ] Criar `homing-multi-target-damage-schedule.ts` com identidade, alvo,
      validação, enqueue e consume.
- [ ] Adicionar fila, eventos, clone e validação de participantes ao
      `EncounterState`.
- [ ] Adicionar testes RED/GREEN do contrato, reducer e replay do journal.
- [ ] Integrar `advanceEncounterTurn` com hidratação compatível, consumo,
      execução e requeue condicional pelo alvo ainda pendente.
- [ ] Adicionar testes da virada para miss, hit e continuidade sem repassar
      options.
- [ ] Rodar suíte completa, typecheck, lint, Prettier, build e diff check.
- [ ] Atualizar Obsidian, fechar o plano com commit e publicar em
      `origin/release/general`.
