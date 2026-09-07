# Plano: fila persistente para Homing unitário

> Executar em TDD, mantendo o escopo somente na fila Homing unitária.

- [ ] Criar `homing-attack-schedule.ts` com tipos, identidade, criação,
      validação, enqueue e consume.
- [ ] Adicionar a fila e os três eventos ao `EncounterState`, incluindo clone,
      validação de participantes e reducer imutável.
- [ ] Expor os tipos e helpers pelos barrels necessários.
- [ ] Escrever testes focados da fila e dos eventos, começando pelos casos RED.
- [ ] Integrar a fila à virada: hidratação compatível, consumo, execução e
      requeue automático.
- [ ] Adicionar testes de virada e replay do journal.
- [ ] Rodar testes focados, suíte completa, typecheck, lint, Prettier, build e
      `git diff --check`.
- [ ] Atualizar o Obsidian e fechar este plano com commit e publicação.
