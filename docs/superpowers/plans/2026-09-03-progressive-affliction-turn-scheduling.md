# Plano: agendamento de manutenção de Aflição Progressiva

**Spec:** `docs/superpowers/specs/2026-09-03-progressive-affliction-turn-scheduling-design.md`

## Tarefas

- [x] Escrever testes vermelhos para alvo inativo, início do turno, não consumo
      de ação e agenda inválida.
- [x] Integrar a agenda explícita ao `advanceEncounterTurn` após durações.
- [x] Rodar testes focados, typecheck, lint, Prettier, build e suíte completa.
- [x] Atualizar ledger SDD e notas Obsidian com evidências e commits.
- [x] Fazer commit e push em `origin/release/general`, mantendo `origin/main`
      inalterada.

## Critérios de aceite

- Uma agenda para Alice não roda ao avançar para Bob.
- A mesma agenda roda quando Alice inicia seu próximo turno.
- O resultado retorna o salvamento e seus eventos na ordem original.
- O orçamento de ações permanece intacto.
- Dados inválidos falham antes de alterar os agregados.
