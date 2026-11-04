# Plano — Agenda persistente de Progressive Weaken

## Objetivo

Persistir a manutenção de `Progressive Weaken` no encontro com vencimento no
fim do turno do alvo, preservando a API explícita existente.

## Tarefas TDD/SDD

- [ ] Escrever RED para identidade, próximo fim de turno, deduplicação e
      consumo exato.
- [ ] Escrever RED de integração do reducer/avanço para falha e sucesso.
- [ ] Escrever RED do ataque unitário que publica a agenda após perda inicial.
- [ ] Implementar contrato da fila e eventos do `EncounterState`.
- [ ] Integrar consumo/re-agendamento ao fim do turno no avanço.
- [ ] Exportar o contrato e atualizar o resultado do ataque.
- [ ] Rodar focused tests, suíte completa, typecheck, lint, Prettier, build e
      `git diff --check`.
- [ ] Atualizar Obsidian, índice, mapa, gaps, backlog, tarefas e diário.
- [ ] Commitar e publicar em `origin/release/general`.

## Fora do escopo

`Progressive + Simultaneous`, Multiattack/Split, recuperação externa de outros
efeitos, storage remoto, replay e UI.
